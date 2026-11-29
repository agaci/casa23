import type { Metadata } from "next";
import NextLink from "next/link";
import { getTranslations } from "next-intl/server";
import { after, connection } from "next/server";
import { Suspense } from "react";
import { cn } from "cn";
import { CheckinOnline } from "@/components/reserva/checkin";
import { Marcador } from "@/components/site/marcador";
import { PILULA_RESERVAR } from "@/components/site/pagina";
import { db } from "@/db";
import { enviarPendentes } from "@/emails/envio";
import { Link } from "@/i18n/navigation";
import { localeDe } from "@/i18n/locale";
import { LINGUA, type Locale } from "@/i18n/routing";
import { partes, type Dia } from "@/lib/datas";
import { formatarEuros, formatarHora } from "@/lib/formatar";
import { reservaPorToken, type ReservaPublica } from "@/motor/consulta";

// Página privada da reserva (ligação com token). Não indexada; não envia o endereço a outros sites.

export async function generateMetadata(): Promise<Metadata> {
  // Sem ler params (o token é desconhecido na compilação): o idioma vem da raiz.
  const t = await getTranslations("Reserva");
  return { title: t("metaTitulo"), robots: { index: false, follow: false }, referrer: "no-referrer" };
}

export default function PaginaReserva({ params }: PageProps<"/[locale]/reserva/[token]">) {
  return (
    <div className="mx-auto flex min-h-[60svh] max-w-[640px] flex-col gap-6 px-5 pt-8 pb-20">
      <Suspense fallback={<div className="min-h-[50svh]" aria-busy="true" />}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

const dataCurta = (locale: Locale, dia: Dia) => {
  const [a, m, d] = partes(dia);
  return new Intl.DateTimeFormat(LINGUA[locale], { day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(a, m - 1, d)),
  );
};
const dataLonga = (locale: Locale, dia: Dia) => {
  const [a, m, d] = partes(dia);
  return new Intl.DateTimeFormat(LINGUA[locale], { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(a, m - 1, d)),
  );
};
const instante = (locale: Locale, quando: Date) =>
  new Intl.DateTimeFormat(LINGUA[locale], {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Lisbon",
  }).format(quando);

async function Conteudo({ params }: { params: Promise<{ locale: string; token: string }> }) {
  await connection();
  const locale = await localeDe(params);
  const { token } = await params;
  const t = await getTranslations({ locale, namespace: "Reserva" });
  const r = await reservaPorToken(db(), token);
  // Prazos expirados ao abrir a página podem ter posto emails na fila.
  after(() => enviarPendentes(db()));

  if (!r) {
    return (
      <>
        <h1 className="text-[34px] leading-tight">{t("naoEncontrada")}</h1>
        <p className="text-texto-secundario">{t("naoEncontradaTexto")}</p>
        <Link href="/" className={PILULA_RESERVAR}>
          {t("voltarInicio")}
        </Link>
      </>
    );
  }

  const etiqueta =
    r.estado === "confirmada"
      ? r.pago
        ? t("confirmadaPaga")
        : t("confirmadaPorPagar")
      : t(r.estado as "pendente" | "recusada" | "expirada" | "cancelada" | "concluida");
  const total = r.totalCent === null ? "—" : formatarEuros(locale, r.totalCent);
  const resumo = (
    <div className="flex flex-col gap-1 rounded-xl bg-white p-5" data-resumo>
      <p className="font-semibold">{t("codigo", { codigo: r.codigo })}</p>
      <p>
        {dataCurta(locale, r.entrada)} – {dataCurta(locale, r.saida)} · {t("hospedes", { n: r.hospedes })}
      </p>
      <p>
        {t("total")} <strong>{total}</strong>
      </p>
      {r.condicoes && r.estado !== "recusada" && r.estado !== "expirada" && r.estado !== "cancelada" && (
        <p className="text-sm text-texto-secundario">
          {t("cancelamento", { data: instante(locale, new Date(r.condicoes.reembolsoTotalAte)) })}
        </p>
      )}
    </div>
  );
  const valorOuMarcador = (v: string | null) => v ?? <Marcador>A CONFIRMAR</Marcador>;

  return (
    <>
      <p
        data-estado-reserva={r.estado}
        className={cn(
          "self-start rounded-full px-3 py-1 text-sm font-bold",
          r.estado === "confirmada" ? "bg-eucalipto text-white" : "bg-areia-clara text-carvao",
        )}
      >
        {etiqueta}
      </p>

      {r.estado === "pendente" && (
        <>
          <h1 className="text-[34px] leading-tight">{t("pendenteTitulo")}</h1>
          <p>{t("pendenteTexto", { prazo: r.prazo ? instante(locale, r.prazo) : "—" })}</p>
          <ol className="flex flex-col gap-2">
            {[t("passoPedido"), t("passoResposta"), t("passoPagamento"), t("passoChegada")].map((p, i) => (
              <li key={p} className={cn("flex items-center gap-3", i > 0 && "text-texto-secundario")}>
                <span
                  aria-hidden="true"
                  className={cn(
                    "inline-flex size-7 items-center justify-center rounded-full text-sm font-bold",
                    i === 0 ? "bg-eucalipto text-white" : "border border-contorno",
                  )}
                >
                  {i === 0 ? "✓" : i + 1}
                </span>
                {p}
              </li>
            ))}
          </ol>
          {resumo}
          <p className="text-texto-secundario">{t("emailEnviado")}</p>
          <AvisoEmailsDesenvolvimento />
        </>
      )}

      {r.estado === "confirmada" && !r.pago && (
        <>
          <h1 className="text-[34px] leading-tight">
            {t("porPagarTitulo", { entrada: dataLonga(locale, r.entrada), saida: dataLonga(locale, r.saida) })}
          </h1>
          <section aria-labelledby="titulo-pagamento" className="flex flex-col gap-3 rounded-xl border-2 border-poente bg-white p-5">
            <h2 id="titulo-pagamento" className="font-heading text-2xl">
              {t("pagueAte", { prazo: r.prazo ? instante(locale, r.prazo) : "—" })}
            </h2>
            <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
              <dt className="text-texto-secundario">{t("valor")}</dt>
              <dd className="font-bold">{total}</dd>
              <dt className="text-texto-secundario">{t("iban")}</dt>
              <dd className="font-mono break-all">{valorOuMarcador(r.pagamento?.iban ?? null)}</dd>
              <dt className="text-texto-secundario">{t("mbway")}</dt>
              <dd>{valorOuMarcador(r.pagamento?.mbway ?? null)}</dd>
              <dt className="text-texto-secundario">{t("referencia")}</dt>
              <dd className="font-semibold">{r.codigo}</dd>
            </dl>
            <p className="text-sm text-texto-secundario">{t("semPagamento")}</p>
          </section>
          <p>{t("depoisPagamento")}</p>
          {resumo}
        </>
      )}

      {(r.estado === "confirmada" || r.estado === "concluida") && r.pago && <Chegada r={r} locale={locale} t={t} resumo={resumo} token={token} />}

      {(r.estado === "recusada" || r.estado === "expirada" || r.estado === "cancelada") && (
        <>
          <h1 className="text-[34px] leading-tight">{etiqueta}</h1>
          <p>{r.estado === "recusada" ? t("recusadaTexto") : r.estado === "expirada" ? t("expiradaTexto") : t("canceladaTexto")}</p>
          {resumo}
          <Link href="/reservar" className={PILULA_RESERVAR}>
            {t("novoPedido")}
          </Link>
        </>
      )}
    </>
  );
}

function Chegada({
  r,
  locale,
  t,
  resumo,
  token,
}: {
  token: string;
  r: ReservaPublica;
  locale: Locale;
  t: Awaited<ReturnType<typeof getTranslations<"Reserva">>>;
  resumo: React.ReactNode;
}) {
  const c = r.chegada!;
  return (
    <>
      <h1 className="text-[34px] leading-tight">{t("pagaTitulo", { data: dataLonga(locale, r.entrada) })}</h1>
      {resumo}
      <section aria-labelledby="titulo-chegada" className="flex flex-col gap-2 rounded-xl bg-white p-5" data-chegada>
        <h2 id="titulo-chegada" className="font-heading text-2xl">
          {t("chegada")}
        </h2>
        <p className="font-semibold whitespace-pre-line">{c.morada ?? <Marcador>MORADA</Marcador>}</p>
        {c.indicacoes && <p className="whitespace-pre-line text-texto-secundario">{c.indicacoes}</p>}
        {r.condicoes && (
          <p>
            {t("horas", {
              entrada: formatarHora(locale, r.condicoes.horaEntrada),
              saida: formatarHora(locale, r.condicoes.horaSaida),
            })}
          </p>
        )}
        {c.mapaUrl && (
          <a href={c.mapaUrl} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-toque items-center font-bold">
            {t("abrirMapa")}
          </a>
        )}
      </section>
      {r.checkin && r.estado === "confirmada" && <CheckinOnline token={token} hospedes={r.hospedes} estado={r.checkin} />}
      {r.whatsapp && (
        <a
          href={`https://wa.me/${r.whatsapp}`}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-13 items-center justify-center self-start rounded-full bg-eucalipto px-8 font-bold text-white no-underline hover:bg-carvao hover:text-white"
        >
          {t("whatsapp")}
        </a>
      )}
    </>
  );
}

/** Só fora de produção: os emails não saem (EMAIL_TRANSPORTE=ficheiro); estão em /admin/emails. */
function AvisoEmailsDesenvolvimento() {
  if (process.env.NODE_ENV === "production" || process.env.EMAIL_TRANSPORTE === "resend") return null;
  return (
    <p className="rounded-md border border-dashed border-contorno px-3 py-2 text-sm" data-aviso-desenvolvimento>
      Desenvolvimento: nenhum email sai. Veja-os em <NextLink href="/admin/emails">/admin/emails</NextLink>.
    </p>
  );
}
