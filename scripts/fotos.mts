// `pnpm fotos`: gera as versões publicadas das fotografias.
// Lê fotos/fotos.json e os originais em fotos/; escreve public/fotos/ e src/content/fotos.gerado.json.
// Cada imagem sai em várias larguras, em AVIF e WebP, sempre sem metadados (EXIF, GPS, perfil da câmara).

import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { impressaoDoManifesto } from "../src/content/fotos-impressao.ts";
import { manifestoSchema, type Ajuste, type Foto, type FotosGeradas } from "../src/content/fotos-esquema.ts";

const RAIZ = path.resolve(import.meta.dirname, "..");
const ORIGINAIS = path.join(RAIZ, "fotos");
const SAIDA = path.join(RAIZ, "public", "fotos");
const GERADO = path.join(RAIZ, "src", "content", "fotos.gerado.json");

// Mudar VERSAO quando mudarem as definições abaixo, para forçar a regeneração.
const VERSAO = "1";
const LARGURAS = [480, 768, 1080, 1440, 1920, 2560];
const AVIF = { quality: 50, effort: 4 } as const;
const WEBP = { quality: 74 } as const;

const SEM_PERDAS = { compressionLevel: 0 } as const;

/** Aplica um ajuste de cor (ver ajusteSchema). Cada passo é uma passagem própria, para a ordem ser sempre a mesma. */
async function graduar(imagem: Buffer, a: Ajuste): Promise<Buffer> {
  let b = imagem;
  if (a.brilho !== undefined || a.saturacao !== undefined) {
    b = await sharp(b)
      .modulate({ brightness: a.brilho ?? 1, saturation: a.saturacao ?? 1 })
      .png(SEM_PERDAS)
      .toBuffer();
  }
  const t = a.calor ?? 0;
  const c = a.contraste ?? 1;
  const m = a.mate ?? 0;
  if (t !== 0 || c !== 1 || m !== 0) {
    // Por canal (R, G, B): temperatura, contraste à volta de 128 e pretos levantados.
    const mult = [1 + 0.1 * t, 1 + 0.03 * t, 1 - 0.12 * t].map((x) => x * c * (1 - m));
    const soma = 128 * (1 - c) * (1 - m) + m * 70;
    b = await sharp(b).linear(mult, [soma, soma, soma]).png(SEM_PERDAS).toBuffer();
  }
  if (a.vinheta) {
    const { width, height } = await sharp(b).metadata();
    const svg =
      `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}"><defs>` +
      `<radialGradient id="v" cx="50%" cy="50%" r="75%"><stop offset="45%" stop-color="#000" stop-opacity="0"/>` +
      `<stop offset="100%" stop-color="#000" stop-opacity="${a.vinheta}"/></radialGradient></defs>` +
      `<rect width="100%" height="100%" fill="url(#v)"/></svg>`;
    b = await sharp(b).composite([{ input: Buffer.from(svg) }]).png(SEM_PERDAS).toBuffer();
  }
  return b;
}

async function main() {
  const texto = readFileSync(path.join(ORIGINAIS, "fotos.json"), "utf8");
  const resultado = manifestoSchema.safeParse(JSON.parse(texto));
  if (!resultado.success) {
    console.error("fotos/fotos.json tem erros:");
    for (const i of resultado.error.issues) console.error(`  - ${i.path.join(".")}: ${i.message}`);
    process.exit(1);
  }
  const manifesto = resultado.data;
  mkdirSync(SAIDA, { recursive: true });

  const esperados = new Set<string>();
  const fotos: Foto[] = [];
  let partilha: string | null = null;

  for (const entrada of manifesto.fotos) {
    if (entrada.ficheiro === null) {
      fotos.push({ id: entrada.id, lugares: entrada.lugares, marcador: entrada.marcador, imagem: null });
      continue;
    }

    const original = path.join(ORIGINAIS, entrada.ficheiro);
    if (!existsSync(original)) {
      console.error(`Falta o ficheiro fotos/${entrada.ficheiro} (foto "${entrada.id}").`);
      process.exit(1);
    }
    // O tom comum a todas as fotografias não é gravado: aplica-se no site (Definições › Fotografias).
    const ajustes = entrada.ajuste ? [entrada.ajuste] : [];
    const hash = createHash("sha256")
      .update(VERSAO)
      .update(JSON.stringify(ajustes))
      .update(readFileSync(original))
      .digest("hex")
      .slice(0, 10);
    const base = `${entrada.id}.${hash}`;

    // rotate() sem argumentos aplica a orientação EXIF; a saída do sharp não leva metadados.
    let bytes: Buffer = await sharp(readFileSync(original)).rotate().png(SEM_PERDAS).toBuffer();
    for (const a of ajustes) bytes = await graduar(bytes, a);

    const { width: largura, height: altura } = await sharp(bytes).metadata();
    if (!largura || !altura) throw new Error(`Não foi possível ler as dimensões de ${entrada.ficheiro}`);

    const larguras = LARGURAS.filter((l) => l <= largura);
    if (larguras.length === 0) larguras.push(largura);

    let geradas = 0;
    for (const l of larguras) {
      for (const formato of ["avif", "webp"] as const) {
        const nome = `${base}-${l}.${formato}`;
        esperados.add(nome);
        const destino = path.join(SAIDA, nome);
        if (existsSync(destino)) continue;
        const img = sharp(bytes).resize({ width: l });
        await (formato === "avif" ? img.avif(AVIF) : img.webp(WEBP)).toFile(destino);
        geradas++;
      }
    }

    const mini = await sharp(bytes).resize({ width: 24 }).webp({ quality: 40 }).toBuffer();
    const desfocada = `data:image/webp;base64,${mini.toString("base64")}`;

    if (partilha === null && entrada.lugares.includes("topo")) {
      const nome = `partilha.${hash}.jpg`;
      esperados.add(nome);
      const destino = path.join(SAIDA, nome);
      if (!existsSync(destino)) {
        await sharp(bytes)
          .resize({ width: 1200, height: 630, fit: "cover" })
          .jpeg({ quality: 80, mozjpeg: true })
          .toFile(destino);
      }
      partilha = `/fotos/${nome}`;
    }

    fotos.push({
      id: entrada.id,
      lugares: entrada.lugares,
      foco: entrada.foco,
      alt: entrada.alt,
      imagem: { largura, altura, larguras, base, desfocada },
    });
    console.log(`${entrada.id}: ${largura}×${altura}, ${larguras.length} larguras (${geradas} ficheiros novos)`);
  }

  // Remover versões antigas (fotografias trocadas ou retiradas).
  for (const nome of readdirSync(SAIDA)) {
    if (!esperados.has(nome)) {
      rmSync(path.join(SAIDA, nome));
      console.log(`removido: public/fotos/${nome}`);
    }
  }

  const gerado: FotosGeradas = { manifesto: impressaoDoManifesto(texto), partilha, fotos };
  writeFileSync(GERADO, JSON.stringify(gerado, null, 2) + "\n");
  const espacos = fotos.filter((f) => f.imagem === null).map((f) => f.id);
  console.log(`\n${fotos.length - espacos.length} fotografias publicadas.`);
  if (espacos.length) console.log(`Espaços reservados (sem fotografia): ${espacos.join(", ")}`);
}

await main();
