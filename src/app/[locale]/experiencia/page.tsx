import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { cn } from "cn";
import { Suspense } from "react";
import { ComDados } from "@/components/site/dinamico";
import { Fotografia } from "@/components/site/fotografia";
import { RESERVAR } from "@/components/site/ligacoes";
import { Marcador } from "@/components/site/marcador";
import { AberturaPagina, PILULA_RESERVAR, Seccao } from "@/components/site/pagina";
import { fotoEm } from "@/content/fotos";
import { Link } from "@/i18n/navigation";
import { localeDe } from "@/i18n/locale";
import { metadadosDaPagina } from "@/lib/metadados";

export async function generateMetadata({ params }: PageProps<"/[locale]/experiencia">): Promise<Metadata> {
  const locale = await localeDe(params);
  const t = await getTranslations({ locale, namespace: "PaginaExperiencia" });
  return metadadosDaPagina({
    locale,
    pathname: "/experiencia",
    titulo: t("metaTitulo"),
    descricao: t("metaDescricao"),
  });
}

export default async function PaginaExperiencia({ params }: PageProps<"/[locale]/experiencia">) {
  const locale = await localeDe(params);
  const [t, tf, tn] = await Promise.all([
    getTranslations({ locale, namespace: "PaginaExperiencia" }),
    getTranslations({ locale, namespace: "LaFora" }),
    getTranslations({ locale, namespace: "Navegacao" }),
  ]);

  /** Distância (Definições › A casa). Sem valor: marcador. */
  const valor = (qual: "praia" | "mertola") => (
    <Suspense fallback="…">
      <ComDados>{(d) => d.distancias[qual] ?? <Marcador>A CONFIRMAR</Marcador>}</ComDados>
    </Suspense>
  );
  const distancia = (qual: "praia" | "mertola") => (
    <p className="text-sm">
      {t("distancia")} {valor(qual)}
    </p>
  );

  const blocos = [
    { id: "agua", foto: fotoEm("agua"), titulo: tf("aguaTitulo"), texto: tf("aguaTexto"), extra: distancia("praia") },
    { id: "mina", foto: fotoEm("mina"), titulo: tf("minaTitulo"), texto: tf("minaTexto"), extra: null },
    { id: "natureza", foto: fotoEm("natureza"), titulo: tf("naturezaTitulo"), texto: tf("naturezaTexto"), extra: null },
  ];

  return (
    <>
      <AberturaPagina linha1={t("tituloLinha1")} linha2={t("tituloLinha2")} intro={t("intro")} />

      <div className="flex flex-col gap-14 bg-eucalipto px-5 py-14 text-cal md:gap-20 md:px-[5%] md:py-24">
        {blocos.map((b, i) => (
          <section
            key={b.id}
            id={b.id}
            aria-labelledby={`titulo-${b.id}`}
            className="flex flex-col gap-6 md:flex-row md:items-center md:gap-14"
          >
            {b.foto && (
              <div className={cn("md:flex-[1.3_1_0]", i % 2 === 1 && "md:order-last")}>
                <Fotografia
                  foto={b.foto}
                  tom="escuro"
                  sizes="(min-width: 768px) 55vw, 100vw"
                  prioridade={i === 0}
                  className="block h-[280px] w-full rounded-[18px] md:h-[460px]"
                />
              </div>
            )}
            <div className="flex flex-col gap-3.5 md:flex-[1_1_0]">
              <h2 id={`titulo-${b.id}`} className="text-[34px] font-medium md:text-[40px]">
                {b.titulo}
              </h2>
              <p className="text-lg text-areia-clara">{b.texto}</p>
              {b.extra}
            </div>
          </section>
        ))}
      </div>

      <Seccao id="arredores" titulo={t("arredoresTitulo")}>
        <ul className="flex max-w-[640px] flex-col">
          <li className="flex flex-col gap-1 border-y border-areia py-4">
            <span className="font-semibold">{t("mertola")}</span>
            <span className="text-texto-secundario">
              {t("distancia")} {valor("mertola")}
            </span>
          </li>
          <li className="border-b border-areia py-4 font-semibold">{t("aldeia")}</li>
          <li className="border-b border-areia py-4 font-semibold">{t("trilhos")}</li>
        </ul>
        <Link href={RESERVAR} className={PILULA_RESERVAR}>
          {tn("reservar")}
        </Link>
      </Seccao>
    </>
  );
}
