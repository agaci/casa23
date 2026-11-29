import { getLocale, getTranslations } from "next-intl/server";
import type { ReactNode } from "react";
import { LINGUA, type Locale } from "@/i18n/routing";
import { filtroFotos } from "@/content/opcoes-casa";
import { formatarEuros, formatarHora } from "@/lib/formatar";
import { dadosPublicos, type DadosPublicos } from "@/servidor/publico";
import { Marcador } from "./marcador";

// Partes do site que dependem da base de dados (condições e preços). Usar sempre dentro de <Suspense>.

export type Condicoes = DadosPublicos["condicoes"] & { entrada: string; saida: string };

/**
 * Dá as condições em vigor (horas já formatadas no idioma) a quem as mostra.
 * Sem base de dados, mostra `semDados` (por omissão, nada).
 */
export async function ComCondicoes({
  children,
  semDados = null,
}: {
  children: (c: Condicoes) => ReactNode;
  semDados?: ReactNode;
}) {
  const dados = await dadosPublicos();
  if (!dados) return semDados;
  const locale = (await getLocale()) as Locale;
  const c = dados.condicoes;
  return children({ ...c, entrada: formatarHora(locale, c.horaEntrada), saida: formatarHora(locale, c.horaSaida) });
}

/**
 * Dá os dados do site (Definições) a quem os mostra, com o idioma da página.
 * Sem base de dados, mostra `semDados` (por omissão, nada).
 */
export async function ComDados({
  children,
  semDados = null,
}: {
  children: (d: DadosPublicos, locale: Locale) => ReactNode;
  semDados?: ReactNode;
}) {
  const dados = await dadosPublicos();
  if (!dados) return semDados;
  return children(dados, (await getLocale()) as Locale);
}

/** Tom comum das fotografias (Definições › Fotografias): define --foto-filtro, usado pela classe foto-tom. */
export async function EstiloFotos() {
  const dados = await dadosPublicos();
  if (!dados) return null;
  return <style>{`:root{--foto-filtro:${filtroFotos(dados.fotosTom)}}`}</style>;
}

/**
 * Selo da classificação no Airbnb (Definições › Avaliações): "★ 5,0 · 23 avaliações no Airbnb · Favorito dos hóspedes…".
 * Sem nota ou sem número de avaliações, não aparece. Sem ligação para o Airbnb (as reservas fazem-se aqui).
 */
export async function SeloAirbnb({ className }: { className?: string }) {
  const s = (await dadosPublicos())?.selo;
  if (!s) return null;
  const locale = (await getLocale()) as Locale;
  const t = await getTranslations({ locale, namespace: "Selo" });
  const nota = new Intl.NumberFormat(LINGUA[locale], { minimumFractionDigits: 1, maximumFractionDigits: 1 }).format(s.nota);
  const distincoes = [s.favorito && t("favorito"), s.top5 && t("top5"), s.superhost && t("superhost")].filter(
    (x): x is string => typeof x === "string",
  );
  return (
    <p className={className} data-selo>
      <span aria-hidden="true">★ </span>
      <span className="sr-only">{t("rotulo")} </span>
      <strong>{nota}</strong>
      {" · "}
      {t("avaliacoes", { n: s.avaliacoes })}
      {distincoes.map((d) => (
        <span key={d}>
          {" · "}
          {d}
        </span>
      ))}
    </p>
  );
}

/** Valor em falta nos textos: "[...]" é mostrado como marcador pelo componente Texto. */
export const emFalta = (valor: string | null | undefined, rotulo: string) => valor || `[${rotulo}]`;

/** "95 €" — o preço mais baixo por noite nos próximos 12 meses. Sem preços: marcador [PREÇO]. */
export async function PrecoDesde() {
  const dados = await dadosPublicos();
  if (!dados) return "—";
  if (dados.precoDesdeCent === null) return <Marcador>PREÇO</Marcador>;
  return formatarEuros((await getLocale()) as Locale, dados.precoDesdeCent);
}

const PILULA = "inline-flex min-h-13 items-center justify-center rounded-full px-8 font-bold no-underline";

/** WhatsApp e email de contacto (Definições). Sem valor: marcador. */
export async function Contactos({ rotuloWhatsapp }: { rotuloWhatsapp: string }) {
  const dados = await dadosPublicos();
  const c = dados?.contactos ?? { whatsapp: null, email: null };
  return (
    <div className="flex flex-wrap gap-3.5">
      {c.whatsapp ? (
        <a href={`https://wa.me/${c.whatsapp}`} className={`${PILULA} bg-eucalipto text-white hover:bg-carvao hover:text-white`}>
          {rotuloWhatsapp}
        </a>
      ) : (
        <span className={`${PILULA} gap-1.5 bg-eucalipto text-white`}>
          {rotuloWhatsapp} <Marcador>NÚMERO</Marcador>
        </span>
      )}
      {c.email ? (
        <a href={`mailto:${c.email}`} className={`${PILULA} border-2 border-eucalipto text-carvao hover:bg-cal hover:text-carvao`}>
          {c.email}
        </a>
      ) : (
        <span className={`${PILULA} border-2 border-eucalipto text-carvao`}>
          <Marcador>EMAIL</Marcador>
        </span>
      )}
    </div>
  );
}

/** Número RNAL (Definições). Sem valor: marcador. */
export async function Rnal() {
  const dados = await dadosPublicos();
  return dados?.rnal ?? <Marcador>NÚMERO</Marcador>;
}

/** Entidade de resolução alternativa de litígios (Definições). Sem valor: marcador. */
export async function Litigios({
  novoSeparador,
  className = "text-areia-clara hover:text-cal",
}: {
  novoSeparador: string;
  /** Cor da ligação: por omissão, para o rodapé escuro. */
  className?: string;
}) {
  const l = (await dadosPublicos())?.litigios;
  if (!l) return <Marcador>ENTIDADE COMPETENTE E ENDEREÇO</Marcador>;
  if (!l.url) return l.nome;
  return (
    <a href={l.url} target="_blank" rel="noopener noreferrer" className={className}>
      {l.nome}
      <span className="sr-only"> {novoSeparador}</span>
    </a>
  );
}

/** Avaliações reais (Definições). Sem nenhuma visível, a secção não aparece. */
export async function Avaliacoes({ titulo, origens }: { titulo: string; origens: Record<string, string> }) {
  const lista = (await dadosPublicos())?.avaliacoes ?? [];
  if (lista.length === 0) return null;
  const locale = (await getLocale()) as Locale;
  return (
    <section aria-labelledby="titulo-avaliacoes" className="flex flex-col gap-8 px-5 pb-16 md:px-[5%] md:pb-26" data-avaliacoes>
      <div className="flex flex-col gap-2">
        <h2 id="titulo-avaliacoes" className="text-[30px] leading-[1.15] md:text-4xl">
          {titulo}
        </h2>
        <SeloAirbnb className="text-texto-secundario" />
      </div>
      <ul className="grid gap-4 md:grid-cols-2">
        {lista.map((a) => (
          <li key={a.id} className="flex flex-col gap-3 rounded-xl bg-white p-5">
            <blockquote lang={LINGUA[a.idioma]} className="text-lg">
              “{a.texto}”
            </blockquote>
            <p className="text-sm text-texto-secundario">
              {a.autor} · {origens[a.origem] ?? a.origem} ·{" "}
              {new Intl.DateTimeFormat(LINGUA[locale], { month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(a.dia + "T00:00:00Z"))}
            </p>
          </li>
        ))}
      </ul>
    </section>
  );
}
