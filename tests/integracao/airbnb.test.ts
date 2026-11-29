import { existsSync, readFileSync } from "node:fs";
import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { completarReservaAirbnb, marcarEventoComoBloqueio, verificarAirbnbAntesDeAceitar } from "@/airbnb/completar";
import { exportarCalendario } from "@/airbnb/exportar";
import { lerIcal } from "@/airbnb/ical";
import { sincronizarAirbnb } from "@/airbnb/sincronizar";
import { definicoes, emails, eventosAirbnb, historico, ocupacoes, reservas, sincronizacoes } from "@/db/schema";
import type { Transporte } from "@/emails/envio";
import { modalidadeEfectiva, lerDefinicoes, periodosOcupados } from "@/motor/bd";
import { criarBloqueio, criarReserva, registarPagamento, transitarReserva, type PedidoReserva } from "@/motor/reservas";
import { resumoAirbnb, resumoHoje } from "@/painel/dados";
import { correrTarefas } from "@/tarefas/correr";
import { ligarBdTestes, limpar } from "./bd-testes";

const { bd, fechar } = ligarBdTestes();
afterAll(fechar);
beforeEach(async () => {
  await limpar(bd);
  await bd.update(definicoes).set({ emailProprietario: "dono@example.com", airbnbIcalUrl: "https://www.airbnb.pt/calendar/ical/1.ics?s=teste" });
});

const AGORA = new Date("2026-11-28T12:00:00Z");
const minutos = (m: number) => new Date(AGORA.getTime() + m * 60_000);
const CONSTRUIDO = readFileSync("tests/fixtures/airbnb/construido.ics", "utf8");
const REAL = "tests/fixtures/airbnb/real-anonimizado.ics";

type Ev = { uid: string; inicio: string; fim: string; tipo?: "reserva" | "bloqueio" };
function ical(eventos: Ev[]): string {
  const d = (x: string) => x.replaceAll("-", "");
  return [
    "BEGIN:VCALENDAR",
    "PRODID;X-RICAL-TZSOURCE=TZINFO:-//Airbnb Inc//Hosting Calendar 1.0//EN",
    "CALSCALE:GREGORIAN",
    "VERSION:2.0",
    ...eventos.flatMap((e) => [
      "BEGIN:VEVENT",
      `DTEND;VALUE=DATE:${d(e.fim)}`,
      `DTSTART;VALUE=DATE:${d(e.inicio)}`,
      `UID:${e.uid}@airbnb.com`,
      `SUMMARY:${e.tipo === "bloqueio" ? "Airbnb (Not available)" : "Reserved"}`,
      "END:VEVENT",
    ]),
    "END:VCALENDAR",
  ].join("\r\n");
}
const sincronizar = (texto: string, agora = AGORA) => sincronizarAirbnb(bd, { agora, obter: async () => texto });

const pedido = (entrada: string, saida: string, extra: Partial<PedidoReserva> = {}): PedidoReserva => ({
  entrada,
  saida,
  hospedes: 2,
  hospede: { nome: "Ana Teste", email: "ana@example.com", telemovel: "+351 912 345 678" },
  idioma: "pt",
  origem: "site",
  ...extra,
});
async function reservar(entrada: string, saida: string, extra: Partial<PedidoReserva> = {}) {
  const r = await criarReserva(bd, pedido(entrada, saida, extra), AGORA);
  if (!r.ok) throw new Error(r.erro);
  return r.reserva;
}
const evento = async (uid: string) => (await bd.select().from(eventosAirbnb).where(eq(eventosAirbnb.uid, `${uid}@airbnb.com`)))[0]!;
const ocupacoesAirbnb = async () =>
  (await bd.select().from(ocupacoes).where(eq(ocupacoes.tipo, "airbnb"))).filter((o) => o.activa).map((o) => [o.periodo.inicio, o.periodo.fim]);

describe("importar o calendário do Airbnb", () => {
  it("o ficheiro construído ocupa as datas (dia de saída livre)", async () => {
    const r = await sincronizar(CONSTRUIDO);
    expect(r).toEqual({ ok: true, eventos: 4, novos: 4, removidos: 0, conflitos: 0, ecos: 0 });
    const ocupados = await periodosOcupados(bd, "2026-12-01", "2027-02-01");
    expect(ocupados.map((p) => [p.inicio, p.fim]).sort()).toEqual([
      ["2026-12-11", "2026-12-15"],
      ["2026-12-20", "2026-12-24"],
      ["2027-01-04", "2027-01-08"],
    ]);
    // Saída a 15: entra-se a 15.
    expect((await criarReserva(bd, pedido("2026-12-15", "2026-12-18"), AGORA)).ok).toBe(true);
    expect((await criarReserva(bd, pedido("2026-12-13", "2026-12-15"), AGORA)).ok).toBe(false);
    const [d] = await bd.select().from(definicoes);
    expect(d!.airbnbLidoEm).toEqual(AGORA);
    const [s] = await bd.select().from(sincronizacoes);
    expect(s).toMatchObject({ sucesso: true, eventos: 4, novos: 4 });
  });

  it.skipIf(!existsSync(REAL))("o calendário real (anonimizado) é sincronizado sem conflitos numa base vazia", async () => {
    const texto = readFileSync(REAL, "utf8");
    const n = (texto.match(/BEGIN:VEVENT/g) ?? []).length;
    const r = await sincronizar(texto);
    expect(r).toMatchObject({ ok: true, eventos: n, novos: n, conflitos: 0, removidos: 0 });
    expect(await sincronizar(texto, minutos(15))).toMatchObject({ ok: true, novos: 0, removidos: 0 });
    expect((await bd.select().from(eventosAirbnb)).every((e) => e.estado === "activo")).toBe(true);
  });

  it("ler duas vezes o mesmo calendário não duplica nada", async () => {
    await sincronizar(CONSTRUIDO);
    expect(await sincronizar(CONSTRUIDO, minutos(15))).toMatchObject({ ok: true, eventos: 4, novos: 0, removidos: 0 });
    expect(await bd.select().from(eventosAirbnb)).toHaveLength(4);
    expect(await ocupacoesAirbnb()).toHaveLength(4);
  });

  it("evento removido no Airbnb (numa leitura válida) liberta as datas", async () => {
    await sincronizar(ical([{ uid: "a", inicio: "2026-12-11", fim: "2026-12-15" }, { uid: "b", inicio: "2026-12-20", fim: "2026-12-24" }]));
    const r = await sincronizar(ical([{ uid: "b", inicio: "2026-12-20", fim: "2026-12-24" }]), minutos(15));
    expect(r).toMatchObject({ ok: true, removidos: 1 });
    expect((await evento("a")).estado).toBe("removido");
    expect(await ocupacoesAirbnb()).toEqual([["2026-12-20", "2026-12-24"]]);
    expect((await criarReserva(bd, pedido("2026-12-11", "2026-12-15"), AGORA)).ok).toBe(true);
  });

  it("leitura falhada ou inválida não liberta nada", async () => {
    await sincronizar(CONSTRUIDO);
    const antes = await ocupacoesAirbnb();
    expect(await sincronizarAirbnb(bd, { agora: minutos(15), obter: async () => Promise.reject(new Error("HTTP 503")) })).toEqual({
      ok: false,
      erro: "HTTP 503",
    });
    expect((await sincronizar("<html>Erro</html>", minutos(30))).ok).toBe(false);
    expect((await sincronizar(CONSTRUIDO.slice(0, 300), minutos(45))).ok).toBe(false);
    expect(await ocupacoesAirbnb()).toEqual(antes);
    expect((await bd.select().from(eventosAirbnb)).every((e) => e.estado === "activo")).toBe(true);
    // A última leitura com sucesso continua a ser a primeira.
    expect((await lerDefinicoes(bd)).airbnbLidoEm).toEqual(AGORA);
    const falhas = (await bd.select().from(sincronizacoes)).filter((s) => s.sucesso === false);
    expect(falhas.map((f) => f.erro)).toEqual(["HTTP 503", "não é um calendário iCal", "não é um calendário iCal"]);
  });

  it("o nosso calendário lido de volta (eco) não é conflito nem ocupa duas vezes", async () => {
    await reservar("2026-12-11", "2026-12-14");
    await criarBloqueio(bd, { entrada: "2026-12-20", saida: "2026-12-22" });
    const r = await sincronizar(
      ical([
        { uid: "eco1", inicio: "2026-12-11", fim: "2026-12-14", tipo: "bloqueio" },
        { uid: "eco2", inicio: "2026-12-20", fim: "2026-12-22", tipo: "bloqueio" },
      ]),
    );
    expect(r).toMatchObject({ ok: true, conflitos: 0, ecos: 2 });
    expect(await ocupacoesAirbnb()).toEqual([]);
    expect((await resumoAirbnb(bd, AGORA)).conflitos).toEqual([]);
  });

  it("bloqueio do Airbnb que junta o nosso eco a noites de lá: ocupa só as noites de lá", async () => {
    await reservar("2026-12-11", "2026-12-14");
    const r = await sincronizar(ical([{ uid: "junto", inicio: "2026-12-09", fim: "2026-12-16", tipo: "bloqueio" }]));
    expect(r).toMatchObject({ ok: true, conflitos: 0 });
    expect((await evento("junto")).estado).toBe("activo");
    expect((await ocupacoesAirbnb()).sort()).toEqual([
      ["2026-12-09", "2026-12-11"],
      ["2026-12-14", "2026-12-16"],
    ]);
  });

  it("reserva do Airbnb nas nossas datas: conflito assinalado, aviso ao proprietário, resto das noites ocupado", async () => {
    const nossa = await reservar("2026-12-11", "2026-12-14");
    const r = await sincronizar(ical([{ uid: "choque", inicio: "2026-12-12", fim: "2026-12-16" }]));
    expect(r).toMatchObject({ ok: true, conflitos: 1 });
    expect((await evento("choque")).estado).toBe("conflito");
    // A nossa reserva fica; as noites do Airbnb que não chocam ficam ocupadas.
    expect(await ocupacoesAirbnb()).toEqual([["2026-12-14", "2026-12-16"]]);
    const resumo = await resumoAirbnb(bd, AGORA);
    expect(resumo.conflitos).toHaveLength(1);
    expect(resumo.conflitos[0]!.choques.map((c) => c.codigo)).toEqual([nossa.codigo]);
    const avisos = await bd.select().from(emails).where(eq(emails.tipo, "prop_conflito"));
    expect(avisos.map((a) => a.reservaId)).toEqual([nossa.id]);
    // Antes de aceitar o pedido, o painel vê o conflito.
    expect(await verificarAirbnbAntesDeAceitar(bd, nossa.id, { agora: minutos(1), obter: async () => ical([{ uid: "choque", inicio: "2026-12-12", fim: "2026-12-16" }]) })).toEqual({
      conflito: true,
      leitura: "ok",
    });
    // Ler outra vez não repete o aviso.
    await sincronizar(ical([{ uid: "choque", inicio: "2026-12-12", fim: "2026-12-16" }]), minutos(15));
    expect(await bd.select().from(emails).where(eq(emails.tipo, "prop_conflito"))).toHaveLength(1);
  });

  it("conflito resolvido (reserva cancelada aqui): na leitura seguinte o evento passa a ocupar tudo", async () => {
    const nossa = await reservar("2026-12-11", "2026-12-14");
    const texto = ical([{ uid: "choque", inicio: "2026-12-12", fim: "2026-12-16" }]);
    await sincronizar(texto);
    expect(await transitarReserva(bd, nossa.id, "recusada", minutos(5))).toEqual({ ok: true });
    await sincronizar(texto, minutos(15));
    expect((await evento("choque")).estado).toBe("activo");
    expect(await ocupacoesAirbnb()).toEqual([["2026-12-12", "2026-12-16"]]);
    expect((await resumoAirbnb(bd, minutos(15))).conflitos).toEqual([]);
  });

  it("eventos que mudam de datas na mesma leitura (um encolhe, outro cresce) não chocam entre si", async () => {
    await sincronizar(ical([{ uid: "a", inicio: "2026-12-10", fim: "2026-12-14" }, { uid: "b", inicio: "2026-12-14", fim: "2026-12-16" }]));
    const r = await sincronizar(ical([{ uid: "b", inicio: "2026-12-12", fim: "2026-12-16" }, { uid: "a", inicio: "2026-12-10", fim: "2026-12-12" }]), minutos(15));
    expect(r).toMatchObject({ ok: true, conflitos: 0 });
    expect((await ocupacoesAirbnb()).sort()).toEqual([
      ["2026-12-10", "2026-12-12"],
      ["2026-12-12", "2026-12-16"],
    ]);
  });
});

describe("reservas do Airbnb completadas à mão", () => {
  it("completar cria uma reserva airbnb confirmada e paga, ligada ao evento, sem nova ocupação", async () => {
    await sincronizar(ical([{ uid: "r1", inicio: "2026-12-11", fim: "2026-12-15" }]));
    const ev = await evento("r1");
    expect((await resumoAirbnb(bd, AGORA)).porCompletar.map((e) => e.id)).toEqual([ev.id]);

    const r = await completarReservaAirbnb(bd, ev.id, { nome: "John Airbnb", hospedes: 3, totalCent: 40000 }, AGORA);
    if (!r.ok) throw new Error(r.erro);
    const [reserva] = await bd.select().from(reservas).where(eq(reservas.id, r.reservaId));
    expect(reserva).toMatchObject({ origem: "airbnb", estado: "confirmada", estadoPagamento: "pago", entrada: "2026-12-11", saida: "2026-12-15", totalCent: 40000 });
    const ocs = await bd.select().from(ocupacoes).where(eq(ocupacoes.eventoAirbnbId, ev.id));
    expect(ocs.map((o) => [o.tipo, o.reservaId])).toEqual([["airbnb", r.reservaId]]);
    expect((await resumoAirbnb(bd, AGORA)).porCompletar).toEqual([]);
    expect(await completarReservaAirbnb(bd, ev.id, { nome: "Outra", hospedes: 1, totalCent: null })).toEqual({ ok: false, erro: "ja_completa" });

    // Conta nas noites e na receita do mês (Dezembro: 4 noites).
    const hoje = await resumoHoje(bd, "2026-12-01", new Date("2026-12-01T10:00:00Z"));
    expect(hoje.estatisticas).toEqual({ noites: 4, receitaCent: 40000, semValor: 0 });
    // Sem emails ao hóspede (é o Airbnb que trata).
    expect(await bd.select().from(emails).where(eq(emails.reservaId, r.reservaId))).toEqual([]);
  });

  it("a reserva acompanha as datas do Airbnb e é cancelada quando o evento desaparece", async () => {
    await sincronizar(ical([{ uid: "r1", inicio: "2026-12-11", fim: "2026-12-15" }]));
    const r = await completarReservaAirbnb(bd, (await evento("r1")).id, { nome: "John", hospedes: 2, totalCent: null }, AGORA);
    if (!r.ok) throw new Error(r.erro);
    await sincronizar(ical([{ uid: "r1", inicio: "2026-12-12", fim: "2026-12-16" }]), minutos(15));
    const ler = async () => (await bd.select().from(reservas).where(eq(reservas.id, r.reservaId)))[0]!;
    expect(await ler()).toMatchObject({ entrada: "2026-12-12", saida: "2026-12-16", estado: "confirmada" });
    expect((await bd.select().from(ocupacoes).where(eq(ocupacoes.reservaId, r.reservaId))).map((o) => o.periodo)).toEqual([
      { inicio: "2026-12-12", fim: "2026-12-16" },
    ]);

    await sincronizar(ical([]), minutos(30));
    expect((await ler()).estado).toBe("cancelada");
    const h = await bd.select().from(historico).where(eq(historico.reservaId, r.reservaId));
    expect(h.at(-1)).toMatchObject({ evento: "cancelada", detalhe: { motivo: "removida no Airbnb" } });
    expect(await ocupacoesAirbnb()).toEqual([]);
  });

  it("cancelar no painel uma reserva do Airbnb não liberta as datas (são do Airbnb)", async () => {
    await sincronizar(ical([{ uid: "r1", inicio: "2026-12-11", fim: "2026-12-15" }]));
    const r = await completarReservaAirbnb(bd, (await evento("r1")).id, { nome: "John", hospedes: 2, totalCent: null }, AGORA);
    if (!r.ok) throw new Error(r.erro);
    expect(await transitarReserva(bd, r.reservaId, "cancelada", minutos(5))).toEqual({ ok: true });
    expect(await ocupacoesAirbnb()).toEqual([["2026-12-11", "2026-12-15"]]);
  });

  it("marcar como bloqueio tira-o da lista por completar", async () => {
    await sincronizar(ical([{ uid: "r1", inicio: "2026-12-11", fim: "2026-12-15" }]));
    await marcarEventoComoBloqueio(bd, (await evento("r1")).id);
    expect((await resumoAirbnb(bd, AGORA)).porCompletar).toEqual([]);
    expect(await ocupacoesAirbnb()).toEqual([["2026-12-11", "2026-12-15"]]);
  });
});

describe("exportar o calendário da Casa 23", () => {
  it("leva pedidos, reservas e bloqueios nossos; não leva o que veio do Airbnb nem dados pessoais", async () => {
    const pendente = await reservar("2026-12-11", "2026-12-13");
    await reservar("2026-12-20", "2026-12-23");
    const recusada = await reservar("2027-01-10", "2027-01-12");
    await transitarReserva(bd, recusada.id, "recusada", AGORA);
    await criarBloqueio(bd, { entrada: "2027-02-01", saida: "2027-02-03", motivo: "Obras na cozinha" });
    await sincronizar(ical([{ uid: "fora", inicio: "2027-03-01", fim: "2027-03-05" }]));

    const texto = await exportarCalendario(bd, AGORA);
    const r = lerIcal(texto);
    if (!r.ok) throw new Error(r.erro);
    expect(r.eventos.map((e) => [e.inicio, e.fim]).sort()).toEqual([
      ["2026-12-11", "2026-12-13"],
      ["2026-12-20", "2026-12-23"],
      ["2027-02-01", "2027-02-03"],
    ]);
    for (const proibido of ["Ana", "ana@example.com", "912", pendente.codigo, "Obras", "C23-"]) expect(texto).not.toContain(proibido);
  });
});

describe("modalidade efectiva", () => {
  it("C passa a A (pedido) quando o Airbnb não é lido há mais de 60 minutos", async () => {
    await bd.update(definicoes).set({ modalidade: "C" });
    expect(modalidadeEfectiva(await lerDefinicoes(bd), AGORA)).toBe("A"); // nunca lido
    await sincronizar(ical([]));
    expect(modalidadeEfectiva(await lerDefinicoes(bd), minutos(30))).toBe("C");
    expect(modalidadeEfectiva(await lerDefinicoes(bd), minutos(61))).toBe("A");
    // Sem ligação ao Airbnb, vale o que estiver definido.
    await bd.update(definicoes).set({ airbnbIcalUrl: null });
    expect(modalidadeEfectiva(await lerDefinicoes(bd), minutos(600))).toBe("C");
  });

  it("uma reserva do site com o Airbnb atrasado fica pendente (pedido)", async () => {
    await bd.update(definicoes).set({ modalidade: "C", airbnbLidoEm: minutos(-120) });
    const r = await reservar("2026-12-11", "2026-12-13");
    expect(r.estado).toBe("pendente");
    await bd.update(definicoes).set({ airbnbLidoEm: minutos(-5) });
    expect((await reservar("2026-12-20", "2026-12-23")).estado).toBe("confirmada");
  });
});

describe("tarefas agendadas", () => {
  const transporte: Transporte = { nome: "teste", enviar: async () => "ok" };

  it("lê o Airbnb só quando é devido (de 15 em 15 minutos)", async () => {
    let leituras = 0;
    const obterIcal = async () => {
      leituras++;
      return ical([]);
    };
    const correr = (agora: Date, forcarAirbnb = false) => correrTarefas(bd, { agora, obterIcal, transporte, forcarAirbnb });
    expect(await correr(AGORA)).toMatchObject({ ocupado: false, airbnb: { ok: true } });
    expect(await correr(minutos(5))).toMatchObject({ airbnb: "nao_devido" });
    expect(await correr(minutos(5), true)).toMatchObject({ airbnb: { ok: true } });
    expect(await correr(minutos(20))).toMatchObject({ airbnb: { ok: true } });
    expect(leituras).toBe(3);
    await bd.update(definicoes).set({ airbnbIcalUrl: null });
    expect(await correr(minutos(40))).toMatchObject({ airbnb: "sem_ligacao" });
  });

  it("duas rondas ao mesmo tempo: a segunda não corre", async () => {
    let soltar!: () => void;
    const espera = new Promise<void>((r) => (soltar = r));
    const primeira = correrTarefas(bd, { agora: AGORA, transporte, forcarAirbnb: true, obterIcal: async () => (await espera, ical([])) });
    await new Promise((r) => setTimeout(r, 200));
    expect(await correrTarefas(bd, { agora: AGORA, transporte, obterIcal: async () => ical([]) })).toEqual({ ocupado: true });
    soltar();
    expect(await primeira).toMatchObject({ ocupado: false });
  });

  it("conclui estadias terminadas, envia lembretes uma só vez e cancela (se ligado) C sem pagamento", async () => {
    await bd.update(definicoes).set({ airbnbIcalUrl: null, modalidade: "C", cancelamentoAutomatico: true });
    const passada = await reservar("2026-12-01", "2026-12-03");
    const chegada = await reservar("2026-12-10", "2026-12-12");
    await registarPagamento(bd, chegada.id, { meio: "transferencia" }, new Date("2026-12-01T10:00:00Z"));
    const semPagar = await reservar("2026-12-20", "2026-12-22");

    const dia9 = new Date("2026-12-09T10:00:00Z");
    const r1 = await correrTarefas(bd, { agora: dia9, transporte });
    const r2 = await correrTarefas(bd, { agora: new Date(dia9.getTime() + 5 * 60_000), transporte });
    expect(r1).toMatchObject({ ocupado: false, concluidas: 1 });
    expect(r2).toMatchObject({ concluidas: 0 });
    const estado = async (id: string) => (await bd.select().from(reservas).where(eq(reservas.id, id)))[0]!.estado;
    expect(await estado(passada.id)).toBe("concluida");
    // O prazo de pagamento da reserva C já passou a 9 de Dezembro: cancelada.
    expect(await estado(semPagar.id)).toBe("cancelada");
    const tipos = (await bd.select().from(emails).where(eq(emails.reservaId, chegada.id))).map((e) => e.tipo);
    expect(tipos.filter((t) => t === "chegada")).toHaveLength(1);
    // A chegada já saiu (transporte de teste).
    expect((await bd.select().from(emails).where(eq(emails.tipo, "chegada")))[0]!.estado).toBe("enviado");
  });
});
