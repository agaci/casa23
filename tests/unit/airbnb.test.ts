import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { anonimizarIcal, PADRAO_DADOS_PESSOAIS } from "@/airbnb/anonimizar";
import { escreverIcal, lerIcal } from "@/airbnb/ical";
import { segmentos } from "@/airbnb/sincronizar";

const CONSTRUIDO = readFileSync("tests/fixtures/airbnb/construido.ics", "utf8");
const REAL = "tests/fixtures/airbnb/real-anonimizado.ics";

const cal = (...linhas: string[]) => ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//t//t//EN", ...linhas, "END:VCALENDAR"].join("\r\n");
const evento = (...linhas: string[]) => ["BEGIN:VEVENT", ...linhas, "END:VEVENT"];

describe("lerIcal (calendário exportado pelo Airbnb)", () => {
  it("lê reservas e bloqueios, com o dia de saída exclusivo", () => {
    const r = lerIcal(CONSTRUIDO);
    expect(r).toEqual({
      ok: true,
      eventos: [
        { uid: "1418fb94e984-0000000000000000000000000000000a@airbnb.com", inicio: "2026-12-11", fim: "2026-12-15", tipo: "reserva" },
        { uid: "1418fb94e984-0000000000000000000000000000000b@airbnb.com", inicio: "2026-12-20", fim: "2026-12-24", tipo: "reserva" },
        { uid: "7f61d2c0a1b2-0000000000000000000000000000000c@airbnb.com", inicio: "2027-01-04", fim: "2027-01-08", tipo: "bloqueio" },
        { uid: "7f61d2c0a1b2-0000000000000000000000000000000d@airbnb.com", inicio: "2027-06-01", fim: "2027-12-01", tipo: "bloqueio" },
      ],
    });
  });

  it("aceita fins de linha LF e calendário sem eventos", () => {
    expect(lerIcal(CONSTRUIDO.replaceAll("\r\n", "\n")).ok).toBe(true);
    expect(lerIcal(cal())).toEqual({ ok: true, eventos: [] });
  });

  it("evento de dia inteiro sem DTEND dura uma noite", () => {
    const r = lerIcal(cal(...evento("UID:a", "DTSTART;VALUE=DATE:20261231", "SUMMARY:Reserved")));
    expect(r.ok && r.eventos[0]).toMatchObject({ inicio: "2026-12-31", fim: "2027-01-01" });
  });

  it("datas com hora contam pelo dia em Lisboa (também na mudança de hora)", () => {
    // 29 de Março de 2026: Lisboa passa a UTC+1. 23:30 UTC já é dia 30 em Lisboa.
    const r = lerIcal(cal(...evento("UID:a", "DTSTART:20260329T233000Z", "DTEND:20260331T233000Z", "SUMMARY:Reserved")));
    expect(r.ok && r.eventos[0]).toMatchObject({ inicio: "2026-03-30", fim: "2026-04-01" });
    // No Inverno Lisboa = UTC: 23:30 UTC ainda é o mesmo dia.
    const i = lerIcal(cal(...evento("UID:b", "DTSTART:20261210T233000Z", "DTEND:20261212T233000Z", "SUMMARY:Reserved")));
    expect(i.ok && i.eventos[0]).toMatchObject({ inicio: "2026-12-10", fim: "2026-12-12" });
  });

  it("recusa o que não é um calendário válido (nunca é lido como calendário vazio)", () => {
    expect(lerIcal("<html><body>Erro 503</body></html>").ok).toBe(false);
    expect(lerIcal("").ok).toBe(false);
    // Cortado a meio da transferência.
    expect(lerIcal(CONSTRUIDO.slice(0, CONSTRUIDO.length / 2)).ok).toBe(false);
    expect(lerIcal(cal(...evento("DTSTART;VALUE=DATE:20261210", "SUMMARY:Reserved"))).ok).toBe(false);
  });
});

describe("escreverIcal (calendário da Casa 23 para o Airbnb)", () => {
  const texto = escreverIcal(
    [
      { uid: "ocupacao-1", inicio: "2026-12-11", fim: "2026-12-15", tipo: "reserva" },
      { uid: "ocupacao-2", inicio: "2027-01-04", fim: "2027-01-05", tipo: "bloqueio" },
    ],
    new Date("2026-11-28T12:00:00Z"),
  );

  it("usa CRLF e datas de dia inteiro", () => {
    expect(texto.split("\r\n").every((l) => !l.includes("\n"))).toBe(true);
    expect(texto).toContain("DTSTART;VALUE=DATE:20261211\r\nDTEND;VALUE=DATE:20261215");
    expect(texto).toContain("DTSTAMP:20261128T120000Z");
  });

  it("lido de volta dá as mesmas datas", () => {
    const r = lerIcal(texto);
    expect(r.ok && r.eventos.map((e) => [e.uid, e.inicio, e.fim])).toEqual([
      ["ocupacao-1@casa23", "2026-12-11", "2026-12-15"],
      ["ocupacao-2@casa23", "2027-01-04", "2027-01-05"],
    ]);
  });

  it("só tem datas e um resumo genérico", () => {
    const propriedades = new Set(texto.split("\r\n").map((l) => l.split(/[:;]/)[0]));
    expect([...propriedades].sort()).toEqual(
      ["BEGIN", "CALSCALE", "DTEND", "DTSTAMP", "DTSTART", "END", "METHOD", "PRODID", "SUMMARY", "TRANSP", "UID", "VERSION", "X-WR-CALNAME", ""].sort(),
    );
  });
});

describe("segmentos", () => {
  it("junta noites seguidas em períodos [início, fim)", () => {
    expect(segmentos([])).toEqual([]);
    expect(segmentos(["2026-12-30", "2026-12-31", "2027-01-01", "2027-01-05"])).toEqual([
      { inicio: "2026-12-30", fim: "2027-01-02" },
      { inicio: "2027-01-05", fim: "2027-01-06" },
    ]);
  });
});

describe("anonimizarIcal", () => {
  it("retira a descrição (mesmo dobrada) e troca os UID, mantendo datas e resumos", () => {
    const a = anonimizarIcal(CONSTRUIDO);
    expect(a).not.toMatch(PADRAO_DADOS_PESSOAIS);
    expect(a).not.toContain("HMXXXXXXXX");
    expect(a).not.toContain("0000000000000000000000000000000a");
    const original = lerIcal(CONSTRUIDO);
    const anonimo = lerIcal(a);
    if (!original.ok || !anonimo.ok) throw new Error("devia ler");
    expect(anonimo.eventos.map(({ inicio, fim, tipo }) => ({ inicio, fim, tipo }))).toEqual(
      original.eventos.map(({ inicio, fim, tipo }) => ({ inicio, fim, tipo })),
    );
    expect(new Set(anonimo.eventos.map((e) => e.uid)).size).toBe(4);
    expect(anonimo.eventos.every((e) => e.uid.endsWith("@airbnb.com"))).toBe(true);
  });
});

// O ficheiro real (anonimizado) do anúncio, quando existir. A fase 5 só fecha com ele.
describe.skipIf(!existsSync(REAL))("calendário real do Airbnb (anonimizado)", () => {
  it("é lido sem erros e não tem dados pessoais", () => {
    const texto = readFileSync(REAL, "utf8");
    expect(texto).not.toMatch(PADRAO_DADOS_PESSOAIS);
    const r = lerIcal(texto);
    expect(r.ok).toBe(true);
    if (r.ok) for (const e of r.eventos) expect(e.fim > e.inicio).toBe(true);
  });
});
