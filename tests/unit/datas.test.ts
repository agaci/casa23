import { describe, expect, it } from "vitest";
import { diaEmLisboa, grelhaDoMes, mesSeguinte, somarDias } from "@/lib/datas";

describe("diaEmLisboa", () => {
  it("usa o fuso de Lisboa, não o UTC (Verão: UTC+1)", () => {
    // 23:30 UTC de 30 de Junho já é 1 de Julho em Lisboa.
    expect(diaEmLisboa(new Date("2026-06-30T23:30:00Z"))).toBe("2026-07-01");
  });

  it("no Inverno Lisboa coincide com UTC", () => {
    expect(diaEmLisboa(new Date("2026-12-31T23:30:00Z"))).toBe("2026-12-31");
  });

  it("à volta da mudança de hora de Outubro", () => {
    // 25/10/2026 às 01:00 UTC: em Lisboa os relógios recuam das 02:00 para a 01:00.
    expect(diaEmLisboa(new Date("2026-10-24T22:59:00Z"))).toBe("2026-10-24");
    expect(diaEmLisboa(new Date("2026-10-24T23:00:00Z"))).toBe("2026-10-25");
  });
});

describe("somarDias", () => {
  it("atravessa meses, anos e anos bissextos", () => {
    expect(somarDias("2026-12-31", 1)).toBe("2027-01-01");
    expect(somarDias("2028-02-28", 1)).toBe("2028-02-29");
    expect(somarDias("2026-03-01", -1)).toBe("2026-02-28");
  });

  it("não é afectada pelas mudanças de hora", () => {
    expect(somarDias("2026-03-28", 2)).toBe("2026-03-30");
    expect(somarDias("2026-10-24", 2)).toBe("2026-10-26");
  });
});

describe("grelhaDoMes", () => {
  it("começa à segunda-feira: Dezembro de 2026 começa numa terça", () => {
    const g = grelhaDoMes({ ano: 2026, mes: 12 });
    expect(g[0]).toEqual([null, "2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06"]);
    expect(g.flat().filter(Boolean)).toHaveLength(31);
    expect(g.every((s) => s.length === 7)).toBe(true);
  });

  it("Fevereiro de 2027 começa numa segunda e tem 28 dias (4 semanas)", () => {
    const g = grelhaDoMes({ ano: 2027, mes: 2 });
    expect(g).toHaveLength(4);
    expect(g[0]![0]).toBe("2027-02-01");
  });

  it("mesSeguinte passa de Dezembro para Janeiro", () => {
    expect(mesSeguinte({ ano: 2026, mes: 12 })).toEqual({ ano: 2027, mes: 1 });
  });
});
