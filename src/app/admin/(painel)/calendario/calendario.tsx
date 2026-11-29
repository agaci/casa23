"use client";

import { ChevronLeftIcon, ChevronRightIcon } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { cn } from "cn";
import { BotaoAccao } from "@/components/painel/botao-accao";
import { BOTAO_PRINCIPAL, CAMPO, CARTAO, euros, intervalo } from "@/components/painel/formato";
import { grelhaDoMes, mesSeguinte, noites, somarDias, type Dia, type Mes } from "@/lib/datas";
import type { DiaCalendario } from "@/painel/dados";
import { bloquearDatas, desbloquear, precoEspecial } from "../accoes";

const NOMES_MES = ["Janeiro", "Fevereiro", "Março", "Abril", "Maio", "Junho", "Julho", "Agosto", "Setembro", "Outubro", "Novembro", "Dezembro"];
const ETIQUETA: Record<DiaCalendario["tipo"], string> = { directa: "Dir", airbnb: "Air", pendente: "Pend", bloqueio: "Bloq" };
const ESTILO: Record<DiaCalendario["tipo"], string> = {
  directa: "bg-eucalipto text-white",
  airbnb: "bg-albufeira text-carvao",
  pendente: "bg-areia text-carvao border border-dashed border-carvao",
  bloqueio: "bg-texto-secundario text-white",
};
const NOME_TIPO: Record<DiaCalendario["tipo"], string> = { directa: "directa", airbnb: "Airbnb", pendente: "pendente", bloqueio: "bloqueio" };
const pad = (n: number) => String(n).padStart(2, "0");

type Props = {
  mes: Mes;
  hoje: Dia;
  dias: Record<Dia, DiaCalendario>;
  limpezas: Dia[];
  especiais: Record<Dia, number>;
};

/** Vista do mês. Tocar num dia livre e depois noutro escolhe um intervalo (entrada → saída). */
export function CalendarioPainel({ mes, hoje, dias, limpezas, especiais }: Props) {
  const [inicio, setInicio] = useState<Dia | null>(null);
  const [fim, setFim] = useState<Dia | null>(null);
  const [motivo, setMotivo] = useState("");
  const [valor, setValor] = useState("");
  const anterior = mesSeguinte(mes, -1);
  const seguinte = mesSeguinte(mes, 1);
  const chave = (m: Mes) => `${m.ano}-${pad(m.mes)}`;
  const limpeza = new Set(limpezas);
  const ocupacaoSeleccionada = inicio && !fim ? dias[inicio] : undefined;

  const tocar = (dia: Dia) => {
    // Depois de ver um dia ocupado, o toque seguinte começa uma selecção nova.
    if (!inicio || fim || dia <= inicio || dias[inicio]) {
      setInicio(dia);
      setFim(null);
    } else setFim(dia);
  };

  const noitesSel = inicio && fim ? noites(inicio, fim).length : 0;

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[30px] leading-tight md:text-[38px]">Calendário</h1>
      <div className={`${CARTAO} flex flex-col gap-3`}>
        <div className="flex items-center justify-between">
          <Link href={`/admin/calendario?mes=${chave(anterior)}`} aria-label="Mês anterior" className="inline-flex size-toque items-center justify-center rounded-full text-carvao hover:bg-areia-clara">
            <ChevronLeftIcon aria-hidden="true" className="size-6" />
          </Link>
          <h2 className="font-heading text-2xl" aria-live="polite">
            {NOMES_MES[mes.mes - 1]} {mes.ano}
          </h2>
          <Link href={`/admin/calendario?mes=${chave(seguinte)}`} aria-label="Mês seguinte" className="inline-flex size-toque items-center justify-center rounded-full text-carvao hover:bg-areia-clara">
            <ChevronRightIcon aria-hidden="true" className="size-6" />
          </Link>
        </div>
        <table className="w-full table-fixed border-separate border-spacing-1 text-center">
          <thead>
            <tr>
              {["Seg", "Ter", "Qua", "Qui", "Sex", "Sáb", "Dom"].map((d) => (
                <th key={d} scope="col" className="text-[13px] font-normal text-texto-secundario">
                  {d}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grelhaDoMes(mes).map((semana, i) => (
              <tr key={i}>
                {semana.map((dia, j) => {
                  if (!dia) return <td key={j} />;
                  const o = dias[dia];
                  const seleccionado = inicio !== null && (dia === inicio || (fim !== null && dia >= inicio && dia <= fim));
                  const especial = especiais[dia];
                  return (
                    <td key={dia} className="p-0">
                      <button
                        type="button"
                        data-dia={dia}
                        data-tipo={o?.tipo ?? "livre"}
                        onClick={() => tocar(dia)}
                        aria-pressed={seleccionado}
                        aria-label={`${Number(dia.slice(8))}${o ? `, ${NOME_TIPO[o.tipo]}${o.codigo ? ` ${o.codigo}` : ""}` : ", livre"}${limpeza.has(dia) ? ", limpeza" : ""}${especial !== undefined ? `, preço especial ${euros(especial)}` : ""}`}
                        className={cn(
                          "flex h-[54px] w-full flex-col items-center justify-center rounded-sm leading-tight md:h-[72px]",
                          o ? ESTILO[o.tipo] : "bg-cal text-carvao hover:bg-areia-clara",
                          dia < hoje && !o && "text-ocupado-texto",
                          limpeza.has(dia) && "outline-2 outline-offset-[-2px] outline-poente",
                          seleccionado && "ring-3 ring-carvao",
                        )}
                      >
                        <span className="font-bold">{Number(dia.slice(8))}</span>
                        <span className="text-[11px]">{o ? ETIQUETA[o.tipo] : limpeza.has(dia) ? "Limp" : especial !== undefined ? euros(especial) : ""}</span>
                      </button>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
        <ul className="flex flex-wrap gap-2 text-[13px] font-semibold">
          <li className="rounded-sm bg-eucalipto px-2.5 py-1 text-white">Dir · directa</li>
          <li className="rounded-sm bg-albufeira px-2.5 py-1">Air · Airbnb</li>
          <li className="rounded-sm border border-dashed border-carvao bg-areia px-2.5 py-0.5">Pend · pendente</li>
          <li className="rounded-sm bg-texto-secundario px-2.5 py-1 text-white">Bloq · bloqueio</li>
          <li className="rounded-sm border-2 border-poente px-2.5 py-0.5">Limp · limpeza no dia de saída</li>
        </ul>
      </div>

      {ocupacaoSeleccionada && (
        <section className={`${CARTAO} flex flex-col gap-3`} aria-live="polite">
          <strong>
            {Number(inicio!.slice(8))} {NOMES_MES[mes.mes - 1]?.toLowerCase()} · {NOME_TIPO[ocupacaoSeleccionada.tipo]}
            {ocupacaoSeleccionada.codigo ? ` · ${ocupacaoSeleccionada.codigo}` : ""}
          </strong>
          {ocupacaoSeleccionada.reservaId && (
            <Link href={`/admin/reservas/${ocupacaoSeleccionada.reservaId}`} className={BOTAO_PRINCIPAL}>
              Ver reserva
            </Link>
          )}
          {ocupacaoSeleccionada.bloqueioId && (
            <BotaoAccao
              accao={desbloquear.bind(null, ocupacaoSeleccionada.bloqueioId)}
              aoTerminar={() => setInicio(null)}
              texto="Desbloquear"
              confirmar={{ titulo: "Retirar este bloqueio?", texto: "As datas ficam livres no site.", botao: "Desbloquear" }}
            />
          )}
        </section>
      )}

      {inicio && fim && (
        <section className={`${CARTAO} flex flex-col gap-3`} aria-live="polite" data-seleccao>
          <strong>
            {intervalo(inicio, fim)} seleccionado · {noitesSel} {noitesSel === 1 ? "noite" : "noites"}
          </strong>
          <Link href={`/admin/reservas/nova?entrada=${inicio}&saida=${fim}`} className={BOTAO_PRINCIPAL}>
            Nova reserva
          </Link>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-1 flex-col gap-1.5 font-semibold">
              Motivo do bloqueio (opcional)
              <input value={motivo} onChange={(e) => setMotivo(e.target.value)} className={CAMPO} />
            </label>
            <BotaoAccao accao={bloquearDatas.bind(null, inicio, fim, motivo)} texto="Bloquear" />
          </div>
          <div className="flex flex-wrap items-end gap-3">
            <label className="flex flex-1 flex-col gap-1.5 font-semibold">
              Preço especial por noite (€)
              <input value={valor} onChange={(e) => setValor(e.target.value)} inputMode="decimal" placeholder="vazio retira o preço especial" className={CAMPO} />
            </label>
            <BotaoAccao accao={precoEspecial.bind(null, inicio, fim, valor)} texto="Preço especial" />
          </div>
          <p className="text-sm text-texto-secundario">A noite de {intervalo(fim, somarDias(fim, 1)).split(" – ")[0]} (saída) não conta.</p>
        </section>
      )}
    </div>
  );
}
