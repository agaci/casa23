import Link from "next/link";
import { Suspense } from "react";
import { BotaoAccao } from "@/components/painel/botao-accao";
import {
  BOTAO_PRINCIPAL,
  CARTAO,
  diaCurto,
  euros,
  instante,
  intervalo,
  ORIGEM,
  tempoRestante,
} from "@/components/painel/formato";
import { db } from "@/db";
import { emailsSemConfiguracao } from "@/emails/envio";
import { diaEmLisboa } from "@/lib/datas";
import { nomeDoMes } from "@/lib/formatar";
import { libertarExpiradasSeHouver } from "@/motor/bd";
import { pendentesSiba } from "@/checkin/bd";
import { resumoAirbnb, resumoHoje } from "@/painel/dados";
import { exigirProprietario } from "@/servidor/sessao";
import { airbnbActualizado, cancelarReserva, marcarAirbnbComoBloqueio, prolongarPrazoAccao, sincronizarAgora } from "./accoes";

export const metadata = { title: "Hoje · Casa 23" };

export default function Hoje() {
  return (
    <Suspense fallback={<p aria-busy="true">…</p>}>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  await exigirProprietario();
  const agora = new Date();
  const hoje = diaEmLisboa(agora);
  // Prazos que já passaram: libertar antes de mostrar (sem esperar pela tarefa agendada).
  await libertarExpiradasSeHouver(db(), agora);
  const [r, air, siba] = await Promise.all([resumoHoje(db(), hoje, agora), resumoAirbnb(db(), agora, 5), pendentesSiba(db(), agora)]);
  const semEmails = emailsSemConfiguracao();
  const porResolver =
    (semEmails ? 1 : 0) +
    air.conflitos.length +
    (air.atrasado ? 1 : 0) +
    r.pedidos.length +
    r.atrasados.length +
    siba.length +
    air.porCompletar.length +
    (r.airbnbPorActualizar ? 1 : 0);
  const mes = nomeDoMes("pt", r.mes).split(" ")[0];

  return (
    <div className="flex flex-col gap-4">
      <header>
        <h1 className="text-[30px] leading-tight md:text-[38px]">Hoje</h1>
        <p className="text-texto-secundario">{diaCurto(hoje)}</p>
      </header>

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] lg:items-start">
        <section aria-labelledby="titulo-resolver" className="flex flex-col gap-3">
          <h2 id="titulo-resolver" className="font-sans text-base font-bold">
            Por resolver ({porResolver})
          </h2>
          {porResolver === 0 && <p className={`${CARTAO} text-texto-secundario`}>Nada por resolver.</p>}

          {semEmails && (
            <article role="alert" className={`${CARTAO} flex flex-col gap-2 border-2 border-poente-escuro bg-poente/10`} data-aviso-emails>
              <strong>Os emails não estão a sair</strong>
              <p>
                Falta a chave do Resend (RESEND_API_KEY) ou o remetente (EMAIL_REMETENTE) no .env do servidor. Os emails ficam guardados
                e saem quando a chave for posta e a app reiniciada (scripts/servidor/publicar.sh).
              </p>
            </article>
          )}

          {air.conflitos.map((c) => (
            <article key={c.id} role="alert" className={`${CARTAO} flex flex-col gap-2.5 border-2 border-poente-escuro bg-poente/10`} data-conflito={c.id}>
              <strong>Conflito com o Airbnb</strong>
              <p>
                O Airbnb tem {c.tipo === "reserva" ? "uma reserva" : "datas bloqueadas"} em {intervalo(c.periodo.inicio, c.periodo.fim)}, que
                chocam com{" "}
                {c.choques.length === 0
                  ? "datas ocupadas aqui"
                  : c.choques.map((x, i) => (
                      <span key={i}>
                        {i > 0 && ", "}
                        {x.reservaId ? (
                          <Link href={`/admin/reservas/${x.reservaId}`} className="font-bold underline">
                            {x.codigo}
                          </Link>
                        ) : (
                          `um bloqueio (${intervalo(x.periodo.inicio, x.periodo.fim)})`
                        )}
                      </span>
                    ))}
                .
              </p>
              <p className="text-sm text-texto-secundario">
                Cancele uma das duas (aqui ou no Airbnb). O aviso desaparece na leitura seguinte do Airbnb.
              </p>
            </article>
          ))}

          {air.atrasado && (
            <article role="alert" className={`${CARTAO} flex flex-col gap-2.5 border-2 border-poente-escuro`} data-airbnb-atrasado>
              <strong>O Airbnb não é lido há demasiado tempo</strong>
              <p className="text-texto-secundario">
                Última leitura com sucesso: {air.lidoEm ? instante(air.lidoEm) : "nunca"}
                {air.falhaRecente?.erro ? ` (último erro: ${air.falhaRecente.erro})` : ""}. Até voltar a ler, o site recebe só pedidos
                (que tem de aceitar).
              </p>
              <BotaoAccao accao={sincronizarAgora} texto="Tentar agora" />
            </article>
          )}

          {r.pedidos.map((p) => (
            <article key={p.id} className={`${CARTAO} flex flex-col gap-2.5 border-2 border-poente`} data-pedido={p.codigo}>
              <div className="flex justify-between gap-3">
                <strong>Pedido por responder</strong>
                <strong className="text-poente-escuro">{tempoRestante(p.prazo, agora)}</strong>
              </div>
              <p className="text-texto-secundario">
                {intervalo(p.entrada, p.saida)} · {p.hospedes} hóspedes · {euros(p.totalCent)}
                {p.nome ? ` · ${p.nome}` : ""}
              </p>
              <Link href={`/admin/reservas/${p.id}`} className={BOTAO_PRINCIPAL}>
                Ver e responder
              </Link>
            </article>
          ))}

          {r.atrasados.map((p) => (
            <article key={p.id} className={`${CARTAO} flex flex-col gap-2.5 border-2 border-poente-escuro`} data-atraso={p.codigo}>
              <div className="flex justify-between gap-3">
                <strong>Pagamento em atraso</strong>
                <span className="text-sm text-poente-escuro">prazo: {p.prazo ? instante(p.prazo) : "—"}</span>
              </div>
              <p className="text-texto-secundario">
                {p.codigo} · {intervalo(p.entrada, p.saida)} · {euros(p.totalCent)}
                {p.nome ? ` · ${p.nome}` : ""}
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href={`/admin/reservas/${p.id}`} className="inline-flex min-h-toque items-center font-bold">
                  Ver reserva
                </Link>
                <BotaoAccao accao={prolongarPrazoAccao.bind(null, p.id)} texto="Prolongar 24 h" />
                <BotaoAccao
                  accao={cancelarReserva.bind(null, p.id)}
                  texto="Cancelar"
                  variante="perigo"
                  confirmar={{
                    titulo: `Cancelar ${p.codigo}?`,
                    texto: "A reserva fica cancelada e as datas livres. Não se pode desfazer.",
                    botao: "Cancelar reserva",
                  }}
                />
              </div>
            </article>
          ))}

          {siba.map((s) => (
            <article key={`${s.reservaId}-${s.tipo}`} className={`${CARTAO} flex flex-col gap-2.5 border-2 border-poente`} data-siba={s.codigo}>
              <div className="flex justify-between gap-3">
                <strong>
                  {s.tipo === "sem_checkin" ? "Check-in por fazer" : s.tipo === "entrada" ? "SIBA: comunicar a entrada" : "SIBA: comunicar a saída"}
                </strong>
                <strong className="text-poente-escuro">até {diaCurto(s.prazo)}</strong>
              </div>
              <p className="text-texto-secundario">
                {s.codigo} · {intervalo(s.entrada, s.saida)}
                {s.tipo === "sem_checkin" ? " · peça os documentos dos hóspedes estrangeiros (ou envie a ligação do check-in)" : ""}
              </p>
              <Link href={s.tipo === "sem_checkin" ? `/admin/reservas/${s.reservaId}` : `/admin/reservas/${s.reservaId}/siba`} className={BOTAO_PRINCIPAL}>
                {s.tipo === "sem_checkin" ? "Ver reserva" : "Ver dados para o SIBA"}
              </Link>
            </article>
          ))}

          {air.porCompletar.map((e) => (
            <article key={e.id} className={`${CARTAO} flex flex-col gap-2.5`} data-airbnb-completar={e.id}>
              <strong>Reserva Airbnb por completar</strong>
              <p className="text-texto-secundario">
                {intervalo(e.periodo.inicio, e.periodo.fim)}. O Airbnb só indica as datas: junte o nome, os hóspedes e o valor.
              </p>
              <div className="flex flex-wrap gap-3">
                <Link href={`/admin/airbnb/${e.id}`} className={BOTAO_PRINCIPAL}>
                  Completar
                </Link>
                <BotaoAccao accao={marcarAirbnbComoBloqueio.bind(null, e.id)} texto="Não é reserva" />
              </div>
            </article>
          ))}

          {r.airbnbPorActualizar && (
            <article className={`${CARTAO} flex flex-col gap-2.5`} data-airbnb-actualizar>
              <strong>Actualizar o calendário no Airbnb</strong>
              <p className="text-texto-secundario">
                As datas ocupadas mudaram no site. O Airbnb só lê o calendário de 3 em 3 horas: actualize-o lá ou
                bloqueie as datas à mão.
              </p>
              <BotaoAccao accao={airbnbActualizado} texto="Já actualizei" />
            </article>
          )}
        </section>

        <div className="flex flex-col gap-4">
          <section aria-labelledby="titulo-seguir" className="flex flex-col gap-3">
            <h2 id="titulo-seguir" className="font-sans text-base font-bold">
              A seguir
            </h2>
            <ul className={`${CARTAO} py-1`}>
              {r.agenda.length === 0 && <li className="py-3 text-texto-secundario">Sem entradas nem saídas nos próximos 30 dias.</li>}
              {r.agenda.map((a, i) => (
                <li key={i} className="flex justify-between gap-3 border-b border-areia-clara py-3 last:border-b-0">
                  <span>
                    <strong>{a.tipo === "entrada" ? "Entrada" : a.tipo === "saida" ? "Saída" : "Limpeza"}</strong>
                    {a.tipo !== "limpeza" && ` · ${ORIGEM[a.origem as keyof typeof ORIGEM]} · ${a.codigo}`}
                  </span>
                  <span>{diaCurto(a.dia)}</span>
                </li>
              ))}
            </ul>
          </section>

          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-lg bg-eucalipto p-4 text-white">
              <p>Noites em {mes}</p>
              <p className="font-heading text-[30px]" data-noites-mes>
                {r.estatisticas.noites}
              </p>
              <p className="text-[13px]">confirmadas</p>
            </div>
            <div className="rounded-lg bg-eucalipto p-4 text-white">
              <p>Receita em {mes}</p>
              <p className="font-heading text-[30px]" data-receita-mes>
                {euros(r.estatisticas.receitaCent)}
              </p>
              <p className="text-[13px]">
                {r.estatisticas.semValor ? `falta o valor de ${r.estatisticas.semValor} reserva(s)` : "pelas noites do mês"}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-areia-clara px-4 py-3" data-estado-airbnb>
            <div>
              <strong>Airbnb</strong>
              <br />
              <span className="text-[13px]">
                {!air.ligado ? (
                  <>
                    Sem ligação.{" "}
                    <Link href="/admin/definicoes" className="underline">
                      Ligar nas Definições
                    </Link>
                  </>
                ) : air.lidoEm ? (
                  `Lido ${instante(air.lidoEm)}${air.falhaRecente ? " · a última leitura falhou" : ""}`
                ) : (
                  "Ainda não foi lido."
                )}
              </span>
            </div>
            {air.ligado && <BotaoAccao accao={sincronizarAgora} texto="Sincronizar agora" />}
          </div>
        </div>
      </div>
    </div>
  );
}
