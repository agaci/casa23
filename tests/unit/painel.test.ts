import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { noitesEReceitaDoMes } from "@/painel/dados";

describe("acções do painel", () => {
  it("todas começam por exigir a sessão do proprietário", () => {
    const fonte = readFileSync("src/app/admin/(painel)/accoes.ts", "utf8");
    expect(fonte.startsWith('"use server";')).toBe(true);
    const funcoes = [...fonte.matchAll(/export async function (\w+)\([^)]*\)[^{]*\{\n([^\n]*)/g)];
    expect(funcoes.length).toBeGreaterThan(15);
    const semVerificacao = funcoes.filter(([, , primeira]) => primeira!.trim() !== "await exigirProprietario();").map(([, nome]) => nome);
    expect(semVerificacao).toEqual([]);
    // Nada exportado que não seja uma acção protegida.
    expect(fonte.match(/^export (const|let|var|function) /gm) ?? []).toEqual([]);
  });

  it("as páginas do painel verificam a sessão antes de ler dados", () => {
    for (const pagina of [
      "page.tsx",
      "calendario/page.tsx",
      "reservas/page.tsx",
      "reservas/[id]/page.tsx",
      "reservas/nova/page.tsx",
      "precos/page.tsx",
      "definicoes/page.tsx",
      "definicoes/emails/page.tsx",
    ]) {
      const fonte = readFileSync(`src/app/admin/(painel)/${pagina}`, "utf8");
      expect(fonte, pagina).toContain("await exigirProprietario();");
    }
  });
});

describe("noites e receita do mês (proporcional às noites)", () => {
  const dez = { ano: 2026, mes: 12 };

  it("reserva inteira no mês", () => {
    expect(noitesEReceitaDoMes([{ entrada: "2026-12-11", saida: "2026-12-13", totalCent: 22500 }], dez)).toEqual({
      noites: 2,
      receitaCent: 22500,
      semValor: 0,
    });
  });

  it("estadia que atravessa o mês reparte-se pelas noites", () => {
    // 30 Nov → 2 Dez: 1 noite em Novembro, 1 em Dezembro.
    const lista = [{ entrada: "2026-11-30", saida: "2026-12-02", totalCent: 20001 }];
    const nov = noitesEReceitaDoMes(lista, { ano: 2026, mes: 11 });
    const dezembro = noitesEReceitaDoMes(lista, dez);
    expect(nov.noites + dezembro.noites).toBe(2);
    expect(dezembro.receitaCent).toBe(10001); // arredondado, em cêntimos inteiros
  });

  it("reservas sem valor contam as noites e ficam assinaladas", () => {
    expect(noitesEReceitaDoMes([{ entrada: "2026-12-04", saida: "2026-12-07", totalCent: null }], dez)).toEqual({
      noites: 3,
      receitaCent: 0,
      semValor: 1,
    });
  });

  it("fora do mês não conta", () => {
    expect(noitesEReceitaDoMes([{ entrada: "2027-01-02", saida: "2027-01-05", totalCent: 30000 }], dez).noites).toBe(0);
  });
});

describe("datas no painel (formato da maqueta)", async () => {
  const { diaCurto, intervalo, instante } = await import("@/components/painel/formato");
  it("sex, 4 dez · 11 – 13 dez · 30 nov – 2 dez · hora de Lisboa", () => {
    expect(diaCurto("2026-12-04")).toBe("sex, 4 dez");
    expect(intervalo("2026-12-11", "2026-12-13")).toBe("11 – 13 dez");
    expect(intervalo("2026-11-30", "2026-12-02")).toBe("30 nov – 2 dez");
    expect(instante(new Date("2026-11-28T23:40:00Z"))).toBe("sáb, 28 nov, 23:40");
    expect(instante(new Date("2027-07-03T22:30:00Z"))).toBe("sáb, 3 jul, 23:30"); // Verão: UTC+1
    expect(instante(new Date("2027-07-03T23:30:00Z"))).toBe("dom, 4 jul, 00:30"); // já é domingo em Lisboa
  });
});
