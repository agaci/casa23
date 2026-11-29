// `pnpm mapa`: desenha o mapa ilustrado da zona (secção "Onde fica") a partir do OpenStreetMap.
// Corre-se uma vez, aqui no PC: descarrega os dados da zona (só um rectângulo de coordenadas; guardados em
// .data/mapa/osm.json, fora do Git) e escreve public/mapa/mapa.{hash}.svg e src/content/mapa.gerado.json.
// O site não faz pedidos a servidores externos. A casa nunca é marcada (a morada só segue depois do pagamento).
// Dados © colaboradores do OpenStreetMap (ODbL): a nota aparece por baixo do mapa.
//   pnpm mapa            usa os dados guardados (ou descarrega, se não houver)
//   pnpm mapa --descarregar   volta a descarregar

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";

const RAIZ = path.resolve(import.meta.dirname, "..");
const DADOS = path.join(RAIZ, ".data", "mapa", "osm.json");
const SAIDA = path.join(RAIZ, "public", "mapa");
const GERADO = path.join(RAIZ, "src", "content", "mapa.gerado.json");

// Rectângulo (graus): aldeia, Tapada Grande, Tapada Pequena, Lagoa ácida e complexo mineiro até à Achada do Gamo.
const SUL = 37.648;
const NORTE = 37.692;
const CENTRO_LON = -7.505;
const LARGURA = 1200;
const ALTURA = 800; // 3:2
const LAT0 = (SUL + NORTE) / 2;
const KX = Math.cos((LAT0 * Math.PI) / 180);
const ESCALA = ALTURA / (NORTE - SUL); // px por grau de latitude
const OESTE = CENTRO_LON - LARGURA / 2 / ESCALA / KX;
const ESTE = CENTRO_LON + LARGURA / 2 / ESCALA / KX;

/** Paleta do site (src/app/globals.css). */
const COR = {
  terra: "#e9e0ce", // areia-clara
  verde: "#dcd8bf",
  mina: "#d7ab84",
  aldeia: "#e2d4b9",
  agua: "#b0c5db", // albufeira
  aguaAcida: "#b9805a",
  estrada: "#f7f5f0", // cal
  orla: "#cdb995",
  caminho: "#c4ad86",
  edificio: "#c9b38c",
};

// Rótulos (posições do OpenStreetMap). Os textos estão em messages/*.json (OndeFica.rotulo*).
const ROTULOS = [
  { id: "aldeia", lat: 37.6726, lon: -7.4983 },
  { id: "tapadaGrande", lat: 37.6805, lon: -7.5165 },
  { id: "achadaGamo", lat: 37.6522, lon: -7.5068 },
] as const;

type Ponto = [number, number];
type Geo = { lat: number; lon: number }[];
type Elemento = {
  type: "node" | "way" | "relation";
  tags?: Record<string, string>;
  geometry?: Geo;
  members?: { type: string; role: string; geometry?: Geo }[];
};

const QUERY = `[out:json][timeout:60];(
way["natural"="water"](${SUL - 0.01},${OESTE},${NORTE + 0.01},${ESTE});
relation["natural"="water"](${SUL - 0.01},${OESTE},${NORTE + 0.01},${ESTE});
way["waterway"](${SUL},${OESTE},${NORTE},${ESTE});
way["highway"](${SUL},${OESTE},${NORTE},${ESTE});
way["landuse"](${SUL},${OESTE},${NORTE},${ESTE});
relation["landuse"](${SUL},${OESTE},${NORTE},${ESTE});
way["building"](${SUL},${OESTE},${NORTE},${ESTE});
);out geom;`;

async function descarregar(): Promise<void> {
  for (const servidor of ["https://overpass-api.de", "https://overpass.kumi.systems"]) {
    const r = await fetch(`${servidor}/api/interpreter`, {
      method: "POST",
      headers: { "content-type": "application/x-www-form-urlencoded", "user-agent": "casa23-mapa/1.0" },
      body: new URLSearchParams({ data: QUERY }),
    }).catch(() => null);
    const texto = r?.ok ? await r.text() : "";
    if (texto.startsWith("{")) {
      mkdirSync(path.dirname(DADOS), { recursive: true });
      writeFileSync(DADOS, texto);
      console.log(`Dados descarregados de ${servidor}.`);
      return;
    }
    console.warn(`${servidor} não respondeu; a tentar outro.`);
  }
  throw new Error("Nenhum servidor do OpenStreetMap respondeu. Tentar mais tarde.");
}

const projectar = ({ lat, lon }: { lat: number; lon: number }): Ponto => [
  (lon - OESTE) * KX * ESCALA,
  (NORTE - lat) * ESCALA,
];

/** Douglas–Peucker: menos pontos, mesmo desenho (tolerância em px). */
function simplificar(pts: Ponto[], tol: number): Ponto[] {
  if (pts.length < 3) return pts;
  const [a, b] = [pts[0]!, pts.at(-1)!];
  if (a[0] === b[0] && a[1] === b[1]) {
    // Anel fechado: partir no ponto mais afastado do início e simplificar as duas metades.
    let longe = 1;
    for (let i = 1; i < pts.length - 1; i++) {
      const d = (q: Ponto) => Math.hypot(q[0] - a[0], q[1] - a[1]);
      if (d(pts[i]!) > d(pts[longe]!)) longe = i;
    }
    return [...simplificar(pts.slice(0, longe + 1), tol).slice(0, -1), ...simplificar(pts.slice(longe), tol)];
  }
  let max = 0;
  let idx = 0;
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  const len = Math.hypot(dx, dy) || 1;
  for (let i = 1; i < pts.length - 1; i++) {
    const [x, y] = pts[i]!;
    const d = Math.abs(dy * x - dx * y + b[0] * a[1] - b[1] * a[0]) / len;
    if (d > max) [max, idx] = [d, i];
  }
  if (max <= tol) return [a, b];
  return [...simplificar(pts.slice(0, idx + 1), tol).slice(0, -1), ...simplificar(pts.slice(idx), tol)];
}

/** Sutherland–Hodgman: recorta um polígono ao rectângulo do mapa (com margem), para não guardar o que não se vê. */
function recortar(pts: Ponto[], m = 20): Ponto[] {
  const lados: [(p: Ponto) => boolean, (a: Ponto, b: Ponto) => Ponto][] = [
    [(p) => p[0] >= -m, (a, b) => corte(a, b, 0, -m)],
    [(p) => p[0] <= LARGURA + m, (a, b) => corte(a, b, 0, LARGURA + m)],
    [(p) => p[1] >= -m, (a, b) => corte(a, b, 1, -m)],
    [(p) => p[1] <= ALTURA + m, (a, b) => corte(a, b, 1, ALTURA + m)],
  ];
  function corte(a: Ponto, b: Ponto, eixo: 0 | 1, v: number): Ponto {
    const k = (v - a[eixo]) / (b[eixo] - a[eixo]);
    return [a[0] + k * (b[0] - a[0]), a[1] + k * (b[1] - a[1])];
  }
  let saida = pts;
  for (const [dentro, cruzar] of lados) {
    const entrada = saida;
    saida = [];
    for (let i = 0; i < entrada.length; i++) {
      const p = entrada[i]!;
      const q = entrada[(i + 1) % entrada.length]!;
      if (dentro(p)) saida.push(p);
      if (dentro(p) !== dentro(q)) saida.push(cruzar(p, q));
    }
    if (saida.length === 0) return [];
  }
  return saida;
}

const n = (v: number) => Math.round(v * 10) / 10;
function caminho(geo: Geo, fechar: boolean, tol = 0.6): string {
  let pts = geo.map(projectar);
  if (fechar) {
    pts = recortar(pts.slice(0, -1));
    if (pts.length < 3) return "";
    pts.push(pts[0]!);
  }
  pts = simplificar(pts, tol);
  if (pts.length < 2) return "";
  return "M" + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join("L") + (fechar ? "Z" : "");
}

/** Junta os troços de uma relação (multipolígono) em anéis fechados. */
function aneis(troços: Geo[]): Geo[] {
  const resto = troços.map((t) => [...t]);
  const feitos: Geo[] = [];
  const igual = (p: Geo[number], q: Geo[number]) => p.lat === q.lat && p.lon === q.lon;
  while (resto.length) {
    const anel = resto.shift()!;
    let mudou = true;
    while (!igual(anel[0]!, anel.at(-1)!) && mudou) {
      mudou = false;
      for (let i = 0; i < resto.length; i++) {
        const t = resto[i]!;
        if (igual(anel.at(-1)!, t[0]!)) anel.push(...t.slice(1));
        else if (igual(anel.at(-1)!, t.at(-1)!)) anel.push(...t.reverse().slice(1));
        else continue;
        resto.splice(i, 1);
        mudou = true;
        break;
      }
    }
    feitos.push(anel);
  }
  return feitos;
}

function area(e: Elemento, tol?: number): string {
  if (e.type === "way" && e.geometry) return caminho(e.geometry, true, tol);
  if (e.type === "relation" && e.members) {
    const troços = e.members.filter((m) => m.type === "way" && m.geometry && (m.role === "outer" || m.role === "inner"));
    return aneis(troços.map((m) => m.geometry!)).map((g) => caminho(g, true, tol)).join("");
  }
  return "";
}

async function main() {
  if (process.argv.includes("--descarregar") || !existsSync(DADOS)) await descarregar();
  const { elements } = JSON.parse(readFileSync(DADOS, "utf8")) as { elements: Elemento[] };
  const t = (e: Elemento) => e.tags ?? {};

  const camadas: string[] = [];
  const juntar = (filtro: (e: Elemento) => boolean, desenho: (e: Elemento) => string) =>
    elements.filter(filtro).map(desenho).filter(Boolean).join("");

  // Fundo, usos do solo, água, ribeiras, estradas, edifícios.
  camadas.push(`<rect width="${LARGURA}" height="${ALTURA}" fill="${COR.terra}"/>`);
  const verde = juntar((e) => ["forest", "meadow", "grass", "orchard", "farmland", "allotments"].includes(t(e).landuse ?? ""), (e) => area(e, 2.5));
  camadas.push(`<path d="${verde}" fill="${COR.verde}" fill-rule="evenodd"/>`);
  const mina = juntar((e) => t(e).landuse === "brownfield" || t(e).landuse === "industrial", (e) => area(e, 1.5));
  camadas.push(`<path d="${mina}" fill="${COR.mina}" fill-opacity="0.55" fill-rule="evenodd"/>`);
  const aldeia = juntar((e) => t(e).landuse === "residential", (e) => area(e, 1));
  camadas.push(`<path d="${aldeia}" fill="${COR.aldeia}" fill-rule="evenodd"/>`);
  const ribeiras = juntar((e) => ["stream", "river", "canal", "ditch", "drain"].includes(t(e).waterway ?? "") && e.type === "way", (e) => caminho(e.geometry!, false, 1.5));
  camadas.push(`<path d="${ribeiras}" fill="none" stroke="${COR.agua}" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"/>`);
  const acida = (e: Elemento) => t(e).name === "Lagoa ácida";
  const agua = juntar((e) => t(e).natural === "water" && !acida(e), (e) => area(e, 0.8));
  camadas.push(`<path d="${agua}" fill="${COR.agua}" fill-rule="evenodd"/>`);
  camadas.push(`<path d="${juntar(acida, (e) => area(e, 0.8))}" fill="${COR.aguaAcida}" fill-opacity="0.8"/>`);

  const linha = (tipos: string[], tol = 0.8) =>
    juntar((e) => e.type === "way" && tipos.includes(t(e).highway ?? ""), (e) => caminho(e.geometry!, false, tol));
  const principais = linha(["secondary", "tertiary", "unclassified"]);
  const ruas = linha(["residential", "service", "pedestrian", "living_street"]);
  const caminhos = linha(["track"], 1.5);
  camadas.push(`<path d="${caminhos}" fill="none" stroke="${COR.caminho}" stroke-width="1.2" stroke-dasharray="4 3" stroke-linecap="round"/>`);
  camadas.push(`<path d="${ruas}" fill="none" stroke="${COR.estrada}" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/>`);
  camadas.push(`<path d="${principais}" fill="none" stroke="${COR.orla}" stroke-width="6" stroke-linecap="round" stroke-linejoin="round"/>`);
  camadas.push(`<path d="${principais}" fill="none" stroke="${COR.estrada}" stroke-width="4" stroke-linecap="round" stroke-linejoin="round"/>`);
  const edificios = juntar((e) => e.type === "way" && !!t(e).building, (e) => area(e, 0.5));
  camadas.push(`<path d="${edificios}" fill="${COR.edificio}"/>`);

  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${LARGURA} ${ALTURA}" width="${LARGURA}" height="${ALTURA}">` +
    camadas.join("") +
    `</svg>\n`;

  const hash = createHash("sha256").update(svg).digest("hex").slice(0, 10);
  const nome = `mapa.${hash}.svg`;
  mkdirSync(SAIDA, { recursive: true });
  for (const f of readdirSync(SAIDA)) if (f !== nome) rmSync(path.join(SAIDA, f));
  writeFileSync(path.join(SAIDA, nome), svg);

  const pct = (v: number, total: number) => Math.round((v / total) * 1000) / 10;
  const rotulos = ROTULOS.map((r) => {
    const [x, y] = projectar(r);
    return { id: r.id, x: pct(x, LARGURA), y: pct(y, ALTURA) };
  });
  writeFileSync(GERADO, JSON.stringify({ ficheiro: `/mapa/${nome}`, largura: LARGURA, altura: ALTURA, rotulos }, null, 2) + "\n");
  console.log(`public/mapa/${nome}: ${(svg.length / 1024).toFixed(0)} KB`);
}

await main();
