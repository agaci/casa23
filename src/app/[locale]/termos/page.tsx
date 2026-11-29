import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ComCondicoes, ComDados, emFalta, Litigios } from "@/components/site/dinamico";
import { textosRegras } from "@/components/site/opcoes";
import { Texto } from "@/components/site/texto";
import { PaginaLegal } from "@/components/site/pagina-legal";
import { casa } from "@/content/casa";
import { localeDe } from "@/i18n/locale";
import { metadadosDaPagina } from "@/lib/metadados";

// Rascunho: actualizado na fase 6 (check-in e SIBA). Só entra em vigor depois de revisto por quem tenha competência jurídica.

export async function generateMetadata({ params }: PageProps<"/[locale]/termos">): Promise<Metadata> {
  const locale = await localeDe(params);
  const t = await getTranslations({ locale, namespace: "Termos" });
  return metadadosDaPagina({
    locale,
    pathname: "/termos",
    titulo: t("metaTitulo"),
    descricao: t("metaDescricao"),
    indexar: !casa.legalEmRascunho,
  });
}

export default async function PaginaTermos({ params }: PageProps<"/[locale]/termos">) {
  const locale = await localeDe(params);
  const [t, tc, tl] = await Promise.all([
    getTranslations({ locale, namespace: "Termos" }),
    getTranslations({ locale, namespace: "PaginaCasa" }),
    getTranslations({ locale, namespace: "Rodape" }),
  ]);

  return (
    <PaginaLegal
      titulo={t("titulo")}
      avisoRascunho={t("rascunho")}
      seccoes={[
        {
          titulo: t("titularTitulo"),
          texto: (
            <Suspense fallback="…">
              <ComDados>
                {(d) => (
                  <Texto>
                    {t("titularTexto", {
                      nome: emFalta(d.titular.nome, "NOME DO TITULAR"),
                      nif: emFalta(d.titular.nif, "NIF"),
                      morada: emFalta(d.titular.morada, "MORADA DO TITULAR"),
                      email: emFalta(d.contactos.email, "EMAIL"),
                      rnal: emFalta(d.rnal, "RNAL"),
                    })}
                  </Texto>
                )}
              </ComDados>
            </Suspense>
          ),
        },
        { titulo: t("reservaTitulo"), texto: t("reservaTexto") },
        {
          titulo: t("pagamentoTitulo"),
          texto: (
            <Suspense fallback="…">
              <ComDados>{(d) => t("pagamentoTexto", { horas: d.reserva.prazoPagamentoHoras })}</ComDados>
            </Suspense>
          ),
        },
        {
          titulo: t("cancelamentoTitulo"),
          texto: (
            <Suspense fallback="…">
              <ComCondicoes>{(c) => t("cancelamentoTexto", { n: c.reembolsoTotalDias })}</ComCondicoes>
            </Suspense>
          ),
        },
        { titulo: t("livreResolucaoTitulo"), texto: t("livreResolucaoTexto") },
        {
          titulo: t("estadiaTitulo"),
          texto: (
            <Suspense fallback="…">
              <ComCondicoes>{(c) => t("estadiaTexto", { n: casa.lotacao, entrada: c.entrada, saida: c.saida })}</ComCondicoes>
            </Suspense>
          ),
        },
        { titulo: t("checkinTitulo"), texto: t("checkinTexto") },
        {
          titulo: t("regrasTitulo"),
          texto: (
            <Suspense fallback="…">
              <ComDados>{(d, l) => textosRegras(tc, d, l).join(" ")}</ComDados>
            </Suspense>
          ),
        },
        {
          titulo: t("litigiosTitulo"),
          texto: t.rich("litigiosTexto", {
            entidade: () => (
              <Suspense fallback="…">
                <Litigios novoSeparador={tl("novoSeparador")} className="text-eucalipto underline hover:text-carvao" />
              </Suspense>
            ),
          }),
        },
        { titulo: t("leiTitulo"), texto: t("leiTexto") },
      ]}
    />
  );
}
