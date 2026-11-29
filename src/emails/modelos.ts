import { createTranslator } from "next-intl";
import type { CondicoesGravadas, LinhaPreco } from "@/db/schema";
import { LINGUA, type Locale } from "@/i18n/routing";
import { partes, type Dia } from "@/lib/datas";
import { formatarEuros, formatarHora } from "@/lib/formatar";
import ptMsg from "../../messages/pt.json";
import enMsg from "../../messages/en.json";
import esMsg from "../../messages/es.json";
import type { TipoEmail, TipoEmailHospede, TipoEmailProprietario } from "./fila";

// Conteúdo dos emails: assunto, HTML e texto simples. Montado no envio, com os dados em vigor.
// Hóspede: no idioma da reserva (messages/*.json, namespace "Emails"). Proprietário: PT.

export type DadosEmail = {
  codigo: string;
  entrada: Dia;
  saida: Dia;
  hospedes: number;
  totalCent: number | null;
  prazo: Date | null;
  idioma: Locale;
  condicoes: CondicoesGravadas | null;
  linhasPreco: LinhaPreco[] | null;
  hospede: { nome: string; email: string | null; telemovel: string | null; pais: string | null };
  mensagem: string | null;
  pagamento: { iban: string | null; mbway: string | null };
  /** Só com a reserva paga (email de chegada): morada e indicações. */
  chegada: { morada: string | null; indicacoes: string | null; mapaUrl: string | null } | null;
  /** O check-in online já foi feito? (pagamento recebido e chegada lembram-no se faltar) */
  checkinFeito: boolean;
  /** Endereço completo da página da reserva (com o token). */
  ligacao: string;
};

export type EmailMontado = { assunto: string; html: string; texto: string };

const MENSAGENS = { pt: ptMsg, en: enMsg, es: esMsg };

const esc = (s: string) =>
  s.replaceAll("&", "&amp;").replaceAll("<", "&lt;").replaceAll(">", "&gt;").replaceAll('"', "&quot;");

function dataCurta(locale: Locale, dia: Dia): string {
  const [a, m, d] = partes(dia);
  return new Intl.DateTimeFormat(LINGUA[locale], { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(a, m - 1, d)),
  );
}

function dataLonga(locale: Locale, dia: Dia): string {
  const [a, m, d] = partes(dia);
  return new Intl.DateTimeFormat(LINGUA[locale], { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(a, m - 1, d)),
  );
}

function instante(locale: Locale, quando: Date): string {
  return new Intl.DateTimeFormat(LINGUA[locale], {
    weekday: "short",
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    timeZone: "Europe/Lisbon",
  }).format(quando);
}

type Bloco = { titulo?: string; linhas: string[] };

/** HTML simples, com estilos em linha (os clientes de email ignoram folhas de estilo). Tudo escapado. */
function montarHtml(lang: string, titulo: string, blocos: Bloco[], botao: { texto: string; url: string } | null, rodape: string) {
  const corpo = blocos
    .map(
      (b) =>
        `${b.titulo ? `<h2 style="margin:24px 0 8px;font:500 18px Georgia,serif;color:#1d1f1c">${esc(b.titulo)}</h2>` : ""}` +
        b.linhas.map((l) => `<p style="margin:0 0 8px;color:#1d1f1c">${esc(l)}</p>`).join(""),
    )
    .join("");
  const cta = botao
    ? `<p style="margin:28px 0"><a href="${esc(botao.url)}" style="display:inline-block;background:#a4551f;color:#ffffff;text-decoration:none;font-weight:700;padding:14px 28px;border-radius:999px">${esc(botao.texto)}</a></p>`
    : "";
  return `<!doctype html><html lang="${lang}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${esc(titulo)}</title></head>
<body style="margin:0;background:#f7f5f0;font:16px/1.6 -apple-system,Segoe UI,Roboto,Helvetica,Arial,sans-serif;color:#1d1f1c">
<div style="max-width:560px;margin:0 auto;padding:32px 20px">
<p style="margin:0 0 24px;font:500 22px Georgia,serif">Casa 23</p>
<h1 style="margin:0 0 16px;font:400 28px/1.2 Georgia,serif">${esc(titulo)}</h1>
${corpo}${cta}
<p style="margin:32px 0 0;padding-top:16px;border-top:1px solid #d9c7a7;font-size:14px;color:#4a4d47">${esc(rodape)}</p>
</div></body></html>`;
}

function montarTexto(titulo: string, blocos: Bloco[], botao: { texto: string; url: string } | null, rodape: string) {
  const partesTexto = [titulo, ""];
  for (const b of blocos) {
    if (b.titulo) partesTexto.push("", b.titulo);
    partesTexto.push(...b.linhas);
  }
  if (botao) partesTexto.push("", `${botao.texto}: ${botao.url}`);
  partesTexto.push("", "--", rodape);
  return partesTexto.join("\n");
}

function emailHospede(tipo: TipoEmailHospede, d: DadosEmail): EmailMontado {
  const locale = d.idioma;
  const t = createTranslator({ locale, messages: MENSAGENS[locale], namespace: "Emails" });
  const total = d.totalCent === null ? "—" : formatarEuros(locale, d.totalCent);
  const prazo = d.prazo ? instante(locale, d.prazo) : "—";
  const entrada = dataLonga(locale, d.entrada);
  const saida = dataLonga(locale, d.saida);
  const resumo: Bloco = {
    titulo: t("resumoTitulo", { codigo: d.codigo }),
    linhas: [
      `${dataCurta(locale, d.entrada)} → ${dataCurta(locale, d.saida)} · ${t("hospedes", { n: d.hospedes })}`,
      t("total", { total }),
      ...(d.condicoes
        ? [t("cancelamento", { data: instante(locale, new Date(d.condicoes.reembolsoTotalAte)) })]
        : []),
    ],
  };
  const marcador = (v: string | null) => v ?? "[A CONFIRMAR]";
  const pagamento: Bloco = {
    titulo: t("comoPagar"),
    linhas: [
      t("valor", { total }),
      t("iban", { iban: marcador(d.pagamento.iban) }),
      t("mbway", { mbway: marcador(d.pagamento.mbway) }),
      t("referencia", { codigo: d.codigo }),
      t("depoisPagamento"),
    ],
  };
  const checkin: Bloco = { titulo: t("checkinTitulo"), linhas: [t("checkinTexto")] };
  const ola = t("ola", { nome: d.hospede.nome });
  const botao = { texto: t("verReserva"), url: d.ligacao };
  const rodape = t("rodape");

  let assunto: string;
  let titulo: string;
  let blocos: Bloco[];
  switch (tipo) {
    case "pedido_recebido":
      assunto = t("pedidoRecebidoAssunto", { codigo: d.codigo });
      titulo = t("pedidoRecebidoTitulo");
      blocos = [{ linhas: [ola, t("pedidoRecebidoTexto", { prazo })] }, resumo];
      break;
    case "pedido_aceite":
      assunto = t("pedidoAceiteAssunto", { codigo: d.codigo });
      titulo = t("pedidoAceiteTitulo");
      blocos = [{ linhas: [ola, t("pedidoAceiteTexto", { entrada, saida, prazo })] }, pagamento, resumo];
      break;
    case "reserva_confirmada":
      assunto = t("reservaConfirmadaAssunto", { codigo: d.codigo });
      titulo = t("reservaConfirmadaTitulo", { entrada, saida });
      blocos = [{ linhas: [ola, t("reservaConfirmadaTexto", { prazo })] }, pagamento, resumo];
      break;
    case "pagamento_recebido":
      assunto = t("pagamentoRecebidoAssunto", { codigo: d.codigo });
      titulo = t("pagamentoRecebidoTitulo");
      blocos = [
        {
          linhas: [
            ola,
            t("pagamentoRecebidoTexto", {
              horaEntrada: formatarHora(locale, d.condicoes?.horaEntrada ?? "16:00"),
              horaSaida: formatarHora(locale, d.condicoes?.horaSaida ?? "11:00"),
            }),
          ],
        },
        ...(d.checkinFeito ? [] : [checkin]),
        resumo,
      ];
      break;
    case "pedido_recusado":
      assunto = t("pedidoRecusadoAssunto", { codigo: d.codigo });
      titulo = t("pedidoRecusadoTitulo");
      blocos = [{ linhas: [ola, t("pedidoRecusadoTexto", { entrada, saida })] }];
      break;
    case "pedido_expirado":
      assunto = t("pedidoExpiradoAssunto", { codigo: d.codigo });
      titulo = t("pedidoExpiradoTitulo");
      blocos = [{ linhas: [ola, t("pedidoExpiradoTexto")] }];
      break;
    case "chegada":
      assunto = t("chegadaAssunto", { codigo: d.codigo });
      titulo = t("chegadaTitulo");
      blocos = [
        {
          linhas: [
            ola,
            t("chegadaTexto", {
              entrada,
              horaEntrada: formatarHora(locale, d.condicoes?.horaEntrada ?? "16:00"),
              horaSaida: formatarHora(locale, d.condicoes?.horaSaida ?? "11:00"),
            }),
          ],
        },
        {
          titulo: t("comoChegar"),
          linhas: [
            t("morada", { morada: marcador(d.chegada?.morada ?? null) }),
            ...(d.chegada?.indicacoes ? [d.chegada.indicacoes] : []),
            ...(d.chegada?.mapaUrl ? [t("mapa", { url: d.chegada.mapaUrl })] : []),
          ],
        },
        ...(d.checkinFeito ? [] : [checkin]),
        resumo,
      ];
      break;
    case "agradecimento":
      assunto = t("agradecimentoAssunto");
      titulo = t("agradecimentoTitulo");
      blocos = [{ linhas: [ola, t("agradecimentoTexto")] }];
      break;
  }
  const comBotao = tipo === "pedido_recusado" || tipo === "pedido_expirado" || tipo === "agradecimento" ? null : botao;
  const rodapeCompleto = `${t("duvidas")} ${rodape}`;
  return {
    assunto,
    html: montarHtml(LINGUA[locale], titulo, blocos, comBotao, rodapeCompleto),
    texto: montarTexto(titulo, blocos, comBotao, rodapeCompleto),
  };
}

function emailProprietario(tipo: TipoEmailProprietario, d: DadosEmail): EmailMontado {
  const datas = `${dataCurta("pt", d.entrada)} → ${dataCurta("pt", d.saida)}`;
  const total = d.totalCent === null ? "—" : formatarEuros("pt", d.totalCent);
  const prazo = d.prazo ? instante("pt", d.prazo) : null;
  const hospede: Bloco = {
    titulo: "Hóspede",
    linhas: [
      d.hospede.nome,
      ...(d.hospede.email ? [`Email: ${d.hospede.email}`] : []),
      ...(d.hospede.telemovel ? [`Telemóvel: ${d.hospede.telemovel}`] : []),
      ...(d.hospede.pais ? [`País: ${d.hospede.pais}`] : []),
      `Idioma: ${d.idioma.toUpperCase()}`,
      ...(d.mensagem ? [`Mensagem: “${d.mensagem}”`] : []),
    ],
  };
  const reserva: Bloco = { titulo: "Reserva", linhas: [`${datas} · ${d.hospedes} hóspede(s)`, `Total: ${total}`] };
  const rodape = "Casa 23 · aviso automático do site";

  let assunto: string;
  let titulo: string;
  let blocos: Bloco[];
  switch (tipo) {
    case "prop_novo_pedido":
      assunto = `Novo pedido ${d.codigo} · ${datas}`;
      titulo = `Novo pedido ${d.codigo}`;
      blocos = [{ linhas: [prazo ? `Responder até ${prazo}. Sem resposta, o pedido expira e as datas ficam livres.` : ""] }, reserva, hospede];
      break;
    case "prop_nova_reserva":
      assunto = `Nova reserva ${d.codigo} · ${datas}`;
      titulo = `Nova reserva ${d.codigo} (confirmada, por pagar)`;
      blocos = [{ linhas: [prazo ? `Pagamento até ${prazo}.` : ""] }, reserva, hospede];
      break;
    case "prop_conflito":
      assunto = `Conflito com o Airbnb: ${datas} (${d.codigo})`;
      titulo = "Conflito de datas com o Airbnb";
      blocos = [
        {
          linhas: [
            `O calendário do Airbnb tem uma reserva ou bloqueio que choca com a reserva directa ${d.codigo} (${datas}).`,
            "As datas continuam com a reserva directa. Resolva no Airbnb (cancelar ou mudar) e veja o Hoje no painel.",
          ],
        },
        reserva,
      ];
      break;
    case "prop_prazo_pedido":
      assunto = `Pedido ${d.codigo} sem resposta: prazo a terminar`;
      titulo = "Prazo de resposta a terminar";
      blocos = [{ linhas: [prazo ? `Responda até ${prazo}. Sem resposta, o pedido expira e as datas ficam livres.` : ""] }, reserva, hospede];
      break;
    case "prop_prazo_pagamento":
      assunto = `Pagamento de ${d.codigo}: prazo a terminar`;
      titulo = "Prazo de pagamento a terminar";
      blocos = [{ linhas: [prazo ? `O prazo de pagamento termina ${prazo}. Pode prolongá-lo ou cancelar no painel.` : ""] }, reserva, hospede];
      break;
    case "prop_siba":
      assunto = `SIBA: comunicar a entrada de ${d.codigo} (${datas})`;
      titulo = "Boletins de alojamento (SIBA)";
      blocos = [
        {
          linhas: [
            `A estadia ${d.codigo} começou (${datas}).`,
            d.checkinFeito
              ? "Há hóspedes estrangeiros: comunique a entrada no SIBA no prazo de três dias úteis. Os dados estão no painel, na ficha da reserva."
              : "O check-in online ainda não foi feito. Peça os documentos à chegada (ou envie ao hóspede a ligação do check-in, na ficha da reserva).",
          ],
        },
        reserva,
      ];
      break;
    case "prop_actualizar_airbnb":
      assunto = `Actualizar o Airbnb: ${datas} ocupadas (${d.codigo})`;
      titulo = "Actualize o calendário do Airbnb";
      blocos = [
        {
          linhas: [
            `As datas ${datas} ficaram ocupadas no site (${d.codigo}).`,
            "O Airbnb só lê o calendário da Casa 23 de 3 em 3 horas: até lá, estas datas ainda podem aparecer livres no Airbnb.",
            "Actualize o calendário importado no Airbnb ou bloqueie lá estas datas.",
          ],
        },
      ];
      break;
  }
  blocos = blocos.map((b) => ({ ...b, linhas: b.linhas.filter(Boolean) }));
  return { assunto, html: montarHtml("pt-PT", titulo, blocos, null, rodape), texto: montarTexto(titulo, blocos, null, rodape) };
}

export function montarEmail(tipo: TipoEmail, dados: DadosEmail): EmailMontado {
  return tipo.startsWith("prop_")
    ? emailProprietario(tipo as TipoEmailProprietario, dados)
    : emailHospede(tipo as TipoEmailHospede, dados);
}
