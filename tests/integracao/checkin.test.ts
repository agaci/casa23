import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { apagarCheckinsVencidos, estadoCheckin, gerarDat, guardarCheckin, lerCheckin, marcarComunicado, pendentesSiba } from "@/checkin/bd";
import type { HospedeGuardado } from "@/checkin/dados";
import { checkins, definicoes, emails, historico, reservas } from "@/db/schema";
import type { Transporte } from "@/emails/envio";
import { montarEmail } from "@/emails/modelos";
import { criarReserva, transitarReserva, type PedidoReserva } from "@/motor/reservas";
import { correrTarefas } from "@/tarefas/correr";
import { ligarBdTestes, limpar } from "./bd-testes";

const { bd, fechar } = ligarBdTestes();
afterAll(fechar);
beforeEach(async () => {
  await limpar(bd);
  await bd.update(definicoes).set({ emailProprietario: "dono@example.com" });
});

const AGORA = new Date("2026-11-28T12:00:00Z");
const noDia = (dia: string, hora = "10:00") => new Date(`${dia}T${hora}:00Z`);

const estrangeiro: HospedeGuardado = {
  portugues: false,
  nacionalidade: "D",
  apelido: "MULLER",
  nome: "ANNA",
  dataNascimento: "1985-02-03",
  localNascimento: "",
  tipoDocumento: "P",
  numeroDocumento: "C01X00T47",
  paisEmissor: "D",
  paisResidencia: "D",
  localResidencia: "BERLIN",
};

async function reservaPaga(entrada = "2026-12-11", saida = "2026-12-14", extra: Partial<PedidoReserva> = {}) {
  const r = await criarReserva(
    bd,
    { entrada, saida, hospedes: 2, hospede: { nome: "Anna", email: "anna@example.com" }, idioma: "en", origem: "manual", pagaManual: { meio: "transferencia" }, ...extra },
    AGORA,
  );
  if (!r.ok) throw new Error(r.erro);
  return r.reserva;
}

describe("check-in online", () => {
  it("só com a reserva confirmada e paga, com o número certo de hóspedes", async () => {
    const pendente = await criarReserva(bd, { entrada: "2026-12-20", saida: "2026-12-22", hospedes: 2, hospede: { nome: "X" }, idioma: "pt", origem: "site" }, AGORA);
    if (!pendente.ok) throw new Error();
    expect(await guardarCheckin(bd, pendente.reserva.id, [estrangeiro, { portugues: true }], AGORA)).toEqual({ ok: false, erro: "nao_disponivel" });

    const r = await reservaPaga();
    expect(await guardarCheckin(bd, r.id, [estrangeiro], AGORA)).toEqual({ ok: false, erro: "numero_hospedes" });
    expect(await guardarCheckin(bd, r.id, [estrangeiro, { portugues: true }], AGORA)).toEqual({ ok: true });
    expect(await estadoCheckin(bd, r.id)).toEqual({ feito: true, fechado: false, estrangeiros: 1, portugueses: 1 });
  });

  it("os dados ficam cifrados na base de dados; ler no painel decifra e fica no histórico", async () => {
    const r = await reservaPaga();
    await guardarCheckin(bd, r.id, [estrangeiro, { portugues: true }], AGORA);
    const [linha] = await bd.select().from(checkins).where(eq(checkins.reservaId, r.id));
    expect(linha!.dados).toMatch(/^v1\./);
    for (const dado of ["MULLER", "C01X00T47", "1985", "BERLIN"]) expect(linha!.dados).not.toContain(dado);
    // Copiado para outra reserva, não se decifra.
    const outra = await reservaPaga("2027-01-10", "2027-01-12");
    await bd.insert(checkins).values({ reservaId: outra.id, dados: linha!.dados, estrangeiros: 1, portugueses: 1, preenchidoEm: AGORA });
    await expect(lerCheckin(bd, outra.id)).rejects.toThrow();

    const lido = await lerCheckin(bd, r.id, AGORA);
    expect(lido!.hospedes).toEqual([estrangeiro, { portugues: true }]);
    const eventos = (await bd.select().from(historico).where(eq(historico.reservaId, r.id))).map((h) => h.evento);
    expect(eventos).toContain("checkin");
    expect(eventos).toContain("checkin_consultado");
  });

  it("só portugueses: não se guarda nenhum dado pessoal", async () => {
    const r = await reservaPaga();
    await guardarCheckin(bd, r.id, [{ portugues: true }, { portugues: true }], AGORA);
    const [linha] = await bd.select().from(checkins).where(eq(checkins.reservaId, r.id));
    expect(linha).toMatchObject({ dados: null, estrangeiros: 0, portugueses: 2 });
    expect(await pendentesSiba(bd, noDia("2026-12-11"))).toEqual([]);
  });

  it("corrigir é possível até a entrada ser comunicada", async () => {
    const r = await reservaPaga();
    await guardarCheckin(bd, r.id, [estrangeiro, { portugues: true }], AGORA);
    expect(await guardarCheckin(bd, r.id, [estrangeiro, estrangeiro], AGORA)).toEqual({ ok: true });
    expect(await marcarComunicado(bd, r.id, "entrada", AGORA)).toEqual({ ok: false, erro: "antes_do_dia" });
    expect(await marcarComunicado(bd, r.id, "saida", noDia("2026-12-14"))).toEqual({ ok: false, erro: "falta_entrada" });
    expect(await marcarComunicado(bd, r.id, "entrada", noDia("2026-12-11"))).toEqual({ ok: true });
    expect(await guardarCheckin(bd, r.id, [estrangeiro, { portugues: true }], noDia("2026-12-11"))).toEqual({ ok: false, erro: "fechado" });
    expect((await estadoCheckin(bd, r.id)).fechado).toBe(true);
  });
});

describe("prazos do SIBA (Hoje)", () => {
  it("sem check-in, entrada por comunicar e saída por comunicar, com prazo em dias úteis", async () => {
    const r = await reservaPaga("2026-12-04", "2026-12-07"); // entra numa sexta; 8 de Dezembro é feriado
    expect(await pendentesSiba(bd, noDia("2026-12-03"))).toEqual([]);
    expect(await pendentesSiba(bd, noDia("2026-12-04"))).toMatchObject([{ codigo: r.codigo, tipo: "sem_checkin", prazo: "2026-12-10" }]);

    await guardarCheckin(bd, r.id, [estrangeiro, { portugues: true }], noDia("2026-12-01"));
    expect(await pendentesSiba(bd, noDia("2026-12-04"))).toMatchObject([{ tipo: "entrada", prazo: "2026-12-10" }]);
    await marcarComunicado(bd, r.id, "entrada", noDia("2026-12-04"));
    expect(await pendentesSiba(bd, noDia("2026-12-05"))).toEqual([]);
    // Saída a 7 (segunda): prazo 7 + 3 dias úteis, sem o dia 8 → 11.
    expect(await pendentesSiba(bd, noDia("2026-12-07"))).toMatchObject([{ tipo: "saida", prazo: "2026-12-11" }]);
    await marcarComunicado(bd, r.id, "saida", noDia("2026-12-07"));
    expect(await pendentesSiba(bd, noDia("2026-12-07"))).toEqual([]);
  });

  it("o feriado municipal conta", async () => {
    await bd.update(definicoes).set({ feriadoMunicipal: "12-09" });
    await reservaPaga("2026-12-04", "2026-12-07");
    expect((await pendentesSiba(bd, noDia("2026-12-04")))[0]!.prazo).toBe("2026-12-11");
  });
});

describe("eliminação automática", () => {
  it("N dias depois de comunicada a saída; logo, se a reserva for cancelada; e no limite sem comunicar", async () => {
    const comunicada = await reservaPaga("2026-12-04", "2026-12-07");
    await guardarCheckin(bd, comunicada.id, [estrangeiro, { portugues: true }], AGORA);
    await marcarComunicado(bd, comunicada.id, "entrada", noDia("2026-12-04"));
    await marcarComunicado(bd, comunicada.id, "saida", noDia("2026-12-07"));

    const cancelada = await reservaPaga("2026-12-20", "2026-12-22");
    await guardarCheckin(bd, cancelada.id, [estrangeiro, estrangeiro], AGORA);

    const esquecida = await reservaPaga("2027-01-04", "2027-01-06");
    await guardarCheckin(bd, esquecida.id, [estrangeiro, estrangeiro], AGORA);

    expect(await apagarCheckinsVencidos(bd, noDia("2026-12-13"))).toBe(0);
    await transitarReserva(bd, cancelada.id, "cancelada", noDia("2026-12-13"));
    expect(await apagarCheckinsVencidos(bd, noDia("2026-12-13", "11:00"))).toBe(1);
    // 7 dias (p) depois de comunicada a saída.
    expect(await apagarCheckinsVencidos(bd, noDia("2026-12-14", "11:00"))).toBe(1);
    // 30 dias (p) depois da saída, sem comunicar.
    expect(await apagarCheckinsVencidos(bd, noDia("2027-02-04"))).toBe(0);
    expect(await apagarCheckinsVencidos(bd, noDia("2027-02-05"))).toBe(1);

    const linhas = await bd.select().from(checkins);
    expect(linhas.every((l) => l.dados === null && l.apagadoEm)).toBe(true);
    // A linha fica (contagens e datas), sem dados; e a correcção deixa de ser possível.
    expect(await lerCheckin(bd, comunicada.id)).toMatchObject({ hospedes: null, estrangeiros: 1 });
    expect(await apagarCheckinsVencidos(bd, noDia("2027-03-01"))).toBe(0);
  });
});

describe("ficheiro .DAT", () => {
  it("precisa dos dados da unidade, não sai antes do dia de entrada, e numera os ficheiros", async () => {
    const r = await reservaPaga();
    await guardarCheckin(bd, r.id, [estrangeiro, { portugues: true }], AGORA);
    expect(await gerarDat(bd, r.id, noDia("2026-12-11"))).toEqual({ ok: false, erro: "sem_unidade" });
    await bd.update(definicoes).set({
      sibaUnidade: { nif: "123456789", estabelecimento: 0, nome: "Casa 23", morada: "Rua de Teste, 23", localidade: "Mina de São Domingos", codigoPostal: "7750-171", telefone: "912345678", contacto: "Dono", email: "dono@example.com" },
    });
    expect(await gerarDat(bd, r.id, noDia("2026-12-10"))).toEqual({ ok: false, erro: "antes_do_dia" });
    const a = await gerarDat(bd, r.id, noDia("2026-12-11"));
    const b = await gerarDat(bd, r.id, noDia("2026-12-14"));
    if (!a.ok || !b.ok) throw new Error("devia gerar");
    expect(a.nome).toBe("1234567890000001.DAT");
    expect(b.nome).toBe("1234567890000002.DAT");
    // No dia de entrada, sem saída; no dia da saída, com as duas datas. Só o hóspede estrangeiro.
    expect(a.conteudo.toString("latin1")).toContain("|20261211||\r\n");
    expect(b.conteudo.toString("latin1")).toContain("|20261211|20261214|\r\n");
    expect(b.conteudo.toString("latin1").match(/^1\|/gm)).toHaveLength(1);
  });
});

describe("emails e tarefas", () => {
  it("o email de pagamento convida para o check-in; o de chegada só lembra se faltar", async () => {
    const r = await reservaPaga();
    const base = {
      codigo: r.codigo,
      entrada: "2026-12-11",
      saida: "2026-12-14",
      hospedes: 2,
      totalCent: 30000,
      prazo: null,
      idioma: "en" as const,
      condicoes: null,
      linhasPreco: null,
      hospede: { nome: "Anna", email: null, telemovel: null, pais: null },
      mensagem: null,
      pagamento: { iban: null, mbway: null },
      chegada: { morada: "Rua", indicacoes: null, mapaUrl: null },
      ligacao: "https://exemplo/r",
    };
    expect(montarEmail("pagamento_recebido", { ...base, checkinFeito: false }).texto).toContain("Online check-in");
    expect(montarEmail("chegada", { ...base, checkinFeito: true }).texto).not.toContain("Online check-in");
  });

  it("a tarefa avisa o proprietário uma vez no dia de entrada e apaga os dados vencidos", async () => {
    const transporte: Transporte = { nome: "teste", enviar: async () => "ok" };
    const r = await reservaPaga("2026-12-04", "2026-12-07");
    await guardarCheckin(bd, r.id, [estrangeiro, { portugues: true }], AGORA);
    await correrTarefas(bd, { agora: noDia("2026-12-04"), transporte });
    await correrTarefas(bd, { agora: noDia("2026-12-04", "10:05"), transporte });
    const avisos = await bd.select().from(emails).where(eq(emails.tipo, "prop_siba"));
    expect(avisos).toHaveLength(1);
    expect(avisos[0]!.estado).toBe("enviado");

    await marcarComunicado(bd, r.id, "entrada", noDia("2026-12-04"));
    await marcarComunicado(bd, r.id, "saida", noDia("2026-12-07"));
    expect(await correrTarefas(bd, { agora: noDia("2026-12-15"), transporte })).toMatchObject({ checkinsApagados: 1 });
    const [estado] = await bd.select({ estado: reservas.estado }).from(reservas).where(eq(reservas.id, r.id));
    expect(estado!.estado).toBe("concluida");
  });
});
