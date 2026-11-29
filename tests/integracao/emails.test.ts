import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { definicoes, emails, reservas } from "@/db/schema";
import { emailsSemConfiguracao, enviarPendentes, type Mensagem, type Transporte } from "@/emails/envio";
import { enfileirarEmails } from "@/emails/fila";
import { reservaPorToken } from "@/motor/consulta";
import { criarReserva, registarPagamento, transitarReserva, type PedidoReserva } from "@/motor/reservas";
import { tokenDaReserva } from "@/motor/token";
import { ligarBdTestes, limpar } from "./bd-testes";

const { bd, fechar } = ligarBdTestes();
afterAll(fechar);
beforeEach(async () => {
  await limpar(bd);
  await bd.update(definicoes).set({ emailProprietario: "dono@example.com", iban: "PT50 0000 0000 0000 0000 0000 0", mbway: "910000000" });
});

const AGORA = new Date("2026-11-28T12:00:00Z");
const horas = (h: number) => new Date(AGORA.getTime() + h * 3_600_000);
const SITE = "https://casa23.exemplo";

const pedido = (extra: Partial<PedidoReserva> = {}): PedidoReserva => ({
  entrada: "2026-12-11",
  saida: "2026-12-13",
  hospedes: 2,
  hospede: { nome: "Ana Teste", email: "ana@example.com", telemovel: "+351 910 000 000", pais: "PT" },
  idioma: "pt",
  origem: "site",
  ...extra,
});

/** Transporte de teste: guarda as mensagens em memória. */
function memoria(falhar = false): Transporte & { enviadas: Mensagem[] } {
  const enviadas: Mensagem[] = [];
  return {
    nome: "memoria",
    enviadas,
    async enviar(m) {
      if (falhar) throw new Error("serviço indisponível");
      enviadas.push(m);
      return `m${enviadas.length}`;
    },
  };
}

async function criar(extra: Partial<PedidoReserva> = {}, agora = AGORA) {
  const r = await criarReserva(bd, pedido(extra), agora);
  if (!r.ok) throw new Error(`devia criar: ${r.erro}`);
  return r;
}

describe("emails das reservas", () => {
  it("pedido (A): hóspede recebe 'pedido recebido' com a ligação; proprietário recebe 'novo pedido' e 'actualizar Airbnb'", async () => {
    const r = await criar();
    const t = memoria();
    expect(await enviarPendentes(bd, { transporte: t, siteUrl: SITE })).toBe(3);
    const porTipo = Object.fromEntries(t.enviadas.map((m) => [m.tipo, m]));
    expect(Object.keys(porTipo).sort()).toEqual(["pedido_recebido", "prop_actualizar_airbnb", "prop_novo_pedido"]);

    const hospede = porTipo.pedido_recebido!;
    expect(hospede.para).toBe("ana@example.com");
    expect(hospede.responderPara).toBe("dono@example.com");
    expect(hospede.assunto).toBe(`Pedido de reserva recebido · ${r.reserva.codigo}`);
    expect(hospede.html).toContain(`${SITE}/reserva/${r.token}`);
    expect(hospede.texto).toContain("Ainda não paga nada");

    expect(porTipo.prop_novo_pedido!.para).toBe("dono@example.com");
    expect(porTipo.prop_novo_pedido!.texto).toContain("ana@example.com");
    expect(porTipo.prop_actualizar_airbnb!.assunto).toContain("Actualizar o Airbnb");
  });

  it("nunca envia o mesmo email duas vezes", async () => {
    const r = await criar();
    const t = memoria();
    await enviarPendentes(bd, { transporte: t, siteUrl: SITE });
    expect(await enviarPendentes(bd, { transporte: t, siteUrl: SITE })).toBe(0);
    await enfileirarEmails(bd, r.reserva.id, ["pedido_recebido"]);
    expect(await enviarPendentes(bd, { transporte: t, siteUrl: SITE })).toBe(0);
    expect(t.enviadas).toHaveLength(3);
  });

  it("no idioma do hóspede, com a ligação na versão desse idioma", async () => {
    const r = await criar({ idioma: "en" });
    const t = memoria();
    await enviarPendentes(bd, { transporte: t, siteUrl: SITE });
    const m = t.enviadas.find((e) => e.tipo === "pedido_recebido")!;
    expect(m.assunto).toBe(`Booking request received · ${r.reserva.codigo}`);
    expect(m.html).toContain(`${SITE}/en/booking/${r.token}`);
    expect(m.html).toContain('lang="en"');
  });

  it("modalidade C: 'reserva confirmada' com instruções de pagamento", async () => {
    await bd.update(definicoes).set({ modalidade: "C" });
    await criar();
    const t = memoria();
    await enviarPendentes(bd, { transporte: t, siteUrl: SITE });
    const m = t.enviadas.find((e) => e.tipo === "reserva_confirmada")!;
    expect(m.texto).toContain("IBAN: PT50 0000 0000 0000 0000 0000 0");
    expect(m.texto).toContain("MB WAY: 910000000");
    expect(t.enviadas.some((e) => e.tipo === "prop_nova_reserva")).toBe(true);
  });

  it("aceitar, pagar: 'pedido aceite' (com pagamento) e 'pagamento recebido'", async () => {
    const r = await criar();
    const t = memoria();
    await enviarPendentes(bd, { transporte: t, siteUrl: SITE });
    await transitarReserva(bd, r.reserva.id, "confirmada", horas(1));
    await registarPagamento(bd, r.reserva.id, { meio: "mbway" }, horas(2));
    await enviarPendentes(bd, { transporte: t, siteUrl: SITE });
    expect(t.enviadas.map((m) => m.tipo).slice(3)).toEqual(["pedido_aceite", "pagamento_recebido"]);
    expect(t.enviadas[3]!.texto).toContain("Como pagar");
  });

  it("recusar e expirar avisam o hóspede (sem ligação para pagar)", async () => {
    const a = await criar();
    const b = await criar({ entrada: "2026-12-14", saida: "2026-12-16" });
    await transitarReserva(bd, a.reserva.id, "recusada", horas(1));
    await reservaPorToken(bd, b.token, horas(25)); // abrir a página depois do prazo liberta e avisa
    const t = memoria();
    await enviarPendentes(bd, { transporte: t, siteUrl: SITE });
    const recusado = t.enviadas.find((m) => m.tipo === "pedido_recusado")!;
    const expirado = t.enviadas.find((m) => m.tipo === "pedido_expirado")!;
    expect(recusado.texto).toContain("nada foi cobrado");
    expect(expirado.texto).toContain("Não conseguimos responder a tempo");
    expect(recusado.html).not.toContain("/reserva/");
  });

  it("sem email do proprietário, os avisos ao proprietário não entram na fila", async () => {
    await bd.update(definicoes).set({ emailProprietario: null });
    await criar();
    const linhas = await bd.select().from(emails);
    expect(linhas.map((e) => e.tipo)).toEqual(["pedido_recebido"]);
  });

  it("falhas ficam registadas, sem dados pessoais, e desistem ao fim de 5 tentativas", async () => {
    await criar();
    for (let i = 0; i < 6; i++) await enviarPendentes(bd, { transporte: memoria(true), siteUrl: SITE });
    const linhas = await bd.select().from(emails);
    expect(linhas.every((e) => e.estado === "falhado" && e.tentativas === 5)).toBe(true);
    expect(linhas[0]!.erro).toBe("serviço indisponível");
  });

  it("Resend escolhido mas sem chave: os emails esperam na fila sem gastar tentativas", async () => {
    await criar();
    const antes = { transporte: process.env.EMAIL_TRANSPORTE, chave: process.env.RESEND_API_KEY };
    process.env.EMAIL_TRANSPORTE = "resend";
    delete process.env.RESEND_API_KEY;
    try {
      expect(emailsSemConfiguracao()).toBe(true);
      expect(await enviarPendentes(bd, { siteUrl: SITE })).toBe(0);
      const linhas = await bd.select().from(emails);
      expect(linhas.length).toBeGreaterThan(0);
      expect(linhas.every((e) => e.estado === "pendente" && e.tentativas === 0)).toBe(true);
    } finally {
      if (antes.transporte === undefined) delete process.env.EMAIL_TRANSPORTE;
      else process.env.EMAIL_TRANSPORTE = antes.transporte;
      if (antes.chave === undefined) delete process.env.RESEND_API_KEY;
      else process.env.RESEND_API_KEY = antes.chave;
    }
    // Com a chave posta, saem.
    const t = memoria();
    expect(await enviarPendentes(bd, { transporte: t, siteUrl: SITE })).toBeGreaterThan(0);
  });

  it("dados do hóspede são escapados no HTML", async () => {
    await criar({ hospede: { nome: '<script>alert("x")</script>', email: "ana@example.com" }, mensagem: "<b>olá</b>" });
    const t = memoria();
    await enviarPendentes(bd, { transporte: t, siteUrl: SITE });
    for (const m of t.enviadas) expect(m.html).not.toContain("<script>");
    expect(t.enviadas.find((m) => m.tipo === "prop_novo_pedido")!.html).toContain("&lt;b&gt;olá&lt;/b&gt;");
  });
});

describe("página da reserva (consulta pelo token)", () => {
  beforeEach(() => bd.update(definicoes).set({ morada: "Rua Exemplo 23", moradaMapaUrl: "https://mapa.exemplo/23" }));

  it("token inválido ou de outra reserva: nada", async () => {
    await criar();
    expect(await reservaPorToken(bd, "x".repeat(43), AGORA)).toBeNull();
    expect(await reservaPorToken(bd, "../../etc", AGORA)).toBeNull();
  });

  it("a morada só aparece com a reserva confirmada e paga", async () => {
    const r = await criar();
    expect((await reservaPorToken(bd, r.token, AGORA))!.chegada).toBeNull();
    await transitarReserva(bd, r.reserva.id, "confirmada", horas(1));
    const porPagar = (await reservaPorToken(bd, r.token, horas(1)))!;
    expect(porPagar.chegada).toBeNull();
    expect(porPagar.pagamento?.mbway).toBe("910000000");
    expect(JSON.stringify(porPagar)).not.toContain("Rua Exemplo");
    await registarPagamento(bd, r.reserva.id, { meio: "transferencia" }, horas(2));
    const paga = (await reservaPorToken(bd, r.token, horas(2)))!;
    expect(paga.chegada).toEqual({ morada: "Rua Exemplo 23", indicacoes: null, mapaUrl: "https://mapa.exemplo/23" });
    expect(paga.pagamento).toBeNull();
  });

  it("modalidade C também só mostra a morada depois do pagamento", async () => {
    await bd.update(definicoes).set({ modalidade: "C" });
    const r = await criar();
    expect((await reservaPorToken(bd, r.token, AGORA))!.chegada).toBeNull();
  });

  it("abrir a página depois do prazo mostra o pedido expirado e liberta as datas", async () => {
    const r = await criar();
    const vista = (await reservaPorToken(bd, r.token, horas(25)))!;
    expect(vista.estado).toBe("expirada");
    const [gravada] = await bd.select().from(reservas).where(eq(reservas.id, r.reserva.id));
    expect(gravada!.estado).toBe("expirada");
  });

  it("o token é o mesmo que o motor recria para os emails", async () => {
    const r = await criar();
    expect(tokenDaReserva(r.reserva.id)).toBe(r.token);
  });
});
