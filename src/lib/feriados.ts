import { diaDaSemana, somarDias, type Dia } from "./datas";

// Feriados nacionais obrigatórios (Código do Trabalho, art. 234.º) e dias úteis, para o prazo do SIBA
// (comunicação "no prazo de três dias úteis"). O Carnaval não é feriado obrigatório e não conta.
// O feriado municipal (Mértola: por confirmar) entra como "MM-DD" nas Definições.

const FIXOS = ["01-01", "04-25", "05-01", "06-10", "08-15", "10-05", "11-01", "12-01", "12-08", "12-25"];

/** Domingo de Páscoa (calendário gregoriano; algoritmo de Meeus/Jones/Butcher). */
export function pascoa(ano: number): Dia {
  const a = ano % 19;
  const b = Math.floor(ano / 100);
  const c = ano % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mes = Math.floor((h + l - 7 * m + 114) / 31);
  const dia = ((h + l - 7 * m + 114) % 31) + 1;
  return `${ano}-${String(mes).padStart(2, "0")}-${String(dia).padStart(2, "0")}`;
}

/** Feriados de um ano: fixos, Sexta-feira Santa, Páscoa, Corpo de Deus e (se indicado) o municipal. */
export function feriados(ano: number, municipal: string | null = null): Set<Dia> {
  const p = pascoa(ano);
  const lista = [...FIXOS, ...(municipal ? [municipal] : [])].map((md) => `${ano}-${md}`);
  lista.push(somarDias(p, -2), p, somarDias(p, 60));
  return new Set(lista);
}

export function diaUtil(dia: Dia, municipal: string | null = null): boolean {
  const s = diaDaSemana(dia);
  return s !== 0 && s !== 6 && !feriados(Number(dia.slice(0, 4)), municipal).has(dia);
}

/** O n-ésimo dia útil depois de `dia` (o próprio dia não conta). */
export function somarDiasUteis(dia: Dia, n: number, municipal: string | null = null): Dia {
  let d = dia;
  for (let contados = 0; contados < n; ) {
    d = somarDias(d, 1);
    if (diaUtil(d, municipal)) contados++;
  }
  return d;
}
