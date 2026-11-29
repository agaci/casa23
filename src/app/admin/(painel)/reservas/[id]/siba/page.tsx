import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { lerCheckin } from "@/checkin/bd";
import type { HospedeGuardado } from "@/checkin/dados";
import { BotaoAccao } from "@/components/painel/botao-accao";
import { Copiar } from "@/components/painel/copiar";
import { BOTAO_PRINCIPAL, CARTAO, diaCurto, instante } from "@/components/painel/formato";
import { PAISES_SIBA } from "@/content/siba-paises";
import { db } from "@/db";
import type { Dia } from "@/lib/datas";
import { somarDiasUteis } from "@/lib/feriados";
import { lerDefinicoes } from "@/motor/bd";
import { fichaReserva } from "@/painel/dados";
import { exigirProprietario } from "@/servidor/sessao";
import { marcarSibaComunicado } from "../../../accoes";

export const metadata = { title: "SIBA · Casa 23", referrer: "no-referrer" };

const NOME_PAIS = new Map(PAISES_SIBA.map(([c, , nome]) => [c, nome]));
const pais = (c: string) => `${NOME_PAIS.get(c) ?? c} (${c})`;
const TIPO = { P: "Passaporte", B: "Bilhete de identidade", O: "Outro" } as const;
/** Como o portal do SIBA mostra as datas: dd-mm-aaaa. */
const dataPortal = (d: Dia) => d.split("-").reverse().join("-");

export default function DadosSiba({ params }: PageProps<"/admin/reservas/[id]/siba">) {
  return (
    <Suspense fallback={<p aria-busy="true">…</p>}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: PageProps<"/admin/reservas/[id]/siba">["params"] }) {
  await exigirProprietario();
  const { id } = await params;
  const f = await fichaReserva(db(), id);
  if (!f) notFound();
  const r = f.reserva;
  const bd = db();
  // Ler decifra e regista a consulta no histórico.
  const [c, defs] = await Promise.all([lerCheckin(bd, r.id), lerDefinicoes(bd)]);
  const estrangeiros = (c?.hospedes ?? []).filter((h): h is Extract<HospedeGuardado, { portugues: false }> => !h.portugues);
  const prazo = (d: Dia) => diaCurto(somarDiasUteis(d, 3, defs.feriadoMunicipal));
  const ficheiro = defs.sibaModo !== "portal";
  const portal = defs.sibaModo !== "ficheiro";

  return (
    <div className="flex flex-col gap-4">
      <Link href={`/admin/reservas/${r.id}`} className="inline-flex min-h-toque items-center self-start font-semibold">
        ← {r.codigo}
      </Link>
      <h1 className="text-[30px] leading-tight md:text-[38px]">Boletins do SIBA · {r.codigo}</h1>
      <p className="text-texto-secundario">
        Dados pessoais: esta consulta fica registada no histórico da reserva. Os dados apagam-se {defs.sibaApagarDias} dias depois de
        marcar a saída como comunicada.
      </p>

      {!c?.hospedes ? (
        <p className={CARTAO}>{c?.apagadoEm ? `Dados apagados ${instante(c.apagadoEm)}.` : "Sem dados de check-in."}</p>
      ) : estrangeiros.length === 0 ? (
        <p className={CARTAO}>Só hóspedes portugueses: não há boletins a comunicar.</p>
      ) : (
        <>
          <section className={`${CARTAO} flex flex-col gap-3`} aria-labelledby="titulo-comunicar">
            <h2 id="titulo-comunicar" className="font-heading text-xl">
              Comunicar
            </h2>
            <p>
              Entrada: {c.entradaComunicadaEm ? `comunicada ${instante(c.entradaComunicadaEm)}` : `por comunicar, a partir de ${diaCurto(r.entrada)} e até ${prazo(r.entrada)}`}.
              <br />
              Saída: {c.saidaComunicadaEm ? `comunicada ${instante(c.saidaComunicadaEm)}` : `por comunicar, no dia ${diaCurto(r.saida)} (prazo ${prazo(r.saida)})`}.
            </p>
            {portal && (
              <p className="text-sm text-texto-secundario">
                No portal: siba.ssi.gov.pt › Área Reservada › Entrega de Boletins › Registo de Boletins pelo Portal. Os campos abaixo estão pela
                ordem do formulário.
              </p>
            )}
            {ficheiro &&
              (defs.sibaUnidade ? (
                <form method="post" action={`/admin/reservas/${r.id}/siba/ficheiro`}>
                  <button type="submit" className={BOTAO_PRINCIPAL}>
                    Descarregar ficheiro .DAT
                  </button>
                  <p className="mt-1 text-sm text-texto-secundario">
                    Para «Carregamento de Ficheiros» no portal. Leva a data de saída se já tiver sido o dia.
                  </p>
                </form>
              ) : (
                <p className="text-sm">
                  Para gerar o ficheiro .DAT, preencha os dados da unidade em <Link href="/admin/definicoes">Definições › SIBA</Link>.
                </p>
              ))}
            <div className="flex flex-wrap gap-3">
              {!c.entradaComunicadaEm && <BotaoAccao accao={marcarSibaComunicado.bind(null, r.id, "entrada")} texto="Marcar entrada comunicada" variante="principal" />}
              {c.entradaComunicadaEm && !c.saidaComunicadaEm && (
                <BotaoAccao accao={marcarSibaComunicado.bind(null, r.id, "saida")} texto="Marcar saída comunicada" variante="principal" />
              )}
            </div>
          </section>

          {portal &&
            estrangeiros.map((h, i) => (
              <section key={i} className={`${CARTAO} flex flex-col gap-3`} aria-labelledby={`titulo-boletim-${i}`} data-boletim={i}>
                <h2 id={`titulo-boletim-${i}`} className="font-heading text-xl">
                  {h.apelido}
                  {h.nome ? `, ${h.nome}` : ""}
                </h2>
                <div className="grid gap-3 md:grid-cols-2">
                  <Copiar rotulo="Nome completo" valor={[h.nome, h.apelido].filter(Boolean).join(" ")} />
                  <Copiar rotulo="Data de nascimento" valor={dataPortal(h.dataNascimento)} />
                  <Copiar rotulo="Local de nascimento" valor={h.localNascimento || "—"} />
                  <Copiar rotulo="Nacionalidade" valor={pais(h.nacionalidade)} />
                  <Copiar rotulo="Local de residência" valor={h.localResidencia || "—"} />
                  <Copiar rotulo="País de residência" valor={pais(h.paisResidencia)} />
                  <Copiar rotulo="Número do documento" valor={h.numeroDocumento} />
                  <Copiar rotulo="Tipo de documento" valor={TIPO[h.tipoDocumento]} />
                  <Copiar rotulo="País emissor do documento" valor={pais(h.paisEmissor)} />
                  <Copiar rotulo="Data de check-in" valor={dataPortal(r.entrada)} />
                  <Copiar rotulo="Data de check-out" valor={dataPortal(r.saida)} />
                </div>
              </section>
            ))}
        </>
      )}
    </div>
  );
}
