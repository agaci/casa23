import { notFound } from "next/navigation";
import { Button } from "@/components/ui/button";

// Página de verificação dos tokens de desenho. Só existe em desenvolvimento.
const cores = [
  ["cal", "#F7F5F0", "fundo"],
  ["areia", "#D9C7A7", "linhas, destaques suaves"],
  ["areia-clara", "#E9E0CE", "blocos suaves"],
  ["madeira", "#B78757", "decorativo; não usar em texto sobre fundo claro"],
  ["carvao", "#1D1F1C", "texto, rodapé"],
  ["texto-secundario", "#4A4D47", "texto de apoio"],
  ["eucalipto", "#3E4A38", "secções escuras, navegação activa, confirmados"],
  ["poente", "#A4551F", "botão principal, texto branco"],
  ["poente-escuro", "#8F4719", "prazos a terminar"],
  ["albufeira", "#B0C5DB", "mapa, reservas Airbnb"],
  ["ocupado", "#EFEBE2", "dias indisponíveis (fundo)"],
  ["ocupado-texto", "#66685F", "dias indisponíveis (texto)"],
  ["contorno", "#8A8C82", "contorno de campos"],
] as const;

export default function TokensPage() {
  if (process.env.NODE_ENV === "production") notFound();

  return (
    <main className="mx-auto max-w-5xl space-y-10 px-[5%] py-12">
      <h1 className="text-4xl">Tokens de desenho</h1>

      <section className="space-y-4">
        <h2 className="text-2xl">Cores</h2>
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {cores.map(([nome, hex, uso]) => (
            <li key={nome} className="flex items-center gap-3 rounded-lg bg-white p-3">
              <span
                className="size-12 shrink-0 rounded-sm border border-areia"
                style={{ background: `var(--color-${nome})` }}
              />
              <span className="text-sm">
                <strong className="block">{nome}</strong>
                {hex} · {uso}
              </span>
            </li>
          ))}
        </ul>
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl">Tipos de letra</h2>
        <p className="font-heading text-5xl font-normal">Fraunces 400 — Por dentro, luz.</p>
        <p className="font-heading text-5xl font-medium">Fraunces 500 — Lá fora, água.</p>
        {[400, 500, 600, 700].map((w) => (
          <p key={w} style={{ fontWeight: w }}>
            Manrope {w} — Duas casas de mineiro. Uma casa de hoje. 1 234,56 €
          </p>
        ))}
      </section>

      <section className="space-y-3">
        <h2 className="text-2xl">Forma e botões</h2>
        <div className="flex flex-wrap items-center gap-4">
          <a
            href="#"
            className="inline-flex min-h-toque items-center rounded-full bg-poente px-7 font-bold text-white hover:bg-poente-escuro hover:text-white"
          >
            Reservar
          </a>
          <Button>Botão shadcn</Button>
          <Button variant="outline">Contorno</Button>
          <span className="rounded-md bg-ocupado px-3 py-2 text-ocupado-texto line-through">
            12
          </span>
          <span className="rounded-md bg-albufeira px-3 py-2 text-carvao">Airbnb</span>
          <span className="rounded-md bg-eucalipto px-3 py-2 text-white">Confirmada</span>
        </div>
        <label className="flex max-w-sm flex-col gap-1 text-sm text-texto-secundario">
          Campo
          <input
            className="min-h-toque rounded-md border border-contorno bg-white px-3 text-base text-carvao"
            placeholder="Nome completo"
          />
        </label>
      </section>
    </main>
  );
}
