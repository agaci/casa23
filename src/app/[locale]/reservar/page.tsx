import type { Metadata } from "next";
import { getTranslations } from "next-intl/server";
import { Suspense } from "react";
import { PercursoReserva } from "@/components/reserva/percurso";
import { casa } from "@/content/casa";
import { Link } from "@/i18n/navigation";
import { localeDe } from "@/i18n/locale";
import type { Locale } from "@/i18n/routing";
import { dadosPublicos } from "@/servidor/publico";

export async function generateMetadata({ params }: PageProps<"/[locale]/reservar">): Promise<Metadata> {
  const locale = await localeDe(params);
  const t = await getTranslations({ locale, namespace: "Reservar" });
  return { title: t("metaTitulo"), description: t("metaDescricao"), robots: { index: false, follow: true } };
}

export default async function PaginaReservar({ params }: PageProps<"/[locale]/reservar">) {
  const locale = await localeDe(params);
  return (
    <Suspense fallback={<div className="min-h-[70svh]" aria-busy="true" />}>
      <Percurso locale={locale} />
    </Suspense>
  );
}

async function Percurso({ locale }: { locale: Locale }) {
  const [dados, t, tc] = await Promise.all([
    dadosPublicos(),
    getTranslations({ locale, namespace: "Reservar" }),
    getTranslations({ locale, namespace: "Disponibilidade" }),
  ]);
  if (!dados || !dados.aceitaReservas) {
    return (
      <div className="mx-auto flex min-h-[50svh] max-w-[640px] flex-col justify-center gap-5 px-5 py-20">
        <p className="text-lg">{dados ? t("semPrecos") : tc("indisponivel")}</p>
        <Link href={{ pathname: "/", hash: "contactos" }} className="font-bold">
          {t("voltar")}
        </Link>
      </div>
    );
  }
  return (
    <PercursoReserva
      dados={{
        locale,
        primeiraEntrada: dados.primeiraEntrada,
        ultimaEntrada: dados.ultimaEntrada,
        ocupadas: [...dados.ocupadas],
        estadiaMinima: dados.condicoes.estadiaMinima,
        minimosEpocas: dados.reserva.minimosEpocas,
        modalidade: dados.reserva.modalidade,
        prazoRespostaHoras: dados.reserva.prazoRespostaHoras,
        prazoPagamentoHoras: dados.reserva.prazoPagamentoHoras,
        reembolsoTotalDias: dados.condicoes.reembolsoTotalDias,
        lotacao: casa.lotacao,
      }}
    />
  );
}
