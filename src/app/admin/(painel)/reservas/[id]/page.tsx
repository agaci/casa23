import Link from "next/link";
import { notFound } from "next/navigation";
import { Suspense } from "react";
import { BotaoAccao } from "@/components/painel/botao-accao";
import { CAMPO, CARTAO, ESTADO, euros, eurosCampo, instante, intervalo, ORIGEM, PAGAMENTO, diaCurto } from "@/components/painel/formato";
import { Campo, FormularioAccao } from "@/components/painel/formulario-accao";
import { db } from "@/db";
import { fichaReserva } from "@/painel/dados";
import { Checkin } from "./checkin";
import { exigirProprietario } from "@/servidor/sessao";
import {
  aceitarPedido,
  cancelarReserva,
  guardarNotasAccao,
  marcarPaga,
  prolongarPrazoAccao,
  recusarPedido,
  reenviarEmailAccao,
  registarReembolsoAccao,
} from "../../accoes";

export const metadata = { title: "Reserva · Casa 23" };

const TIPOS_EMAIL: Record<string, string> = {
  pedido_recebido: "Pedido recebido",
  pedido_aceite: "Pedido aceite",
  pedido_recusado: "Pedido recusado",
  pedido_expirado: "Pedido expirado",
  reserva_confirmada: "Reserva confirmada",
  pagamento_recebido: "Pagamento recebido",
  prop_novo_pedido: "Aviso: novo pedido",
  prop_nova_reserva: "Aviso: nova reserva",
  prop_actualizar_airbnb: "Aviso: actualizar o Airbnb",
  chegada: "Chegada (com morada)",
  agradecimento: "Agradecimento",
  prop_conflito: "Aviso: conflito com o Airbnb",
  prop_prazo_pedido: "Aviso: prazo de resposta",
  prop_prazo_pagamento: "Aviso: prazo de pagamento",
  prop_siba: "Aviso: boletins do SIBA",
};

const EVENTOS: Record<string, string> = {
  criada: "Reserva criada",
  confirmada: "Confirmada",
  recusada: "Recusada",
  cancelada: "Cancelada",
  expirada: "Expirou",
  concluida: "Concluída",
  pago: "Pagamento registado",
  reembolso: "Reembolso registado",
  prazo_prolongado: "Prazo prolongado",
  email_reenviado: "Email reenviado",
  checkin: "Check-in online feito",
  checkin_corrigido: "Check-in corrigido pelo hóspede",
  checkin_consultado: "Dados do check-in consultados",
  checkin_apagado: "Dados do check-in apagados",
  siba_entrada: "Entrada comunicada ao SIBA",
  siba_saida: "Saída comunicada ao SIBA",
  siba_ficheiro: "Ficheiro .DAT gerado",
};

export default function FichaReserva({ params }: PageProps<"/admin/reservas/[id]">) {
  return (
    <Suspense fallback={<p aria-busy="true">…</p>}>
      <Conteudo params={params} />
    </Suspense>
  );
}

async function Conteudo({ params }: { params: PageProps<"/admin/reservas/[id]">["params"] }) {
  await exigirProprietario();
  const { id } = await params;
  const f = await fichaReserva(db(), id);
  if (!f) notFound();
  const { reserva: r, hospede: h } = f;
  const porPagar = r.estado === "confirmada" && r.estadoPagamento === "por_pagar";
  const pago = f.pagamentos.some((p) => p.valorCent > 0);
  const telemovel = h?.telemovel?.replace(/\D/g, "");

  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin/reservas" className="inline-flex min-h-toque items-center self-start font-semibold">
        ← Reservas
      </Link>
      <header className="flex flex-wrap items-center gap-3">
        <h1 className="text-[30px] leading-tight md:text-[38px]">{r.codigo}</h1>
        <span className="rounded-sm bg-areia-clara px-2.5 py-0.5 font-bold" data-estado={r.estado}>
          {ESTADO[r.estado]}
          {r.estado === "confirmada" ? ` · ${PAGAMENTO[r.estadoPagamento]}` : ""}
        </span>
      </header>

      {r.estado === "pendente" && (
        <section className={`${CARTAO} flex flex-col gap-3 border-2 border-poente`}>
          <strong>Responder até {r.prazo ? instante(r.prazo) : "—"}</strong>
          <div className="flex flex-wrap gap-3">
            <BotaoAccao accao={aceitarPedido.bind(null, r.id)} texto="Aceitar pedido" variante="principal" />
            <BotaoAccao
              accao={recusarPedido.bind(null, r.id)}
              texto="Recusar"
              variante="perigo"
              confirmar={{ titulo: "Recusar este pedido?", texto: "O hóspede é avisado por email e as datas ficam livres.", botao: "Recusar pedido" }}
            />
            <BotaoAccao accao={prolongarPrazoAccao.bind(null, r.id)} texto="Prolongar 24 h" />
          </div>
          <p className="text-sm text-texto-secundario">Fase 5: ao aceitar, o calendário do Airbnb é verificado de novo.</p>
        </section>
      )}

      {porPagar && (
        <section className={`${CARTAO} flex flex-col gap-3 border-2 border-poente`}>
          <strong>Pagamento até {r.prazo ? instante(r.prazo) : "—"}</strong>
          <FormularioAccao accao={marcarPaga} botao="Marcar como paga">
            <input type="hidden" name="reservaId" value={r.id} />
            <div className="grid gap-3 sm:grid-cols-3">
              <Campo rotulo="Meio">
                <select name="meio" className={CAMPO} defaultValue="transferencia">
                  <option value="transferencia">Transferência</option>
                  <option value="mbway">MB WAY</option>
                  <option value="numerario">Numerário</option>
                  <option value="outro">Outro</option>
                </select>
              </Campo>
              <Campo rotulo="Valor (€)">
                <input name="valor" inputMode="decimal" defaultValue={eurosCampo(r.totalCent)} className={CAMPO} />
              </Campo>
              <Campo rotulo="Referência (opcional)">
                <input name="referencia" className={CAMPO} />
              </Campo>
            </div>
          </FormularioAccao>
          <BotaoAccao accao={prolongarPrazoAccao.bind(null, r.id)} texto="Prolongar 24 h" />
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <section className={`${CARTAO} flex flex-col gap-2`} aria-labelledby="titulo-hospede">
          <h2 id="titulo-hospede" className="font-heading text-xl">
            {h?.nome ?? "Sem nome"}
          </h2>
          <p className="text-texto-secundario">
            {[h?.email, h?.telemovel, h?.pais].filter(Boolean).join(" · ") || "Sem contactos"} · idioma {r.idioma.toUpperCase()}
          </p>
          {r.mensagem && <p>Mensagem: “{r.mensagem}”</p>}
          <div className="flex flex-wrap gap-3">
            {telemovel && (
              <a href={`https://wa.me/${telemovel}`} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-toque items-center font-bold">
                WhatsApp
              </a>
            )}
            {h?.email && (
              <a href={`mailto:${h.email}`} className="inline-flex min-h-toque items-center font-bold">
                Email
              </a>
            )}
          </div>
        </section>

        <section className={`${CARTAO} flex flex-col gap-1`} aria-labelledby="titulo-estadia">
          <h2 id="titulo-estadia" className="font-heading text-xl">
            {diaCurto(r.entrada)} → {diaCurto(r.saida)}
          </h2>
          <p className="text-texto-secundario">
            {r.hospedes} hóspedes{r.hospedes > 4 ? " (excepção: sofá-cama)" : ""} · origem: {ORIGEM[r.origem]}
          </p>
          <dl className="mt-1 flex flex-col gap-1">
            {(r.linhasPreco ?? []).map((l, i) => (
              <div key={i} className="flex justify-between gap-3">
                <dt>{l.tipo === "noites" ? `${l.noites} ${l.noites === 1 ? "noite" : "noites"} × ${euros(l.precoNoiteCent)}` : "Limpeza"}</dt>
                <dd>{euros(l.totalCent)}</dd>
              </div>
            ))}
            <div className="flex justify-between gap-3 border-t border-areia pt-1 font-bold">
              <dt>Total</dt>
              <dd>{euros(r.totalCent)}</dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt>Pagamento</dt>
              <dd>{PAGAMENTO[r.estadoPagamento]}</dd>
            </div>
          </dl>
          {f.pagamentos.length > 0 && (
            <ul className="mt-2 text-sm text-texto-secundario">
              {f.pagamentos.map((p) => (
                <li key={p.id}>
                  {instante(p.recebidoEm)} · {p.valorCent < 0 ? "reembolso" : "pagamento"} {euros(Math.abs(p.valorCent))} · {p.meio}
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className={`${CARTAO} flex flex-col gap-2`} aria-labelledby="titulo-checkin">
          <h2 id="titulo-checkin" className="font-heading text-xl">
            Check-in online e SIBA
          </h2>
          <Checkin reservaId={r.id} estado={r.estado} pago={r.estadoPagamento === "pago"} entrada={r.entrada} saida={r.saida} checkin={f.checkin} idioma={r.idioma} />
        </section>

        <section className={`${CARTAO} flex flex-col gap-2`} aria-labelledby="titulo-notas">
          <h2 id="titulo-notas" className="font-heading text-xl">
            Notas e factura
          </h2>
          <FormularioAccao accao={guardarNotasAccao} botao="Guardar">
            <input type="hidden" name="reservaId" value={r.id} />
            <Campo rotulo="Notas">
              <textarea name="notas" rows={3} defaultValue={r.notas ?? ""} className={CAMPO} />
            </Campo>
            <Campo rotulo="N.º da factura" ajuda="Emitida em software certificado ou no Portal das Finanças.">
              <input name="numeroFactura" defaultValue={r.numeroFactura ?? ""} className={CAMPO} />
            </Campo>
          </FormularioAccao>
        </section>

        <section className={`${CARTAO} flex flex-col gap-2`} aria-labelledby="titulo-emails">
          <h2 id="titulo-emails" className="font-heading text-xl">
            Emails
          </h2>
          {f.emails.length === 0 && <p className="text-texto-secundario">Sem emails.</p>}
          <ul className="flex flex-col gap-2">
            {f.emails.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center justify-between gap-2">
                <span>
                  {TIPOS_EMAIL[e.tipo] ?? e.tipo} · <span className="text-texto-secundario">{e.estado === "enviado" ? `enviado ${e.enviadoEm ? instante(e.enviadoEm) : ""}` : e.estado}</span>
                </span>
                <BotaoAccao accao={reenviarEmailAccao.bind(null, r.id, e.tipo)} texto="Reenviar" />
              </li>
            ))}
          </ul>
        </section>

        <section className={`${CARTAO} flex flex-col gap-2`} aria-labelledby="titulo-historico">
          <h2 id="titulo-historico" className="font-heading text-xl">
            Histórico
          </h2>
          <ul className="flex flex-col gap-1 text-sm">
            {f.historico.map((e) => (
              <li key={e.id}>
                {instante(e.quando)} · {EVENTOS[e.evento] ?? e.evento}
              </li>
            ))}
          </ul>
        </section>
      </div>

      {(r.estado === "confirmada" || r.estado === "pendente") && (
        <BotaoAccao
          className="self-start"
          accao={cancelarReserva.bind(null, r.id)}
          texto="Cancelar reserva"
          variante="perigo"
          confirmar={{
            titulo: `Cancelar ${r.codigo}?`,
            texto: `As datas ${intervalo(r.entrada, r.saida)} ficam livres. Um reembolso, se houver, regista-se a seguir. Não se pode desfazer.`,
            botao: "Cancelar reserva",
          }}
        />
      )}
      {pago && r.estadoPagamento !== "reembolsado" && (
        <section className={`${CARTAO} flex flex-col gap-2`} aria-labelledby="titulo-reembolso">
          <h2 id="titulo-reembolso" className="font-heading text-xl">
            Registar reembolso
          </h2>
          <FormularioAccao accao={registarReembolsoAccao} botao="Registar reembolso">
            <input type="hidden" name="reservaId" value={r.id} />
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Valor devolvido (€)">
                <input name="valor" inputMode="decimal" required className={CAMPO} />
              </Campo>
              <Campo rotulo="Meio">
                <select name="meio" className={CAMPO} defaultValue="transferencia">
                  <option value="transferencia">Transferência</option>
                  <option value="mbway">MB WAY</option>
                  <option value="numerario">Numerário</option>
                  <option value="outro">Outro</option>
                </select>
              </Campo>
            </div>
          </FormularioAccao>
        </section>
      )}
    </div>
  );
}
