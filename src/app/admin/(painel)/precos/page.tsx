import { asc, gte, sql } from "drizzle-orm";
import { Suspense } from "react";
import { BotaoAccao } from "@/components/painel/botao-accao";
import { CAMPO, CARTAO, diaCurto, euros, eurosCampo } from "@/components/painel/formato";
import { Campo, FormularioAccao } from "@/components/painel/formulario-accao";
import { db } from "@/db";
import { epocas, precosDia } from "@/db/schema";
import { diaEmLisboa, somarDias } from "@/lib/datas";
import { lerDefinicoes } from "@/motor/bd";
import { exigirProprietario } from "@/servidor/sessao";
import { apagarEpoca, guardarEpoca, guardarPrecos, precoEspecial } from "../accoes";
import { Simulador } from "./simulador";

export const metadata = { title: "Preços · Casa 23" };

export default function Precos() {
  return (
    <Suspense fallback={<p aria-busy="true">…</p>}>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  await exigirProprietario();
  const bd = db();
  const hoje = diaEmLisboa();
  const [defs, listaEpocas, especiais] = await Promise.all([
    lerDefinicoes(bd),
    bd.select().from(epocas).orderBy(asc(sql`lower(${epocas.periodo})`)),
    bd.select().from(precosDia).where(gte(precosDia.dia, hoje)).orderBy(asc(precosDia.dia)),
  ]);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[30px] leading-tight md:text-[38px]">Preços</h1>
      {defs.exemplo && <p className="rounded-md bg-areia-clara px-4 py-3 font-semibold">Valores de exemplo (pnpm db:exemplo). Ao guardar, passam a ser os seus.</p>}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <section className={CARTAO} aria-labelledby="titulo-base">
          <h2 id="titulo-base" className="mb-3 font-heading text-xl">
            Preço base
          </h2>
          <FormularioAccao accao={guardarPrecos} botao="Guardar preços">
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Noite base (€)">
                <input name="base" inputMode="decimal" defaultValue={eurosCampo(defs.precoBaseCent)} className={CAMPO} />
              </Campo>
              <Campo rotulo="Sex e sáb (€)" ajuda="Vazio: usa o preço base.">
                <input name="fimDeSemana" inputMode="decimal" defaultValue={eurosCampo(defs.precoFimDeSemanaCent)} className={CAMPO} />
              </Campo>
              <Campo rotulo="Limpeza (€)">
                <input name="limpeza" inputMode="decimal" defaultValue={eurosCampo(defs.limpezaCent)} className={CAMPO} />
              </Campo>
              <Campo rotulo="Mínimo (noites)">
                <input name="estadiaMinima" type="number" min={1} max={30} defaultValue={defs.estadiaMinima} className={CAMPO} />
              </Campo>
            </div>
          </FormularioAccao>
          <p className="text-sm text-texto-secundario">Sem preço base, o site não aceita reservas. Alterar preços não muda reservas já feitas.</p>
        </section>

        <Simulador />

        <section className={`${CARTAO} flex flex-col gap-3`} aria-labelledby="titulo-epocas">
          <h2 id="titulo-epocas" className="font-heading text-xl">
            Épocas
          </h2>
          <ul className="flex flex-col gap-2">
            {listaEpocas.length === 0 && <li className="text-texto-secundario">Sem épocas.</li>}
            {listaEpocas.map((e) => {
              const ultima = somarDias(e.periodo.fim, -1);
              return (
                <li key={e.id} className="rounded-md border border-areia p-3" data-epoca={e.nome}>
                  <details>
                    <summary className="flex min-h-toque cursor-pointer flex-wrap items-center justify-between gap-2">
                      <span>
                        <strong>{e.nome}</strong> · {diaCurto(e.periodo.inicio)} – {diaCurto(ultima)}
                        {e.estadiaMinima ? ` · mín. ${e.estadiaMinima}` : ""}
                      </span>
                      <strong>{euros(e.precoNoiteCent)}</strong>
                    </summary>
                    <FormularioEpoca accao={guardarEpoca} id={e.id} nome={e.nome} primeira={e.periodo.inicio} ultima={ultima} preco={eurosCampo(e.precoNoiteCent)} minimo={e.estadiaMinima} />
                    <BotaoAccao
                      accao={apagarEpoca.bind(null, e.id)}
                      texto="Apagar época"
                      variante="perigo"
                      confirmar={{ titulo: `Apagar ${e.nome}?`, texto: "As noites desta época passam a usar o preço base.", botao: "Apagar" }}
                    />
                  </details>
                </li>
              );
            })}
          </ul>
          <details className="rounded-md border border-dashed border-contorno p-3">
            <summary className="flex min-h-toque cursor-pointer items-center font-bold">Adicionar época</summary>
            <FormularioEpoca accao={guardarEpoca} />
          </details>
          <p className="text-sm text-texto-secundario">As duas datas são noites incluídas. A estadia mínima da época aplica-se pela data de entrada.</p>
        </section>

        <section className={`${CARTAO} flex flex-col gap-3`} aria-labelledby="titulo-especiais">
          <h2 id="titulo-especiais" className="font-heading text-xl">
            Dias especiais
          </h2>
          <ul className="flex flex-col gap-1">
            {especiais.length === 0 && <li className="text-texto-secundario">Sem dias especiais. Escolha-os no Calendário.</li>}
            {especiais.map((p) => (
              <li key={p.dia} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {diaCurto(p.dia)} · <strong>{euros(p.precoCent)}</strong>
                </span>
                <BotaoAccao accao={precoEspecial.bind(null, p.dia, somarDias(p.dia, 1), "")} texto="Retirar" />
              </li>
            ))}
          </ul>
        </section>

        <section className={`${CARTAO} flex items-center justify-between gap-3`} aria-labelledby="titulo-taxa">
          <div>
            <h2 id="titulo-taxa" className="font-sans text-base font-bold">
              Taxa turística
            </h2>
            <p className="text-sm text-texto-secundario">A confirmar com a Câmara de Mértola.</p>
          </div>
          <span className="rounded-full bg-ocupado px-3 py-1 font-semibold text-ocupado-texto">Desligada</span>
        </section>
      </div>
    </div>
  );
}

function FormularioEpoca({
  accao,
  id,
  nome = "",
  primeira = "",
  ultima = "",
  preco = "",
  minimo = null,
}: {
  accao: typeof guardarEpoca;
  id?: number;
  nome?: string;
  primeira?: string;
  ultima?: string;
  preco?: string;
  minimo?: number | null;
}) {
  return (
    <FormularioAccao accao={accao} botao="Guardar época" className="pt-3">
      {id && <input type="hidden" name="id" value={id} />}
      <div className="grid grid-cols-2 gap-3">
        <div className="col-span-2">
          <Campo rotulo="Nome">
            <input name="nome" required defaultValue={nome} className={CAMPO} />
          </Campo>
        </div>
        <Campo rotulo="Primeira noite">
          <input name="primeira" type="date" required defaultValue={primeira} className={CAMPO} />
        </Campo>
        <Campo rotulo="Última noite">
          <input name="ultima" type="date" required defaultValue={ultima} className={CAMPO} />
        </Campo>
        <Campo rotulo="Preço por noite (€)">
          <input name="preco" inputMode="decimal" required defaultValue={preco} className={CAMPO} />
        </Campo>
        <Campo rotulo="Mínimo (noites)" ajuda="Vazio: o geral.">
          <input name="minimo" type="number" min={1} max={30} defaultValue={minimo ?? ""} className={CAMPO} />
        </Campo>
      </div>
    </FormularioAccao>
  );
}
