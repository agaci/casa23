import { getTranslations } from "next-intl/server";
import { Link } from "@/i18n/navigation";
import { PILULA_RESERVAR } from "./pagina";

/** Conteúdo da página 404 dentro do site (com cabeçalho e rodapé). */
export async function ConteudoNaoEncontrada() {
  const t = await getTranslations("NaoEncontrada");
  return (
    <div className="mx-auto flex min-h-[50svh] max-w-[640px] flex-col justify-center gap-5 px-5 py-20">
      <h1 className="text-[38px] leading-[1.1] md:text-[52px]">{t("titulo")}</h1>
      <p className="text-lg text-texto-secundario">{t("texto")}</p>
      <Link href="/" className={PILULA_RESERVAR}>
        {t("voltar")}
      </Link>
    </div>
  );
}
