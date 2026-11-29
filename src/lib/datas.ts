// Datas de calendário sem hora (AAAA-MM-DD), sempre no fuso de Lisboa.
// Nada aqui usa o fuso do servidor nem do navegador.

export const FUSO = "Europe/Lisbon";

export type Dia = string; // "2026-12-04"

const formatoISO = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

/** O dia de hoje em Lisboa (ou o dia, em Lisboa, do instante dado). */
export function diaEmLisboa(instante: Date = new Date()): Dia {
  return formatoISO.format(instante);
}

/** Soma dias a uma data de calendário (sem horas, sem mudança de hora). */
export function somarDias(dia: Dia, n: number): Dia {
  const [a, m, d] = partes(dia);
  return iso(new Date(Date.UTC(a, m - 1, d + n)));
}

export type Mes = { ano: number; mes: number }; // mes de 1 a 12

export function mesDe(dia: Dia): Mes {
  const [ano, mes] = partes(dia);
  return { ano, mes };
}

export function mesSeguinte({ ano, mes }: Mes, n = 1): Mes {
  const d = new Date(Date.UTC(ano, mes - 1 + n, 1));
  return { ano: d.getUTCFullYear(), mes: d.getUTCMonth() + 1 };
}

/**
 * Grelha de um mês para calendário com a semana a começar à segunda-feira.
 * Devolve semanas de 7 posições; `null` nas posições antes do dia 1 e depois do último dia.
 */
export function grelhaDoMes({ ano, mes }: Mes): (Dia | null)[][] {
  const primeiro = new Date(Date.UTC(ano, mes - 1, 1));
  const diasNoMes = new Date(Date.UTC(ano, mes, 0)).getUTCDate();
  const vazios = (primeiro.getUTCDay() + 6) % 7; // segunda = 0
  const celulas: (Dia | null)[] = Array.from({ length: vazios }, () => null);
  for (let d = 1; d <= diasNoMes; d++) celulas.push(iso(new Date(Date.UTC(ano, mes - 1, d))));
  while (celulas.length % 7) celulas.push(null);
  const semanas: (Dia | null)[][] = [];
  for (let i = 0; i < celulas.length; i += 7) semanas.push(celulas.slice(i, i + 7));
  return semanas;
}

export function partes(dia: Dia): [number, number, number] {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(dia);
  if (!m) throw new Error(`Data inválida: ${dia}`);
  return [Number(m[1]), Number(m[2]), Number(m[3])];
}

function iso(d: Date): Dia {
  return d.toISOString().slice(0, 10);
}

/** Dia da semana (0 = domingo … 6 = sábado) de uma data de calendário. */
export function diaDaSemana(dia: Dia): number {
  const [a, m, d] = partes(dia);
  return new Date(Date.UTC(a, m - 1, d)).getUTCDay();
}

/** Número de noites entre entrada e saída. */
export function noitesEntre(entrada: Dia, saida: Dia): number {
  const [a1, m1, d1] = partes(entrada);
  const [a2, m2, d2] = partes(saida);
  return Math.round((Date.UTC(a2, m2 - 1, d2) - Date.UTC(a1, m1 - 1, d1)) / 86_400_000);
}

/** Soma meses mantendo o dia; se o mês de destino for mais curto, usa o último dia (31 Jan + 1 mês = 28/29 Fev). */
export function somarMeses(dia: Dia, n: number): Dia {
  const [a, m, d] = partes(dia);
  const ultimo = new Date(Date.UTC(a, m - 1 + n + 1, 0)).getUTCDate();
  return iso(new Date(Date.UTC(a, m - 1 + n, Math.min(d, ultimo))));
}

/** Cada noite de [entrada, saída), pela data em que começa. */
export function noites(entrada: Dia, saida: Dia): Dia[] {
  const lista: Dia[] = [];
  for (let d = entrada; d < saida; d = somarDias(d, 1)) lista.push(d);
  return lista;
}

const formatoPartes = new Intl.DateTimeFormat("en-US", {
  timeZone: FUSO,
  hourCycle: "h23",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
});

/** Diferença (minutos) entre a hora de Lisboa e o UTC nesse instante: 0 no Inverno, 60 no Verão. */
function desvioLisboaMin(instante: number): number {
  const p = formatoPartes.formatToParts(new Date(instante));
  const v = (t: string) => Number(p.find((x) => x.type === t)!.value);
  const comoUtc = Date.UTC(v("year"), v("month") - 1, v("day"), v("hour"), v("minute"), v("second"));
  return Math.round((comoUtc - Math.floor(instante / 1000) * 1000) / 60_000);
}

/** O instante (UTC) que corresponde a um dia e hora de relógio em Lisboa ("23:59:59"). */
export function instanteEmLisboa(dia: Dia, hora = "00:00:00"): Date {
  const [a, m, d] = partes(dia);
  const [h = 0, mi = 0, s = 0] = hora.split(":").map(Number);
  const relogio = Date.UTC(a, m - 1, d, h, mi, s);
  let t = relogio - desvioLisboaMin(relogio) * 60_000;
  t = relogio - desvioLisboaMin(t) * 60_000; // acerto perto da mudança de hora
  return new Date(t);
}
