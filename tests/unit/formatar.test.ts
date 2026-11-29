import { describe, expect, it } from "vitest";
import { diasDaSemana, formatarEuros, formatarHora, nomeDoMes } from "@/lib/formatar";

describe("formatarHora", () => {
  it.each([
    ["pt", "16:00", "16h"],
    ["pt", "11:30", "11h30"],
    ["en", "16:00", "4 pm"],
    ["en", "11:00", "11 am"],
    ["en", "00:00", "12 am"],
    ["es", "16:00", "16:00"],
  ] as const)("%s %s → %s", (locale, hora, esperado) => {
    expect(formatarHora(locale, hora)).toBe(esperado);
  });
});

describe("formatarEuros", () => {
  it("cêntimos inteiros, sem casas decimais quando o valor é redondo", () => {
    expect(formatarEuros("pt", 9500)).toMatch(/^95\s?€$/);
    expect(formatarEuros("pt", 9550)).toMatch(/^95,50\s?€$/);
    expect(formatarEuros("en", 9500)).toBe("€95");
  });

  it("recusa valores que não são cêntimos inteiros", () => {
    expect(() => formatarEuros("pt", 95.5)).toThrow();
  });
});

describe("calendário", () => {
  it("dias da semana a começar à segunda, como na maqueta (S T Q Q S S D)", () => {
    expect(diasDaSemana("pt").map((d) => d.curto)).toEqual(["S", "T", "Q", "Q", "S", "S", "D"]);
    expect(diasDaSemana("en").map((d) => d.curto)).toEqual(["M", "T", "W", "T", "F", "S", "S"]);
    expect(diasDaSemana("es").map((d) => d.curto)).toEqual(["L", "M", "X", "J", "V", "S", "D"]);
  });

  it("nome do mês com maiúscula", () => {
    expect(nomeDoMes("pt", { ano: 2026, mes: 12 })).toBe("Dezembro de 2026");
    expect(nomeDoMes("en", { ano: 2026, mes: 12 })).toBe("December 2026");
    expect(nomeDoMes("es", { ano: 2026, mes: 12 })).toBe("Diciembre de 2026");
  });
});
