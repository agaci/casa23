import ICAL from "ical.js";
import { diaEmLisboa, type Dia } from "@/lib/datas";

// Ficheiros iCal: ler o calendário exportado pelo Airbnb e escrever o calendário da Casa 23.
// Datas de dia inteiro: DTEND é exclusivo (dia de saída), tal como os nossos períodos [entrada, saída).

export type EventoLido = {
  uid: string;
  inicio: Dia;
  /** Exclusivo (dia de saída). */
  fim: Dia;
  /** "Reserved" no Airbnb = reserva; "Airbnb (Not available)" e outros = bloqueio. */
  tipo: "reserva" | "bloqueio";
};

export type Leitura = { ok: true; eventos: EventoLido[] } | { ok: false; erro: string };

const pad = (n: number) => String(n).padStart(2, "0");

function paraDia(t: ICAL.Time): Dia {
  // Dia inteiro: a data tal como está. Com hora: o dia em Lisboa desse instante.
  return t.isDate ? `${t.year}-${pad(t.month)}-${pad(t.day)}` : diaEmLisboa(t.toJSDate());
}

/** Lê um calendário iCal. Qualquer coisa que não seja um VCALENDAR válido é uma falha (e não apaga nada). */
export function lerIcal(texto: string): Leitura {
  if (!/^\s*BEGIN:VCALENDAR/i.test(texto) || !/END:VCALENDAR\s*$/i.test(texto)) {
    return { ok: false, erro: "não é um calendário iCal" };
  }
  let componente: ICAL.Component;
  try {
    componente = new ICAL.Component(ICAL.parse(texto));
  } catch {
    return { ok: false, erro: "calendário iCal inválido" };
  }
  if (componente.name !== "vcalendar") return { ok: false, erro: "não é um calendário iCal" };

  const eventos: EventoLido[] = [];
  for (const sub of componente.getAllSubcomponents("vevent")) {
    const ev = new ICAL.Event(sub);
    if (!ev.uid || !ev.startDate) return { ok: false, erro: "evento sem UID ou sem data de início" };
    const inicio = paraDia(ev.startDate);
    // Sem DTEND num evento de dia inteiro: dura um dia.
    const fim = ev.endDate ? paraDia(ev.endDate) : inicio;
    const fimReal = fim > inicio ? fim : addDia(inicio);
    const resumo = (ev.summary ?? "").trim().toLowerCase();
    eventos.push({ uid: ev.uid, inicio, fim: fimReal, tipo: resumo === "reserved" ? "reserva" : "bloqueio" });
  }
  return { ok: true, eventos };
}

function addDia(dia: Dia): Dia {
  const d = new Date(`${dia}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

export type EventoExportado = { uid: string; inicio: Dia; fim: Dia; tipo: "reserva" | "bloqueio" };

/**
 * Calendário da Casa 23 para o Airbnb importar. Sem dados pessoais: só datas e "Reservado"/"Indisponível".
 * Linhas terminadas em CRLF, como exige o formato.
 */
export function escreverIcal(eventos: EventoExportado[], agora = new Date()): string {
  const carimbo = agora.toISOString().replace(/[-:]/g, "").replace(/\.\d{3}/, "");
  const data = (d: Dia) => d.replaceAll("-", "");
  const linhas = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Casa 23//Calendario//PT",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Casa 23",
  ];
  for (const e of eventos) {
    linhas.push(
      "BEGIN:VEVENT",
      `UID:${e.uid}@casa23`,
      `DTSTAMP:${carimbo}`,
      `DTSTART;VALUE=DATE:${data(e.inicio)}`,
      `DTEND;VALUE=DATE:${data(e.fim)}`,
      `SUMMARY:${e.tipo === "reserva" ? "Reservado" : "Indisponível"}`,
      "TRANSP:OPAQUE",
      "END:VEVENT",
    );
  }
  linhas.push("END:VCALENDAR");
  return linhas.join("\r\n") + "\r\n";
}
