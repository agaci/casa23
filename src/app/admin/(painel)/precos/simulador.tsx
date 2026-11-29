"use client";

import { useState, useTransition } from "react";
import { CAMPO, CARTAO, euros } from "@/components/painel/formato";
import { simularPreco, type Simulacao } from "../accoes";

/** O total que o hóspede vê para umas datas, com os preços em vigor. */
export function Simulador() {
  const [entrada, setEntrada] = useState("");
  const [saida, setSaida] = useState("");
  const [resultado, setResultado] = useState<Simulacao | null>(null);
  const [aCalcular, iniciar] = useTransition();

  const calcular = (e: string, s: string) => {
    if (!e || !s) return;
    iniciar(async () => setResultado(await simularPreco(e, s)));
  };

  return (
    <section className={`${CARTAO} flex flex-col gap-3`} aria-labelledby="titulo-simulador">
      <h2 id="titulo-simulador" className="font-heading text-xl">
        Simulador
      </h2>
      <div className="grid grid-cols-2 gap-3">
        <label className="flex flex-col gap-1.5 font-semibold">
          Entrada
          <input type="date" value={entrada} onChange={(ev) => { setEntrada(ev.target.value); calcular(ev.target.value, saida); }} className={CAMPO} />
        </label>
        <label className="flex flex-col gap-1.5 font-semibold">
          Saída
          <input type="date" value={saida} onChange={(ev) => { setSaida(ev.target.value); calcular(entrada, ev.target.value); }} className={CAMPO} />
        </label>
      </div>
      <div aria-live="polite" data-simulacao>
        {aCalcular && <p className="text-texto-secundario">A calcular…</p>}
        {!aCalcular && resultado && !resultado.ok && <p className="text-texto-secundario">{resultado.mensagem}</p>}
        {!aCalcular && resultado?.ok && (
          <dl className="flex flex-col gap-1">
            {resultado.linhas.map((l, i) => (
              <div key={i} className="flex justify-between gap-3">
                <dt>{l.texto}</dt>
                <dd>{euros(l.totalCent)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-3 border-t border-areia pt-1 text-lg font-bold">
              <dt>O hóspede vê</dt>
              <dd>{euros(resultado.totalCent)}</dd>
            </div>
          </dl>
        )}
      </div>
    </section>
  );
}
