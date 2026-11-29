import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { ConteudoNaoEncontrada } from "@/components/site/nao-encontrada";

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations("NaoEncontrada");
  return { title: t("metaTitulo") };
}

// Usado quando uma página chama notFound() (ex.: fase 3, reserva com token inválido).
// Endereços inexistentes não passam por aqui: recebem o src/app/global-not-found.tsx.
// Nota: com o layout raiz em [locale], o Next entrega este 404 desenhado no navegador (sem HTML do servidor).
export default async function NaoEncontrada() {
  return <ConteudoNaoEncontrada />;
}
