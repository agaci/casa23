import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { Calendario, CalendarioEsqueleto } from "@/components/site/calendario";
import { Fotografia } from "@/components/site/fotografia";
import { Galeria } from "@/components/site/galeria";
import { Avaliacoes, ComCondicoes, ComDados, Contactos, PrecoDesde, SeloAirbnb } from "@/components/site/dinamico";
import { MapaZona } from "@/components/site/mapa";
import { simNao } from "@/components/site/opcoes";
import { PesquisaTopo } from "@/components/site/pesquisa-topo";
import { casa, MAPA_URL } from "@/content/casa";
import { fotoEm, fotosEm, imagemPartilha } from "@/content/fotos";
import { Link } from "@/i18n/navigation";
import { localeDe } from "@/i18n/locale";
import type { Locale } from "@/i18n/routing";
import { caminho, metadadosDaPagina } from "@/lib/metadados";
import { siteUrl } from "@/lib/site";

export async function generateMetadata({ params }: PageProps<"/[locale]">): Promise<Metadata> {
  const locale = await localeDe(params);
  const t = await getTranslations({ locale, namespace: "Metadata" });
  return metadadosDaPagina({ locale, pathname: "/", descricao: t("description") });
}

const pilula =
  "inline-flex min-h-13 items-center justify-center rounded-full px-8 font-bold no-underline";

export default async function PaginaInicial({ params }: PageProps<"/[locale]">) {
  const locale = await localeDe(params);
  const [t, tc, tf, td, to, tp, tct, tm, tg, tav] = await Promise.all([
    getTranslations({ locale, namespace: "Topo" }),
    getTranslations({ locale, namespace: "Casa" }),
    getTranslations({ locale, namespace: "LaFora" }),
    getTranslations({ locale, namespace: "Disponibilidade" }),
    getTranslations({ locale, namespace: "OndeFica" }),
    getTranslations({ locale, namespace: "Perguntas" }),
    getTranslations({ locale, namespace: "Contactos" }),
    getTranslations({ locale, namespace: "Metadata" }),
    getTranslations({ locale, namespace: "Galeria" }),
    getTranslations({ locale, namespace: "Avaliacoes" }),
  ]);

  const topo = fotoEm("topo");
  const fotoCasa = fotoEm("casa");
  const laFora = [
    { foto: fotoEm("agua"), titulo: tf("aguaTitulo"), texto: tf("aguaTexto") },
    { foto: fotoEm("mina"), titulo: tf("minaTitulo"), texto: tf("minaTexto") },
    { foto: fotoEm("natureza"), titulo: tf("naturezaTitulo"), texto: tf("naturezaTexto") },
  ];
  const perguntas = [
    {
      p: tp("horasPergunta"),
      r: (
        <Suspense fallback="…">
          <ComCondicoes>{(c) => tp("horasResposta", { entrada: c.entrada, saida: c.saida })}</ComCondicoes>
        </Suspense>
      ),
    },
    {
      p: tp("estacionamentoPergunta"),
      r: (
        <Suspense fallback="…">
          <ComDados>
            {(d) => tp("estacionamentoResposta", { estacionamento: simNao(d, "estacionamento"), carregamento: simNao(d, "carregamento") })}
          </ComDados>
        </Suspense>
      ),
    },
    {
      p: tp("wifiPergunta"),
      r: (
        <Suspense fallback="…">
          <ComDados>{(d) => tp("wifiResposta", { wifi: simNao(d, "wifi"), ar: simNao(d, "ar") })}</ComDados>
        </Suspense>
      ),
    },
    {
      p: tp("animaisPergunta"),
      r: (
        <Suspense fallback="…">
          <ComDados>{(d) => tp("animaisResposta", { v: d.regras.animais })}</ComDados>
        </Suspense>
      ),
    },
  ];

  return (
    <>
      <DadosEstruturados locale={locale} descricao={tm("description")} />

      {/* Topo: no telemóvel, fotografia e frase em cima e datas por baixo; no computador, datas sobre a fotografia */}
      <section
        aria-labelledby="titulo-topo"
        className="relative flex min-h-[calc(100svh-68px)] flex-col md:min-h-[700px] md:justify-end md:gap-7 md:px-[5%] md:pb-10"
      >
        <div className="relative flex flex-1 flex-col justify-end px-5 pt-28 pb-6 md:static md:flex-none md:p-0">
          <div className="absolute inset-0 overflow-hidden">
            {topo && <Fotografia foto={topo} sizes="100vw" prioridade className="size-full" />}
            <div className="veu-foto absolute inset-0" />
          </div>
          <div className="relative flex flex-col gap-2.5 text-white md:gap-3">
            <h1
              id="titulo-topo"
              className="max-w-[760px] text-[38px] leading-[1.12] md:text-[clamp(40px,5.4vw,72px)] md:leading-[1.08]"
            >
              {t("tituloLinha1")} <br className="hidden md:inline" />
              {t("tituloLinha2")}
            </h1>
            <p className="text-[15px] md:text-lg">{t("subtitulo")}</p>
            <Suspense>
              <SeloAirbnb className="text-sm md:text-base" />
            </Suspense>
          </div>
        </div>
        <div className="relative px-5 pt-4 pb-5 md:p-0">
          <PesquisaTopo lotacao={casa.lotacao} />
        </div>
      </section>

      {/* A Casa */}
      <section
        id="casa"
        aria-labelledby="titulo-casa"
        className="flex flex-col md:flex-row md:flex-wrap md:items-center md:gap-14 md:px-[5%] md:py-28"
      >
        <div className="md:order-last md:flex-[1.4_1_420px]">
          {fotoCasa && (
            <Fotografia
              foto={fotoCasa}
              sizes="(min-width: 768px) 55vw, 100vw"
              className="block h-[330px] w-full md:h-[560px] md:rounded-2xl"
            />
          )}
        </div>
        <div className="flex flex-col gap-3.5 px-5 py-6 md:flex-[1_1_360px] md:gap-6 md:p-0">
          <h2 id="titulo-casa" className="text-[30px] leading-[1.15] md:text-[46px]">
            {tc("tituloLinha1")}
            <br />
            {tc("tituloLinha2")}
          </h2>
          <p className="max-w-[480px] text-texto-secundario md:text-lg">{tc("texto")}</p>
          <p className="font-bold md:hidden">{tc("resumo", { hospedes: casa.lotacao, quartos: casa.quartos })}</p>
          <ul className="hidden max-w-[480px] grid-cols-2 gap-px border-y border-areia bg-areia md:grid">
            <li className="bg-cal py-4">
              <span className="block font-heading text-[30px] leading-tight">{casa.lotacao}</span>
              {tc("hospedes", { n: casa.lotacao })}
            </li>
            <li className="bg-cal py-4 pl-5">
              <span className="block font-heading text-[30px] leading-tight">{casa.quartos}</span>
              {tc("quartos", { n: casa.quartos })}
            </li>
            <li className="bg-cal py-4 font-semibold">{tc("mezanine")}</li>
            <li className="bg-cal py-4 pl-5 font-semibold">{tc("cozinha")}</li>
          </ul>
          <Link href="/a-casa" className="inline-flex min-h-toque items-center self-start font-bold">
            {tc("conhecer")}
          </Link>
        </div>
      </section>

      {/* Galeria */}
      <section id="galeria" aria-label={tg("titulo")} className="px-5 pb-16 md:px-[5%] md:pb-28">
        <Galeria fotos={fotosEm("galeria")} variante="principal" />
      </section>

      {/* Lá fora */}
      <section
        id="experiencia"
        aria-labelledby="titulo-lafora"
        className="flex flex-col gap-12 bg-eucalipto px-5 py-16 text-cal md:px-[5%] md:py-26"
      >
        <h2 id="titulo-lafora" className="text-[30px] leading-[1.15] md:text-[46px]">
          {tf("titulo")}
        </h2>
        <div className="flex flex-wrap gap-8">
          {laFora.map(({ foto, titulo, texto }) => (
            <article key={titulo} className="flex flex-[1_1_280px] flex-col gap-3.5">
              {foto && (
                <Fotografia
                  foto={foto}
                  tom="escuro"
                  sizes="(min-width: 768px) 30vw, 100vw"
                  className="block h-[260px] w-full rounded-[18px] md:h-[320px]"
                />
              )}
              <h3 className="text-[28px] font-medium">{titulo}</h3>
              <p className="text-areia-clara">{texto}</p>
            </article>
          ))}
        </div>
        <Link href="/experiencia" className="inline-flex min-h-toque items-center self-start font-bold text-cal hover:text-areia">
          {tf("mais")}
        </Link>
      </section>

      {/* Disponibilidade */}
      <section
        id="disponibilidade"
        aria-labelledby="titulo-disponibilidade"
        className="flex scroll-mt-4 flex-wrap items-start gap-12 px-5 py-16 md:px-[5%] md:py-26"
      >
        <div className="flex flex-[1_1_280px] flex-col gap-4.5">
          <h2 id="titulo-disponibilidade" className="text-[30px] leading-[1.15] md:text-[46px]">
            {td("titulo")}
          </h2>
          <p className="text-lg">
            {td.rich("desde", {
              preco: () => (
                <strong className="font-heading text-[32px] font-medium">
                  <Suspense fallback="…">
                    <PrecoDesde />
                  </Suspense>
                </strong>
              ),
            })}
          </p>
          <Suspense fallback={<p className="min-h-[4.8em] text-texto-secundario">…</p>}>
            <ComCondicoes>
              {(c) => (
                <p className="text-texto-secundario">
                  {td("estadiaMinima", { n: c.estadiaMinima })}
                  <br />
                  {td("horarios", { entrada: c.entrada, saida: c.saida })}
                  <br />
                  {td("reembolso", { n: c.reembolsoTotalDias })}
                </p>
              )}
            </ComCondicoes>
          </Suspense>
          <Link href="/reservar" className={`${pilula} self-start bg-poente text-white hover:bg-poente-escuro hover:text-white`}>
            {td("escolherDatas")}
          </Link>
          <p className="text-sm text-texto-secundario">{td("legenda")}</p>
        </div>
        <Suspense fallback={<CalendarioEsqueleto rotulo={td("aCarregar")} />}>
          <Calendario semDados={td("indisponivel")} />
        </Suspense>
      </section>

      {/* Onde fica e Perguntas */}
      <section className="flex flex-wrap gap-12 px-5 pb-16 md:px-[5%] md:pb-26">
        <div className="flex flex-[1_1_360px] flex-col gap-4.5">
          <h2 className="text-[30px] leading-[1.15] md:text-4xl">{to("titulo")}</h2>
          <MapaZona />
          <p className="text-texto-secundario">{to("texto")}</p>
          <a
            href={MAPA_URL}
            target="_blank"
            rel="noopener noreferrer"
            className={`${pilula} self-start border-2 border-eucalipto text-carvao hover:bg-areia-clara hover:text-carvao`}
          >
            {to("verMapa")}
            <span className="sr-only"> {to("novoSeparador")}</span>
          </a>
        </div>
        <div className="flex flex-[1_1_360px] flex-col">
          <h2 className="mb-3.5 text-[30px] leading-[1.15] md:text-4xl">{tp("titulo")}</h2>
          {perguntas.map(({ p, r }, i) => (
            <details key={p} open={i === 0} className="group border-t border-areia py-2 last:border-b">
              <summary className="flex min-h-toque cursor-pointer items-center font-bold">{p}</summary>
              <p className="pb-2 text-texto-secundario">{r}</p>
            </details>
          ))}
        </div>
      </section>

      {/* Avaliações: só reais, com origem; escondida enquanto não houver nenhuma */}
      <Suspense>
        <Avaliacoes
          titulo={tav("titulo")}
          origens={{ airbnb: tav("airbnb"), google: tav("google"), directa: tav("directa"), outra: tav("outra") }}
        />
      </Suspense>

      {/* Contactos */}
      <section
        id="contactos"
        aria-labelledby="titulo-contactos"
        className="flex flex-wrap items-center justify-between gap-6 bg-areia-clara px-5 py-14 md:px-[5%] md:py-18"
      >
        <h2 id="titulo-contactos" className="text-[30px] leading-[1.15] md:text-4xl">
          {tct("titulo")}
        </h2>
        <Suspense fallback={<div className="min-h-13" />}>
          <Contactos rotuloWhatsapp={tct("whatsapp")} />
        </Suspense>
      </section>
    </>
  );
}

/** Dados estruturados (schema.org): sem morada exacta, sem avaliações, sem preços inventados. */
function DadosEstruturados({ locale, descricao }: { locale: Locale; descricao: string }) {
  const base = siteUrl();
  const dados = {
    "@context": "https://schema.org",
    "@type": "LodgingBusiness",
    name: casa.nome,
    description: descricao,
    url: base + caminho(locale, "/"),
    ...(imagemPartilha ? { image: base + imagemPartilha } : {}),
    address: { "@type": "PostalAddress", addressLocality: "Mina de São Domingos", addressCountry: "PT" },
  };
  return (
    <script
      type="application/ld+json"
      dangerouslySetInnerHTML={{ __html: JSON.stringify(dados).replace(/</g, "\\u003c") }}
    />
  );
}
