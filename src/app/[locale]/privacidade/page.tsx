import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { ComDados, emFalta } from "@/components/site/dinamico";
import { PaginaLegal } from "@/components/site/pagina-legal";
import { Texto } from "@/components/site/texto";
import { casa } from "@/content/casa";
import { localeDe } from "@/i18n/locale";
import { metadadosDaPagina } from "@/lib/metadados";

// Rascunho: actualizado na fase 6 (check-in e SIBA). Só entra em vigor depois de revisto por quem tenha competência jurídica.

export async function generateMetadata({ params }: PageProps<"/[locale]/privacidade">): Promise<Metadata> {
  const locale = await localeDe(params);
  const t = await getTranslations({ locale, namespace: "Privacidade" });
  return metadadosDaPagina({
    locale,
    pathname: "/privacidade",
    titulo: t("metaTitulo"),
    descricao: t("metaDescricao"),
    indexar: !casa.legalEmRascunho,
  });
}

export default async function PaginaPrivacidade({ params }: PageProps<"/[locale]/privacidade">) {
  const locale = await localeDe(params);
  const [t, tt] = await Promise.all([
    getTranslations({ locale, namespace: "Privacidade" }),
    getTranslations({ locale, namespace: "Termos" }),
  ]);

  return (
    <PaginaLegal
      titulo={t("titulo")}
      avisoRascunho={tt("rascunho")}
      seccoes={[
        {
          titulo: t("responsavelTitulo"),
          texto: (
            <Suspense fallback="…">
              <ComDados>
                {(d) => (
                  <Texto>
                    {t("responsavelTexto", {
                      nome: emFalta(d.titular.nome, "NOME DO TITULAR"),
                      nif: emFalta(d.titular.nif, "NIF"),
                      morada: emFalta(d.titular.morada, "MORADA DO TITULAR"),
                      email: emFalta(d.contactos.email, "EMAIL"),
                    })}
                  </Texto>
                )}
              </ComDados>
            </Suspense>
          ),
        },
        { titulo: t("dadosTitulo"), texto: t("dadosTexto") },
        { titulo: t("finalidadesTitulo"), texto: t("finalidadesTexto") },
        {
          titulo: t("conservacaoTitulo"),
          texto: (
            <Suspense fallback="…">
              <ComDados>
                {(d) =>
                  t("conservacaoTexto", { contactos: d.conservacao.contactosAnos, facturacao: d.conservacao.facturacaoAnos })
                }
              </ComDados>
            </Suspense>
          ),
        },
        { titulo: t("partilhaTitulo"), texto: t("partilhaTexto") },
        { titulo: t("cookiesTitulo"), texto: t("cookiesTexto") },
        { titulo: t("direitosTitulo"), texto: t("direitosTexto") },
      ]}
    />
  );
}
