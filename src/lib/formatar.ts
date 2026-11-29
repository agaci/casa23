import { partes, type Dia, type Mes } from "./datas";
import { LINGUA, type Locale } from "@/i18n/routing";

/** Hora "HH:MM" à maneira de cada idioma: 16h / 4 pm / 16:00. */
export function formatarHora(locale: Locale, hora: string): string {
  const m = /^(\d{1,2}):(\d{2})$/.exec(hora);
  if (!m) throw new Error(`Hora inválida: ${hora}`);
  const h = Number(m[1]);
  const min = m[2]!;
  switch (locale) {
    case "pt":
      return min === "00" ? `${h}h` : `${h}h${min}`;
    case "es":
      return `${String(h).padStart(2, "0")}:${min}`;
    case "en": {
      const h12 = h % 12 === 0 ? 12 : h % 12;
      const sufixo = h < 12 ? "am" : "pm";
      return min === "00" ? `${h12} ${sufixo}` : `${h12}:${min} ${sufixo}`;
    }
  }
}

/** Euros a partir de cêntimos inteiros. Sem casas decimais quando o valor é redondo. */
export function formatarEuros(locale: Locale, centimos: number): string {
  if (!Number.isInteger(centimos)) throw new Error("Valor em cêntimos tem de ser inteiro");
  const redondo = centimos % 100 === 0;
  return new Intl.NumberFormat(LINGUA[locale], {
    style: "currency",
    currency: "EUR",
    minimumFractionDigits: redondo ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(centimos / 100);
}

/** "Dezembro de 2026", "December 2026", "Diciembre de 2026". */
export function nomeDoMes(locale: Locale, { ano, mes }: Mes): string {
  const texto = new Intl.DateTimeFormat(LINGUA[locale], {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(ano, mes - 1, 1)));
  return texto.charAt(0).toLocaleUpperCase(LINGUA[locale]) + texto.slice(1);
}

/** Dias da semana a começar à segunda-feira: inicial e nome completo. */
export function diasDaSemana(locale: Locale): { curto: string; longo: string }[] {
  const curto = new Intl.DateTimeFormat(LINGUA[locale], { weekday: "narrow", timeZone: "UTC" });
  const longo = new Intl.DateTimeFormat(LINGUA[locale], { weekday: "long", timeZone: "UTC" });
  // 5 de Janeiro de 2026 foi uma segunda-feira.
  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(Date.UTC(2026, 0, 5 + i));
    return { curto: curto.format(d), longo: longo.format(d) };
  });
}

/** Data por extenso, para leitores de ecrã: "sexta-feira, 4 de dezembro de 2026". */
export function dataPorExtenso(locale: Locale, dia: Dia): string {
  const [a, m, d] = partes(dia);
  return new Intl.DateTimeFormat(LINGUA[locale], {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(a, m - 1, d)));
}
