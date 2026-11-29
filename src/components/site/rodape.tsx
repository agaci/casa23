import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { LIVRO_RECLAMACOES_URL } from "@/content/casa";
import { Litigios, Rnal } from "./dinamico";
import { Link } from "@/i18n/navigation";

// Rodapé legal em todas as páginas: RNAL, Livro de Reclamações, resolução alternativa de litígios
// (art. 18.º da Lei 144/2015), termos, privacidade e contactos.
export async function Rodape() {
  const t = await getTranslations("Rodape");

  return (
    <footer className="flex flex-col gap-8 bg-carvao px-5 pt-14 pb-32 text-areia-clara md:px-[5%] md:pb-10">
      <div className="flex flex-wrap items-start justify-between gap-8">
        <div className="flex flex-col gap-1.5">
          <p className="font-heading text-[28px] text-cal">Casa 23</p>
          <p>
            {t("alojamentoLocal")}{" "}
            <Suspense fallback="…">
              <Rnal />
            </Suspense>
          </p>
        </div>
        <a
          href={LIVRO_RECLAMACOES_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-toque items-center rounded-md bg-cal px-7 py-3 font-bold text-carvao no-underline hover:bg-white hover:text-carvao"
        >
          {t("livroReclamacoes")}
          <span className="sr-only"> {t("novoSeparador")}</span>
        </a>
        <nav aria-label={t("ligacoes")}>
          <ul className="flex flex-wrap gap-x-6">
            <li>
              <Link href="/termos" className="inline-flex min-h-toque items-center text-areia-clara hover:text-cal">
                {t("termos")}
              </Link>
            </li>
            <li>
              <Link href="/privacidade" className="inline-flex min-h-toque items-center text-areia-clara hover:text-cal">
                {t("privacidade")}
              </Link>
            </li>
            <li>
              <Link
                href={{ pathname: "/", hash: "contactos" }}
                className="inline-flex min-h-toque items-center text-areia-clara hover:text-cal"
              >
                {t("contactos")}
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <p className="border-t border-texto-secundario pt-5 text-sm">
        {t("litigios")}{" "}
        <Suspense fallback="…">
          <Litigios novoSeparador={t("novoSeparador")} />
        </Suspense>
      </p>
    </footer>
  );
}
