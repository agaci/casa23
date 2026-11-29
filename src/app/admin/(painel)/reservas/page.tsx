import Link from "next/link";
import { Suspense } from "react";
import { cn } from "cn";
import { BOTAO_PRINCIPAL, CARTAO, ESTADO, euros, intervalo, ORIGEM, PAGAMENTO } from "@/components/painel/formato";
import { db } from "@/db";
import { diaEmLisboa } from "@/lib/datas";
import { FILTROS, listaReservas, type Filtro } from "@/painel/dados";
import { exigirProprietario } from "@/servidor/sessao";

export const metadata = { title: "Reservas · Casa 23" };

const NOMES: Record<Filtro, string> = {
  todas: "Todas",
  pendentes: "Pendentes",
  por_pagar: "Por pagar",
  confirmadas: "Próximas",
  airbnb: "Airbnb",
  terminadas: "Terminadas",
};

export default function Reservas({ searchParams }: PageProps<"/admin/reservas">) {
  return (
    <Suspense fallback={<p aria-busy="true">…</p>}>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/admin/reservas">["searchParams"] }) {
  await exigirProprietario();
  const f = (await searchParams).filtro;
  const filtro: Filtro = FILTROS.includes(f as Filtro) ? (f as Filtro) : "todas";
  const lista = await listaReservas(db(), filtro, diaEmLisboa());

  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[30px] leading-tight md:text-[38px]">Reservas</h1>
        <Link href="/admin/reservas/nova" className={BOTAO_PRINCIPAL}>
          Nova reserva
        </Link>
      </header>
      <nav aria-label="Filtros" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-2">
          {FILTROS.map((x) => (
            <li key={x}>
              <Link
                href={x === "todas" ? "/admin/reservas" : `/admin/reservas?filtro=${x}`}
                aria-current={x === filtro ? "page" : undefined}
                className={cn(
                  "inline-flex min-h-toque items-center rounded-full px-4 font-bold whitespace-nowrap no-underline",
                  x === filtro ? "bg-eucalipto text-white hover:text-white" : "bg-white text-carvao hover:bg-areia-clara hover:text-carvao",
                )}
              >
                {NOMES[x]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      {filtro === "airbnb" && (
        <p className="text-texto-secundario">As reservas do Airbnb aparecem aqui quando a sincronização chegar (fase 5).</p>
      )}
      <ul className="flex flex-col gap-2.5">
        {lista.length === 0 && <li className={`${CARTAO} text-texto-secundario`}>Sem reservas.</li>}
        {lista.map((r) => (
          <li key={r.id}>
            <Link href={`/admin/reservas/${r.id}`} className={`${CARTAO} flex flex-col gap-1 text-carvao no-underline hover:bg-areia-clara hover:text-carvao`} data-reserva={r.codigo}>
              <span className="flex flex-wrap items-center justify-between gap-2">
                <strong>{intervalo(r.entrada, r.saida)}</strong>
                <span
                  className={cn(
                    "rounded-sm px-2.5 py-0.5 text-sm font-bold",
                    r.estado === "pendente" && "border border-dashed border-carvao bg-areia",
                    r.estado === "confirmada" && r.estadoPagamento === "pago" && "bg-eucalipto text-white",
                    r.estado === "confirmada" && r.estadoPagamento !== "pago" && "bg-areia-clara",
                    !["pendente", "confirmada"].includes(r.estado) && "bg-ocupado text-ocupado-texto",
                  )}
                >
                  {r.estado === "confirmada" ? PAGAMENTO[r.estadoPagamento] : ESTADO[r.estado]}
                </span>
              </span>
              <span className="text-texto-secundario">
                {r.codigo} · {r.nome ?? "—"} · {r.hospedes} pessoas · {euros(r.totalCent)} · {ORIGEM[r.origem]}
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
