import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { definicoes, emails, ocupacoes, reservas } from "@/db/schema";
import {
  criarBloqueio,
  criarReserva,
  prolongarPrazo,
  registarPagamento,
  registarReembolso,
  reenviarEmail,
  removerBloqueio,
  transitarReserva,
  type PedidoReserva,
} from "@/motor/reservas";
import { libertarExpiradasSeHouver } from "@/motor/bd";
import { calendarioMes, resumoHoje } from "@/painel/dados";
import { ligarBdTestes, limpar } from "./bd-testes";

const { bd, fechar } = ligarBdTestes();
afterAll(fechar);
beforeEach(async () => {
  await limpar(bd);
  await bd.update(definicoes).set({ emailProprietario: "dono@example.com" });
});

const AGORA = new Date("2026-11-28T12:00:00Z");
const horas = (h: number) => new Date(AGORA.getTime() + h * 3_600_000);
const pedido = (extra: Partial<PedidoReserva> = {}): PedidoReserva => ({
  entrada: "2026-12-11",
  saida: "2026-12-13",
  hospedes: 2,
  hospede: { nome: "Ana", email: "ana@example.com" },
  idioma: "pt",
  origem: "site",
  ...extra,
});
async function criar(extra: Partial<PedidoReserva> = {}) {
  const r = await criarReserva(bd, pedido(extra), AGORA);
  if (!r.ok) throw new Error(r.erro);
  return r.reserva;
}

describe("operações do painel", () => {
  it("prolongar o prazo de um pedido soma 24 h ao prazo em curso", async () => {
    const r = await criar();
    const res = await prolongarPrazo(bd, r.id, 24, horas(1));
    expect(res.ok && res.prazo.toISOString()).toBe(horas(48).toISOString());
  });

  it("prolongar não se aplica a reservas pagas", async () => {
    const r = await criar();
    await transitarReserva(bd, r.id, "confirmada", AGORA);
    await registarPagamento(bd, r.id, { meio: "mbway" }, AGORA);
    expect(await prolongarPrazo(bd, r.id, 24, AGORA)).toEqual({ ok: false, erro: "sem_prazo" });
  });

  it("reembolso parcial e depois total", async () => {
    const r = await criar();
    expect(await registarReembolso(bd, r.id, { valorCent: 1000, meio: "transferencia" })).toEqual({ ok: false, erro: "nada_pago" });
    await transitarReserva(bd, r.id, "confirmada", AGORA);
    await registarPagamento(bd, r.id, { meio: "transferencia" }, AGORA);
    await registarReembolso(bd, r.id, { valorCent: 5000, meio: "transferencia" });
    let [g] = await bd.select().from(reservas).where(eq(reservas.id, r.id));
    expect(g!.estadoPagamento).toBe("reembolso_parcial");
    expect(await registarReembolso(bd, r.id, { valorCent: 999999, meio: "transferencia" })).toEqual({ ok: false, erro: "valor_invalido" });
    await registarReembolso(bd, r.id, { valorCent: r.totalCent! - 5000, meio: "transferencia" });
    [g] = await bd.select().from(reservas).where(eq(reservas.id, r.id));
    expect(g!.estadoPagamento).toBe("reembolsado");
  });

  it("reenviar um email volta a pô-lo na fila", async () => {
    const r = await criar();
    await bd.update(emails).set({ estado: "enviado" });
    await reenviarEmail(bd, r.id, "pedido_recebido", AGORA);
    const lista = await bd.select().from(emails).where(eq(emails.tipo, "pedido_recebido"));
    expect(lista).toHaveLength(1);
    expect(lista[0]!.estado).toBe("pendente");
  });

  it("reserva manual paga, sem email ao hóspede por omissão", async () => {
    const r = await criar({ origem: "manual", hospedes: 6, pagaManual: { meio: "numerario" }, totalManualCent: 40000 });
    const [g] = await bd.select().from(reservas).where(eq(reservas.id, r.id));
    expect(g).toMatchObject({ estado: "confirmada", estadoPagamento: "pago", hospedes: 6, totalCent: 40000 });
    expect(await bd.select().from(emails)).toHaveLength(0);
    const comAviso = await criar({ origem: "manual", entrada: "2026-12-20", saida: "2026-12-22", notificarHospede: true });
    const lista = await bd.select().from(emails).where(eq(emails.reservaId, comAviso.id));
    expect(lista.map((e) => e.tipo)).toEqual(["reserva_confirmada"]);
  });

  it("o aviso 'actualizar o Airbnb' acende quando as datas ocupadas mudam", async () => {
    await bd.update(definicoes).set({ airbnbPorActualizar: false });
    const b = await criarBloqueio(bd, { entrada: "2026-12-20", saida: "2026-12-22" });
    let [d] = await bd.select().from(definicoes);
    expect(d!.airbnbPorActualizar).toBe(true);
    await bd.update(definicoes).set({ airbnbPorActualizar: false });
    if (b.ok) await removerBloqueio(bd, b.id);
    [d] = await bd.select().from(definicoes);
    expect(d!.airbnbPorActualizar).toBe(true);
    expect(await bd.select().from(ocupacoes)).toHaveLength(0);
  });
});

describe("dados do painel", () => {
  it("Hoje: pedidos por responder, pagamentos em atraso e agenda", async () => {
    const pendente = await criar();
    const atrasada = await criar({ entrada: "2026-12-15", saida: "2026-12-17" });
    await transitarReserva(bd, atrasada.id, "confirmada", AGORA);
    const cedo = await resumoHoje(bd, "2026-11-28", horas(1));
    expect(cedo.pedidos.map((p) => p.id)).toEqual([pendente.id]);
    expect(cedo.agenda.some((a) => a.reservaId === pendente.id && a.tipo === "entrada")).toBe(true);
    // Três dias depois: o pedido expirou (libertado ao abrir o Hoje) e o pagamento está em atraso.
    await libertarExpiradasSeHouver(bd, horas(24 * 3));
    const r = await resumoHoje(bd, "2026-12-01", horas(24 * 3));
    expect(r.pedidos).toEqual([]);
    expect(r.atrasados.map((p) => p.id)).toEqual([atrasada.id]);
    expect(r.agenda.filter((a) => a.tipo === "limpeza").map((a) => a.dia)).toContain("2026-12-17");
  });

  it("calendário do mês: tipos por noite e limpezas no dia de saída", async () => {
    await criar();
    await criarBloqueio(bd, { entrada: "2026-12-20", saida: "2026-12-22" });
    const c = await calendarioMes(bd, { ano: 2026, mes: 12 });
    expect(c.dias["2026-12-11"]?.tipo).toBe("pendente");
    expect(c.dias["2026-12-13"]).toBeUndefined();
    expect(c.dias["2026-12-20"]?.tipo).toBe("bloqueio");
    expect(c.limpezas).toEqual(["2026-12-13"]);
  });
});
