import { describe, expect, it } from "vitest";
import { instanteEmLisboa, noitesEntre, somarMeses } from "@/lib/datas";
import { estadiaLivre, noitesOcupadas, podeEntrar, saidaMaxima } from "@/motor/disponibilidade";
import { ESTADOS, estadoInicial, ocupacaoActiva, podeTransitar, type EstadoReserva } from "@/motor/estados";
import { reembolsoTotalAte } from "@/motor/prazos";
import { calcularOrcamento, estadiaMinimaPara, precoDaNoite, precoDesde, type Tarifario } from "@/motor/precos";
import { validarEstadia } from "@/motor/regras";
import { hashToken, tokenDaReserva } from "@/motor/token";

// Valores de teste (não são os preços da casa).
const tarifario: Tarifario = {
  precoBaseCent: 9500,
  precoFimDeSemanaCent: 11000,
  limpezaCent: 3500,
  estadiaMinima: 2,
  epocas: [
    { nome: "Verão", inicio: "2027-06-01", fim: "2027-09-16", precoNoiteCent: 12000, estadiaMinima: 3 },
    { nome: "Fim de ano", inicio: "2026-12-26", fim: "2027-01-03", precoNoiteCent: 13000, estadiaMinima: null },
  ],
  diasEspeciais: new Map([
    ["2026-12-24", 10000],
    ["2026-12-25", 10000],
    ["2026-12-31", 15000],
  ]),
};
const semPrecos: Tarifario = { ...tarifario, precoBaseCent: null };

describe("preço de cada noite (prioridade: dia especial > época > sexta/sábado > base)", () => {
  it.each([
    ["2026-12-07", 9500, "segunda: base"],
    ["2026-12-11", 11000, "sexta: fim-de-semana"],
    ["2026-12-12", 11000, "sábado: fim-de-semana"],
    ["2026-12-13", 9500, "domingo: base (a noite de domingo não é fim-de-semana)"],
    ["2027-06-04", 12000, "sexta em época: a época prevalece"],
    ["2026-12-25", 10000, "dia especial"],
    ["2026-12-31", 15000, "dia especial dentro de época: o dia especial prevalece"],
    ["2027-09-15", 12000, "última noite da época (datas incluídas)"],
    ["2027-09-16", 9500, "dia a seguir à época"],
    ["2027-05-31", 9500, "dia antes da época"],
  ])("%s → %i (%s)", (noite, esperado) => {
    expect(precoDaNoite(noite, tarifario)).toBe(esperado);
  });

  it("sem preço de fim-de-semana, sexta e sábado usam a base", () => {
    expect(precoDaNoite("2026-12-11", { ...tarifario, precoFimDeSemanaCent: null })).toBe(9500);
  });

  it("sem preço base não há preços (o site não aceita reservas)", () => {
    expect(precoDaNoite("2026-12-07", semPrecos)).toBeNull();
    expect(calcularOrcamento("2026-12-07", "2026-12-09", semPrecos)).toBeNull();
  });
});

describe("orçamento da estadia", () => {
  it("duas noites a meio da semana mais limpeza", () => {
    const o = calcularOrcamento("2026-12-07", "2026-12-09", tarifario)!;
    expect(o.noites).toBe(2);
    expect(o.linhas).toEqual([
      { tipo: "noites", noites: 2, precoNoiteCent: 9500, totalCent: 19000 },
      { tipo: "limpeza", totalCent: 3500 },
    ]);
    expect(o.totalCent).toBe(22500);
  });

  it("uma linha por grupo de noites com o mesmo preço", () => {
    // Qui 10 (base), Sex 11 e Sáb 12 (fim-de-semana), Dom 13 (base).
    const o = calcularOrcamento("2026-12-10", "2026-12-14", tarifario)!;
    expect(o.linhas).toEqual([
      { tipo: "noites", noites: 2, precoNoiteCent: 9500, totalCent: 19000 },
      { tipo: "noites", noites: 2, precoNoiteCent: 11000, totalCent: 22000 },
      { tipo: "limpeza", totalCent: 3500 },
    ]);
    expect(o.totalCent).toBe(44500);
  });

  it("entra numa época a meio da estadia", () => {
    const o = calcularOrcamento("2027-05-30", "2027-06-02", tarifario)!;
    expect(o.linhas.filter((l) => l.tipo === "noites")).toEqual([
      { tipo: "noites", noites: 2, precoNoiteCent: 9500, totalCent: 19000 },
      { tipo: "noites", noites: 1, precoNoiteCent: 12000, totalCent: 12000 },
    ]);
  });

  it("Natal e passagem de ano: dias especiais, época que atravessa o ano", () => {
    const o = calcularOrcamento("2026-12-23", "2027-01-02", tarifario)!;
    expect(o.noites).toBe(10);
    const noitesTotal = o.linhas.filter((l) => l.tipo === "noites").reduce((s, l) => s + l.totalCent, 0);
    // 23 (qua, base) + 24 e 25 (especiais) + 26..30 (época, 5 noites) + 31 (especial) + 1 Jan (época)
    expect(noitesTotal).toBe(9500 + 2 * 10000 + 5 * 13000 + 15000 + 13000);
  });

  it("sem limpeza definida, não aparece linha de limpeza", () => {
    const o = calcularOrcamento("2026-12-07", "2026-12-09", { ...tarifario, limpezaCent: 0 })!;
    expect(o.linhas.map((l) => l.tipo)).toEqual(["noites"]);
    expect(o.totalCent).toBe(19000);
  });

  it("mudança de hora não altera o número de noites (Março e Outubro)", () => {
    expect(calcularOrcamento("2027-03-27", "2027-03-29", tarifario)!.noites).toBe(2);
    expect(calcularOrcamento("2026-10-24", "2026-10-26", tarifario)!.noites).toBe(2);
    expect(noitesEntre("2027-03-27", "2027-03-29")).toBe(2);
  });

  it("ano bissexto", () => {
    expect(calcularOrcamento("2028-02-28", "2028-03-01", tarifario)!.noites).toBe(2);
  });

  it("dinheiro sempre em cêntimos inteiros", () => {
    const o = calcularOrcamento("2026-12-20", "2027-01-05", tarifario)!;
    expect(o.linhas.every((l) => Number.isInteger(l.totalCent))).toBe(true);
    expect(Number.isInteger(o.totalCent)).toBe(true);
  });
});

describe("estadia mínima e preço desde", () => {
  it("mínimo da época aplicado pela data de entrada", () => {
    expect(estadiaMinimaPara("2027-06-01", tarifario)).toBe(3);
    expect(estadiaMinimaPara("2027-05-31", tarifario)).toBe(2); // entra antes da época
    expect(estadiaMinimaPara("2026-12-28", tarifario)).toBe(2); // época sem mínimo próprio
  });

  it("preço desde: a noite mais barata no intervalo, com épocas e dias especiais", () => {
    expect(precoDesde("2026-12-26", "2027-01-03", tarifario)).toBe(13000);
    expect(precoDesde("2026-11-29", "2027-11-29", tarifario)).toBe(9500);
    expect(precoDesde("2026-11-29", "2027-11-29", { ...tarifario, diasEspeciais: new Map([["2027-02-02", 7000]]) })).toBe(7000);
    expect(precoDesde("2026-11-29", "2027-11-29", semPrecos)).toBeNull();
  });
});

describe("regras do pedido", () => {
  const limites = { hoje: "2026-11-28", antecedenciaDias: 1, horizonteMeses: 12 };
  const valida = (entrada: string, saida: string, hospedes = 2, origem: "site" | "manual" = "site") =>
    validarEstadia({ entrada, saida, hospedes }, origem, limites, tarifario);

  it("aceita um pedido normal", () => {
    expect(valida("2026-12-07", "2026-12-09")).toEqual([]);
  });

  it("antecedência de 1 dia: hoje não, amanhã sim", () => {
    expect(valida("2026-11-28", "2026-11-30")).toContain("antecedencia");
    expect(valida("2026-11-29", "2026-12-01")).toEqual([]);
  });

  it("entrada até 12 meses", () => {
    expect(valida("2027-11-28", "2027-11-30")).toEqual([]);
    expect(valida("2027-11-29", "2027-12-01")).toContain("horizonte");
  });

  it("estadia mínima (geral e da época)", () => {
    expect(valida("2026-12-07", "2026-12-08")).toContain("estadia_minima");
    expect(valida("2027-06-07", "2027-06-09")).toContain("estadia_minima");
    expect(valida("2027-06-07", "2027-06-10")).toEqual([]);
  });

  it("lotação: 4 no site; 5 e 6 só em reserva manual", () => {
    expect(valida("2026-12-07", "2026-12-09", 4)).toEqual([]);
    expect(valida("2026-12-07", "2026-12-09", 5)).toContain("hospedes");
    expect(valida("2026-12-07", "2026-12-09", 0)).toContain("hospedes");
    expect(valida("2026-12-07", "2026-12-09", 6, "manual")).toEqual([]);
    expect(valida("2026-12-07", "2026-12-09", 7, "manual")).toContain("hospedes");
  });

  it("datas inválidas e saída antes da entrada", () => {
    expect(valida("2027-02-30", "2027-03-02")).toEqual(["datas_invalidas"]);
    expect(valida("2026-12-09", "2026-12-09")).toEqual(["saida_antes_entrada"]);
  });

  it("sem preços, o site recusa", () => {
    expect(validarEstadia({ entrada: "2026-12-07", saida: "2026-12-09", hospedes: 2 }, "site", limites, semPrecos)).toContain(
      "sem_precos",
    );
  });

  it("12 meses a partir de 31 de Janeiro acabam no fim de Fevereiro", () => {
    expect(somarMeses("2027-01-31", 1)).toBe("2027-02-28");
    expect(somarMeses("2027-01-31", 13)).toBe("2028-02-29");
  });
});

describe("disponibilidade", () => {
  const periodos = [
    { inicio: "2026-12-10", fim: "2026-12-13" },
    { inicio: "2026-12-13", fim: "2026-12-15" },
  ];
  const ocupadas = noitesOcupadas(periodos, "2026-12-01", "2027-01-01");

  it("noites ocupadas: de entrada até à véspera da saída", () => {
    expect([...ocupadas].sort()).toEqual(["2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13", "2026-12-14"]);
  });

  it("o dia de saída de uma estadia serve de entrada a outra", () => {
    expect(estadiaLivre("2026-12-15", "2026-12-17", ocupadas)).toBe(true);
    expect(estadiaLivre("2026-12-08", "2026-12-10", ocupadas)).toBe(true);
    expect(estadiaLivre("2026-12-08", "2026-12-11", ocupadas)).toBe(false);
  });

  it("não se pode entrar num dia sem espaço para a estadia mínima", () => {
    expect(podeEntrar("2026-12-08", 2, ocupadas)).toBe(true);
    expect(podeEntrar("2026-12-09", 2, ocupadas)).toBe(false);
    expect(podeEntrar("2026-12-09", 1, ocupadas)).toBe(true);
  });

  it("saída máxima: até à primeira noite ocupada", () => {
    expect(saidaMaxima("2026-12-05", ocupadas, "2027-12-31")).toBe("2026-12-10");
    expect(saidaMaxima("2026-12-15", ocupadas, "2026-12-31")).toBe("2026-12-31");
  });
});

describe("prazos em hora de Lisboa", () => {
  it("reembolso total até às 23:59:59 do dia limite (Inverno, UTC+0)", () => {
    expect(reembolsoTotalAte("2026-12-11", 7).toISOString()).toBe("2026-12-04T23:59:59.000Z");
  });

  it("no Verão (UTC+1)", () => {
    expect(reembolsoTotalAte("2027-07-10", 7).toISOString()).toBe("2027-07-03T22:59:59.000Z");
  });

  it("logo a seguir à mudança de hora de Março", () => {
    // 28/03/2027: os relógios avançam à 01:00 UTC. O fim desse dia já é UTC+1.
    expect(reembolsoTotalAte("2027-04-04", 7).toISOString()).toBe("2027-03-28T22:59:59.000Z");
    expect(instanteEmLisboa("2027-03-28", "00:00:00").toISOString()).toBe("2027-03-28T00:00:00.000Z");
  });
});

describe("estados", () => {
  const permitidas: [EstadoReserva, EstadoReserva][] = [
    ["pendente", "confirmada"],
    ["pendente", "recusada"],
    ["pendente", "expirada"],
    ["pendente", "cancelada"],
    ["em_pagamento", "confirmada"],
    ["em_pagamento", "expirada"],
    ["confirmada", "concluida"],
    ["confirmada", "cancelada"],
  ];

  it("só as transições da tabela são permitidas", () => {
    for (const de of ESTADOS) {
      for (const para of ESTADOS) {
        const esperado = permitidas.some(([a, b]) => a === de && b === para);
        expect(podeTransitar(de, para), `${de} → ${para}`).toBe(esperado);
      }
    }
  });

  it("pendente, em pagamento e confirmada retêm as datas; recusada, expirada e cancelada libertam-nas", () => {
    expect(ESTADOS.filter((e) => !ocupacaoActiva(e))).toEqual(["recusada", "expirada", "cancelada"]);
  });

  it("estado inicial por modalidade", () => {
    expect(estadoInicial("site", "A")).toEqual({ estado: "pendente", prazo: "resposta" });
    expect(estadoInicial("site", "B")).toEqual({ estado: "em_pagamento", prazo: "pagamento_online" });
    expect(estadoInicial("site", "C")).toEqual({ estado: "confirmada", prazo: "pagamento" });
    expect(estadoInicial("manual", "A")).toEqual({ estado: "confirmada", prazo: null });
  });
});

describe("token da reserva", () => {
  const segredo = "s".repeat(40);
  it("256 bits, derivado do identificador com a chave do servidor; só a impressão é guardada", () => {
    const t = tokenDaReserva("a1b2", segredo);
    expect(Buffer.from(t, "base64url").length * 8).toBe(256);
    expect(tokenDaReserva("a1b2", segredo)).toBe(t); // recriável para cada email
    expect(tokenDaReserva("a1b3", segredo)).not.toBe(t);
    expect(tokenDaReserva("a1b2", "z".repeat(40))).not.toBe(t); // outra chave, outro token
    expect(hashToken(t)).toMatch(/^[0-9a-f]{64}$/);
  });
});
