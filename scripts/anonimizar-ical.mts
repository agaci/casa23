/**
 * Anonimiza o calendário real exportado pelo Airbnb para servir de ficheiro de teste:
 *   pnpm airbnb:anonimizar [entrada] [saída]
 * Por omissão lê .data/ical/airbnb.ics (fora do Git) e escreve tests/fixtures/airbnb/real-anonimizado.ics.
 */
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { anonimizarIcal, PADRAO_DADOS_PESSOAIS } from "../src/airbnb/anonimizar.ts";

const entrada = process.argv[2] ?? ".data/ical/airbnb.ics";
const saida = process.argv[3] ?? "tests/fixtures/airbnb/real-anonimizado.ics";

const texto = readFileSync(entrada, "utf8");
if (!/^\s*BEGIN:VCALENDAR/i.test(texto)) {
  console.error(`[casa23] ${entrada} não é um calendário iCal.`);
  process.exit(1);
}
const anonimo = anonimizarIcal(texto);
if (PADRAO_DADOS_PESSOAIS.test(anonimo)) {
  console.error("[casa23] Ficaram dados pessoais no resultado: não foi gravado.");
  process.exit(1);
}
mkdirSync(path.dirname(saida), { recursive: true });
writeFileSync(saida, anonimo);
const n = (anonimo.match(/BEGIN:VEVENT/g) ?? []).length;
console.log(`[casa23] ${n} eventos anonimizados em ${saida}. Confira o ficheiro antes de o juntar ao projecto.`);