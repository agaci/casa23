import { and, eq, sql } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { definicoes, epocas, eventosAirbnb, ocupacoes, reservas } from "@/db/schema";
import { codigoErroPg, periodosOcupados, PG_SOBREPOSICAO } from "@/motor/bd";
import { criarBloqueio, criarReserva, transitarReserva, type PedidoReserva } from "@/motor/reservas";
import { hashToken } from "@/motor/token";
import { ligarBdTestes, limpar } from "./bd-testes";

const { bd, fechar } = ligarBdTestes();
afterAll(fechar);
beforeEach(() => limpar(bd));

// "Agora" fixo: 28/11/2026 ao meio-dia (hoje em Lisboa = 2026-11-28).
const AGORA = new Date("2026-11-28T12:00:00Z");
const horas = (h: number) => new Date(AGORA.getTime() + h * 3_600_000);

const pedido = (entrada: string, saida: string, extra: Partial<PedidoReserva> = {}): PedidoReserva => ({
  entrada,
  saida,
  hospedes: 2,
  hospede: { nome: "Hóspede de teste", email: "teste@example.com", pais: "PT" },
  idioma: "pt",
  origem: "site",
  ...extra,
});

async function ocupacoesActivas() {
  return bd.select().from(ocupacoes).where(eq(ocupacoes.activa, true));
}

describe("criar reserva", () => {
  it("modalidade A: pendente, prazo de 24 h, preço e condições gravados, token só como impressão", async () => {
    const r = await criarReserva(bd, pedido("2026-12-07", "2026-12-09"), AGORA);
    expect(r.ok && !r.repetida).toBe(true);
    if (!r.ok || r.repetida) return;
    expect(r.reserva.codigo).toBe("C23-0001");
    expect(r.reserva.estado).toBe("pendente");
    expect(r.reserva.prazo?.toISOString()).toBe(horas(24).toISOString());
    expect(r.reserva.totalCent).toBe(2 * 9500 + 3500);

    const [gravada] = await bd.select().from(reservas).where(eq(reservas.id, r.reserva.id));
    expect(gravada!.tokenHash).toBe(hashToken(r.token));
    expect(JSON.stringify(gravada)).not.toContain(r.token);
    expect(gravada!.condicoes).toMatchObject({ horaEntrada: "16:00", reembolsoTotalAte: "2026-11-30T23:59:59.000Z" });
    expect(await ocupacoesActivas()).toHaveLength(1);
  });

  it("modalidade C: confirmada, por pagar, prazo de 48 h", async () => {
    await bd.update(definicoes).set({ modalidade: "C" });
    const r = await criarReserva(bd, pedido("2026-12-07", "2026-12-09"), AGORA);
    expect(r.ok && r.reserva.estado).toBe("confirmada");
    expect(r.ok && r.reserva.prazo?.toISOString()).toBe(horas(48).toISOString());
  });

  it("reserva manual: confirmada, até 6 pessoas, preço acordado, sem prazo", async () => {
    const r = await criarReserva(bd, pedido("2026-12-07", "2026-12-08", { origem: "manual", hospedes: 6, totalManualCent: 20000 }), AGORA);
    expect(r.ok && r.reserva).toMatchObject({ estado: "confirmada", prazo: null, totalCent: 20000 });
  });

  it("recusa pedidos fora das regras sem gravar nada", async () => {
    expect(await criarReserva(bd, pedido("2026-12-07", "2026-12-08"), AGORA)).toEqual({ ok: false, erro: "estadia_minima" });
    expect(await criarReserva(bd, pedido("2026-11-28", "2026-11-30"), AGORA)).toEqual({ ok: false, erro: "antecedencia" });
    expect(await criarReserva(bd, pedido("2026-12-07", "2026-12-09", { hospedes: 5 }), AGORA)).toEqual({ ok: false, erro: "hospedes" });
    expect(await bd.select().from(reservas)).toHaveLength(0);
  });

  it("sem preços definidos, o site não aceita reservas", async () => {
    await limpar(bd, { base: null as unknown as number, fimDeSemana: null as unknown as number, limpeza: null as unknown as number });
    expect(await criarReserva(bd, pedido("2026-12-07", "2026-12-09"), AGORA)).toEqual({ ok: false, erro: "sem_precos" });
  });

  it("o preço gravado não muda quando os preços mudam", async () => {
    const r = await criarReserva(bd, pedido("2026-12-07", "2026-12-09"), AGORA);
    await bd.update(definicoes).set({ precoBaseCent: 50000 });
    const [gravada] = await bd.select().from(reservas);
    expect(r.ok && gravada!.totalCent).toBe(22500);
  });
});

describe("sobreposição (restrição na base de dados)", () => {
  it("dois pedidos simultâneos para as mesmas datas: só um passa", async () => {
    for (let i = 0; i < 5; i++) {
      await limpar(bd);
      const resultados = await Promise.all([
        criarReserva(bd, pedido("2026-12-07", "2026-12-10"), AGORA),
        criarReserva(bd, pedido("2026-12-08", "2026-12-11"), AGORA),
        criarReserva(bd, pedido("2026-12-07", "2026-12-10"), AGORA),
      ]);
      expect(resultados.filter((r) => r.ok)).toHaveLength(1);
      expect(resultados.filter((r) => !r.ok).map((r) => !r.ok && r.erro)).toEqual(["datas_ocupadas", "datas_ocupadas"]);
      expect(await ocupacoesActivas()).toHaveLength(1);
      // A transacção recusada não deixa nada para trás.
      expect(await bd.select().from(reservas)).toHaveLength(1);
    }
  });

  it("sem o motor (inserções directas em paralelo), a restrição sozinha impede reservas duplas", async () => {
    const tentativas = ["[2026-12-07,2026-12-10)", "[2026-12-08,2026-12-11)", "[2026-12-09,2026-12-12)", "[2026-12-07,2026-12-10)"];
    const [ev] = await bd.insert(eventosAirbnb).values({ uid: "teste", periodo: { inicio: "2026-12-07", fim: "2026-12-12" }, tipo: "bloqueio" }).returning();
    const resultados = await Promise.allSettled(
      tentativas.map((p) =>
        bd.transaction(async (tx) => {
          await tx.execute(sql`insert into ocupacoes (periodo, tipo, evento_airbnb_id) values (${p}::daterange, 'airbnb', ${ev!.id})`);
          await tx.execute(sql`select pg_sleep(0.05)`);
        }),
      ),
    );
    // Sem o bloqueio do motor, o PostgreSQL pode abortar alguma por impasse (40P01): nunca aceita duas.
    expect(resultados.filter((r) => r.status === "fulfilled")).toHaveLength(1);
    for (const r of resultados) if (r.status === "rejected") expect(["23P01", "40P01"]).toContain(codigoErroPg(r.reason));
    expect(await ocupacoesActivas()).toHaveLength(1);
  });

  it("datas encostadas (saída de uma = entrada da outra) são permitidas", async () => {
    expect((await criarReserva(bd, pedido("2026-12-07", "2026-12-10"), AGORA)).ok).toBe(true);
    expect((await criarReserva(bd, pedido("2026-12-10", "2026-12-12"), AGORA)).ok).toBe(true);
    expect((await criarReserva(bd, pedido("2026-12-05", "2026-12-07"), AGORA)).ok).toBe(true);
    expect(await periodosOcupados(bd, "2026-12-01", "2027-01-01")).toHaveLength(3);
  });

  it("a base de dados recusa uma ocupação sobreposta mesmo vinda de fora do motor", async () => {
    await criarReserva(bd, pedido("2026-12-07", "2026-12-10"), AGORA);
    const [ev] = await bd.insert(eventosAirbnb).values({ uid: "teste", periodo: { inicio: "2026-12-09", fim: "2026-12-11" }, tipo: "reserva" }).returning();
    const erro = await bd
      .insert(ocupacoes)
      .values({ periodo: { inicio: "2026-12-09", fim: "2026-12-11" }, tipo: "airbnb", eventoAirbnbId: ev!.id })
      .catch((e: unknown) => e);
    expect(codigoErroPg(erro)).toBe(PG_SOBREPOSICAO);
  });

  it("ocupação inactiva (reserva recusada) não bloqueia", async () => {
    const a = await criarReserva(bd, pedido("2026-12-07", "2026-12-10"), AGORA);
    if (!a.ok) throw new Error("devia criar");
    expect(await transitarReserva(bd, a.reserva.id, "recusada", AGORA)).toEqual({ ok: true });
    expect((await criarReserva(bd, pedido("2026-12-07", "2026-12-10"), AGORA)).ok).toBe(true);
  });

  it("bloqueio do proprietário sobre uma reserva é recusado", async () => {
    await criarReserva(bd, pedido("2026-12-07", "2026-12-10"), AGORA);
    expect(await criarBloqueio(bd, { entrada: "2026-12-09", saida: "2026-12-12" })).toEqual({ ok: false, erro: "datas_ocupadas" });
    expect((await criarBloqueio(bd, { entrada: "2026-12-10", saida: "2026-12-12" })).ok).toBe(true);
  });

  it("épocas sobrepostas são recusadas pela base de dados", async () => {
    await bd.insert(epocas).values({ nome: "Verão", periodo: { inicio: "2027-06-01", fim: "2027-09-16" }, precoNoiteCent: 12000 });
    const erro = await bd
      .insert(epocas)
      .values({ nome: "Agosto", periodo: { inicio: "2027-08-01", fim: "2027-09-01" }, precoNoiteCent: 13000 })
      .catch((e: unknown) => e);
    expect(codigoErroPg(erro)).toBe(PG_SOBREPOSICAO);
  });
});

describe("prazos e estados", () => {
  it("uma retenção expirada é libertada na própria operação de reserva", async () => {
    const a = await criarReserva(bd, pedido("2026-12-07", "2026-12-10"), AGORA);
    // 25 horas depois, o pedido A ficou sem resposta: as datas voltam a estar livres.
    const b = await criarReserva(bd, pedido("2026-12-07", "2026-12-10"), horas(25));
    expect(b.ok).toBe(true);
    const [antiga] = await bd.select().from(reservas).where(eq(reservas.id, a.ok ? a.reserva.id : ""));
    expect(antiga!.estado).toBe("expirada");
    expect(await ocupacoesActivas()).toHaveLength(1);
  });

  it("ainda dentro do prazo, as datas continuam retidas", async () => {
    await criarReserva(bd, pedido("2026-12-07", "2026-12-10"), AGORA);
    expect(await criarReserva(bd, pedido("2026-12-07", "2026-12-10"), horas(23))).toEqual({ ok: false, erro: "datas_ocupadas" });
  });

  it("aceitar um pedido: confirmada e começa o prazo de pagamento; cancelar liberta as datas", async () => {
    const a = await criarReserva(bd, pedido("2026-12-07", "2026-12-10"), AGORA);
    if (!a.ok) throw new Error("devia criar");
    await transitarReserva(bd, a.reserva.id, "confirmada", horas(2));
    let [r] = await bd.select().from(reservas).where(eq(reservas.id, a.reserva.id));
    expect(r!.estado).toBe("confirmada");
    expect(r!.prazo?.toISOString()).toBe(horas(50).toISOString());

    expect(await transitarReserva(bd, a.reserva.id, "recusada", horas(3))).toEqual({ ok: false, erro: "transicao_invalida" });
    expect(await transitarReserva(bd, a.reserva.id, "cancelada", horas(3))).toEqual({ ok: true });
    [r] = await bd.select().from(reservas).where(eq(reservas.id, a.reserva.id));
    expect(r!.estado).toBe("cancelada");
    expect(await ocupacoesActivas()).toHaveLength(0);
    const eventos = await bd.execute(sql`select evento from historico where reserva_id = ${a.reserva.id} order by id`);
    expect(eventos.rows.map((e) => e.evento)).toEqual(["criada", "confirmada", "cancelada"]);
  });
});

describe("envios repetidos", () => {
  it("duplo clique (mesma chave, em sequência) não cria duas reservas", async () => {
    const p = pedido("2026-12-07", "2026-12-10", { chaveIdempotencia: "chave-1" });
    const a = await criarReserva(bd, p, AGORA);
    const b = await criarReserva(bd, p, AGORA);
    expect(a.ok && !a.repetida).toBe(true);
    expect(b.ok && b.repetida && b.reserva.codigo).toBe(a.ok ? a.reserva.codigo : "");
    expect(await bd.select().from(reservas)).toHaveLength(1);
  });

  it("dois envios iguais ao mesmo tempo também resultam numa só reserva", async () => {
    const p = pedido("2026-12-07", "2026-12-10", { chaveIdempotencia: "chave-2" });
    const resultados = await Promise.all([criarReserva(bd, p, AGORA), criarReserva(bd, p, AGORA)]);
    expect(resultados.every((r) => r.ok)).toBe(true);
    expect(resultados.filter((r) => r.ok && r.repetida)).toHaveLength(1);
    expect(await bd.select().from(reservas).where(and(eq(reservas.chaveIdempotencia, "chave-2")))).toHaveLength(1);
  });
});
