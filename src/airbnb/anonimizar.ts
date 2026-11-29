import { createHash, randomBytes } from "node:crypto";

// Anonimização do calendário real do Airbnb para ficheiro de teste (pnpm airbnb:anonimizar).
// Mantém estrutura, datas, SUMMARY e a dobragem das linhas. Retira DESCRIPTION (ligação da reserva,
// dígitos do telefone) e outras propriedades com dados pessoais, e troca os UID (de forma estável no ficheiro).

export function anonimizarIcal(texto: string, sal = randomBytes(16)): string {
  const eol = texto.includes("\r\n") ? "\r\n" : "\n";
  // Juntar linhas dobradas (RFC 5545: continuação começa por espaço ou tab) para decidir por propriedade.
  const brutas = texto.split(/\r?\n/);
  const logicas: string[][] = [];
  for (const l of brutas) {
    if (/^[ \t]/.test(l) && logicas.length) logicas.at(-1)!.push(l);
    else logicas.push([l]);
  }
  const RETIRAR = /^(DESCRIPTION|LOCATION|ATTENDEE|ORGANIZER|URL|CONTACT|COMMENT|X-[A-Z-]*NAME|X-[A-Z-]*PHONE)[;:]/i;
  const uids = new Map<string, string>();
  const out: string[] = [];
  for (const partes of logicas) {
    const cabeca = partes[0]!;
    if (RETIRAR.test(cabeca)) continue;
    const m = /^UID(;[^:]*)?:(.*)$/i.exec(partes.map((p, i) => (i === 0 ? p : p.slice(1))).join(""));
    if (m) {
      const original = m[2]!;
      if (!uids.has(original)) {
        const dominio = original.includes("@") ? original.slice(original.lastIndexOf("@")) : "";
        uids.set(original, createHash("sha256").update(sal).update(original).digest("hex").slice(0, 32) + dominio);
      }
      out.push(`UID${m[1] ?? ""}:${uids.get(original)}`);
      continue;
    }
    out.push(...partes);
  }
  return out.join(eol);
}

/** Restos de dados pessoais conhecidos no formato do Airbnb. */
export const PADRAO_DADOS_PESSOAIS = /Reservation URL|Phone Number|reservations\/details/i;