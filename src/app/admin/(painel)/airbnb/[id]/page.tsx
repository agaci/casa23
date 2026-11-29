import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Suspense } from "react";
import { BotaoAccao } from "@/components/painel/botao-accao";
import { CARTAO, intervalo } from "@/components/painel/formato";
import { db } from "@/db";
import { noites } from "@/lib/datas";
import { eventoAirbnb } from "@/painel/dados";
import { exigirProprietario } from "@/servidor/sessao";
import { marcarAirbnbComoBloqueio } from "../../accoes";
import { FormularioCompletar } from "./formulario";

export const metadata = { title: "Reserva Airbnb · Casa 23" };

export default function CompletarAirbnb({ params }: PageProps<"/admin/airbnb/[id]">) {
  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin" className="inline-flex min-h-toque items-center self-start font-semibold">
        ← Hoje
      </Link>
      <h1 className="text-[30px] leading-tight md:text-[38px]">Reserva Airbnb</h1>
      <Suspense fallback={<p aria-busy="true">…</p>}>
        <Conteudo params={params} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ params }: { params: PageProps<"/admin/airbnb/[id]">["params"] }) {
  await exigirProprietario();
  const { id } = await params;
  const e = await eventoAirbnb(db(), Number(id));
  if (!e || e.estado === "removido") notFound();
  if (e.reservaId) redirect(`/admin/reservas/${e.reservaId}`);
  const n = noites(e.periodo.inicio, e.periodo.fim).length;

  return (
    <div className="grid gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(0,1fr)] lg:items-start">
      <section className={CARTAO} aria-labelledby="titulo-completar">
        <h2 id="titulo-completar" className="mb-1 font-heading text-xl">
          {intervalo(e.periodo.inicio, e.periodo.fim)}
        </h2>
        <p className="mb-4 text-texto-secundario">
          {n} {n === 1 ? "noite" : "noites"} · {e.tipo === "reserva" ? "reservada no Airbnb" : "bloqueada no Airbnb"}
          {e.estado === "conflito" ? " · em conflito" : ""}
        </p>
        <FormularioCompletar eventoId={e.id} />
      </section>
      <aside className={`${CARTAO} flex flex-col gap-2`}>
        <p className="text-texto-secundario">
          As datas vêm do Airbnb e acompanham o que lá estiver. Se a reserva for cancelada no Airbnb, fica cancelada aqui na leitura
          seguinte.
        </p>
        {!e.marcadoBloqueio && (
          <BotaoAccao accao={marcarAirbnbComoBloqueio.bind(null, e.id)} texto="Não é reserva (só datas ocupadas)" />
        )}
      </aside>
    </div>
  );
}
