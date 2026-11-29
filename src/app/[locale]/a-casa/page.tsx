import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Suspense } from "react";
import { getTranslations } from "next-intl/server";
import { Fotografia } from "@/components/site/fotografia";
import { ComCondicoes, ComDados } from "@/components/site/dinamico";
import { Galeria } from "@/components/site/galeria";
import { RESERVAR } from "@/components/site/ligacoes";
import { textosComodidades, textosRegras } from "@/components/site/opcoes";
import { AberturaPagina, PILULA_RESERVAR, Seccao } from "@/components/site/pagina";
import { Texto } from "@/components/site/texto";
import { casa } from "@/content/casa";
import { fotoEm, fotosEm } from "@/content/fotos";
import { Link } from "@/i18n/navigation";
import { localeDe } from "@/i18n/locale";
import { metadadosDaPagina } from "@/lib/metadados";

export async function generateMetadata({ params }: PageProps<"/[locale]/a-casa">): Promise<Metadata> {
  const locale = await localeDe(params);
  const t = await getTranslations({ locale, namespace: "PaginaCasa" });
  return metadadosDaPagina({ locale, pathname: "/a-casa", titulo: t("metaTitulo"), descricao: t("metaDescricao") });
}

export default async function PaginaCasa({ params }: PageProps<"/[locale]/a-casa">) {
  const locale = await localeDe(params);
  const t = await getTranslations({ locale, namespace: "PaginaCasa" });
  const foto = fotoEm("casa");

  const divisoes = [
    { titulo: t("salaTitulo"), texto: t("salaTexto") },
    { titulo: t("cozinhaTitulo"), texto: t("cozinhaTexto") },
    { titulo: t("mezanineTitulo"), texto: t("mezanineTexto") },
    { titulo: t("quartosTitulo"), texto: t("quartosTexto") },
    { titulo: t("casaDeBanhoTitulo"), texto: t("casaDeBanhoTexto") },
  ];
  // Regras fixas; as restantes (e as comodidades) vêm das Definições.
  const regrasFixas: ReactNode[] = [
    <Suspense key="horarios" fallback="…">
      <ComCondicoes>{(c) => t("regraHorarios", { entrada: c.entrada, saida: c.saida })}</ComCondicoes>
    </Suspense>,
    t("regraLotacao", { n: casa.lotacao }),
  ];

  return (
    <>
      <AberturaPagina linha1={t("tituloLinha1")} linha2={t("tituloLinha2")} intro={t("intro")} />

      {foto && (
        <div className="md:px-[5%]">
          <Fotografia
            foto={foto}
            sizes="(min-width: 768px) 90vw, 100vw"
            prioridade
            className="block h-[330px] w-full md:h-[600px] md:rounded-2xl"
          />
        </div>
      )}

      <Seccao id="divisoes" titulo={t("divisoesTitulo")}>
        <dl className="grid gap-x-10 gap-y-6 sm:grid-cols-2 lg:grid-cols-3">
          {divisoes.map((d) => (
            <div key={d.titulo} className="flex flex-col gap-1.5 border-t border-areia pt-4">
              <dt className="font-heading text-2xl">{d.titulo}</dt>
              <dd className="text-texto-secundario">
                <Texto>{d.texto}</Texto>
              </dd>
            </div>
          ))}
        </dl>
      </Seccao>

      <div className="flex flex-wrap gap-x-12 bg-areia-clara md:px-[5%]">
        <Seccao id="comodidades" titulo={t("comodidadesTitulo")} className="flex-[1_1_320px] md:px-0">
          <Suspense fallback={<Lista itens={[]} />}>
            <ComDados>{(d, l) => <Lista itens={textosComodidades(t, d, l)} />}</ComDados>
          </Suspense>
        </Seccao>
        <Seccao id="regras" titulo={t("regrasTitulo")} className="flex-[1_1_320px] pt-0 md:px-0 md:pt-20">
          <Suspense fallback={<Lista itens={regrasFixas} />}>
            <ComDados semDados={<Lista itens={regrasFixas} />}>
              {(d, l) => <Lista itens={[...regrasFixas, ...textosRegras(t, d, l)]} />}
            </ComDados>
          </Suspense>
        </Seccao>
      </div>

      <Seccao id="galeria-completa" titulo={t("galeriaTitulo")}>
        <Galeria fotos={fotosEm("galeria-completa")} variante="completa" />
        <Link href={RESERVAR} className={PILULA_RESERVAR}>
          {t("chamada")}
        </Link>
      </Seccao>
    </>
  );
}

function Lista({ itens }: { itens: ReactNode[] }) {
  return (
    <ul className="flex flex-col">
      {itens.map((i, n) => (
        <li key={n} className="border-t border-areia py-3 last:border-b">
          {typeof i === "string" ? <Texto>{i}</Texto> : i}
        </li>
      ))}
    </ul>
  );
}
