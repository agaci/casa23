import { eq } from "drizzle-orm";
import { afterAll, beforeEach, describe, expect, it } from "vitest";
import { emails, hospedes, reservas } from "@/db/schema";
import { criarReserva } from "@/motor/reservas";
import { APAGADO, aplicarConservacao } from "@/tarefas/conservacao";
import { ligarBdTestes, limpar } from "./bd-testes";

const { bd, fechar } = ligarBdTestes();
afterAll(fechar);
beforeEach(() => limpar(bd));

const AGORA = new Date("2026-11-28T12:00:00Z");
const em = (dia: string) => new Date(`${dia}T12:00:00Z`);

async function reserva(entrada: string, saida: string, nome: string) {
  const r = await criarReserva(
    bd,
    {
      entrada,
      saida,
      hospedes: 2,
      hospede: { nome, email: `${nome.toLowerCase()}@example.com`, telemovel: "+351912345678", pais: "PT" },
      mensagem: "Chegamos tarde.",
      idioma: "pt",
      origem: "manual",
    },
    AGORA,
  );
  if (!r.ok) throw new Error(r.erro);
  const [linha] = await bd.select().from(reservas).where(eq(reservas.id, r.reserva.id));
  if (!linha) throw new Error("sem reserva");
  await bd.update(reservas).set({ notas: "Pediu berço." }).where(eq(reservas.id, linha.id));
  await bd.insert(emails).values({ reservaId: linha.id, tipo: "teste", destinatario: `${nome.toLowerCase()}@example.com`, idioma: "pt" });
  return linha;
}

const hospede = async (id: string) => (await bd.select().from(hospedes).where(eq(hospedes.id, id)))[0]!;
const daReserva = async (id: string) => (await bd.select().from(reservas).where(eq(reservas.id, id)))[0]!;

describe("conservação dos dados das reservas", () => {
  it("contactos e mensagens apagados 2 anos depois da saída; nome 10 anos depois", async () => {
    const r = await reserva("2026-12-11", "2026-12-14", "Ana");

    expect(await aplicarConservacao(bd, em("2028-12-13"))).toEqual({ contactos: 0, nomes: 0 });
    expect((await hospede(r.hospedeId!)).email).toBe("ana@example.com");

    expect(await aplicarConservacao(bd, em("2028-12-14"))).toEqual({ contactos: 1, nomes: 0 });
    const h = await hospede(r.hospedeId!);
    expect(h).toMatchObject({ nome: "Ana", email: null, telemovel: null, pais: "PT" });
    expect(await daReserva(r.id)).toMatchObject({ mensagem: null, notas: null, totalCent: r.totalCent });
    const [email] = await bd.select().from(emails).where(eq(emails.reservaId, r.id));
    expect(email?.destinatario).toBe(APAGADO);

    // Repetir não muda nada.
    expect(await aplicarConservacao(bd, em("2029-01-01"))).toEqual({ contactos: 0, nomes: 0 });

    expect(await aplicarConservacao(bd, em("2036-12-14"))).toEqual({ contactos: 0, nomes: 1 });
    expect(await hospede(r.hospedeId!)).toMatchObject({ nome: APAGADO, pais: null });
    // A reserva (datas, valores) fica para a contabilidade.
    expect(await daReserva(r.id)).toMatchObject({ entrada: "2026-12-11", totalCent: r.totalCent });
  });

  it("um hóspede que voltou só perde os contactos depois da última estadia", async () => {
    const antiga = await reserva("2026-12-11", "2026-12-14", "Rui");
    const recente = await reserva("2027-06-01", "2027-06-05", "Rui");
    await bd.update(reservas).set({ hospedeId: antiga.hospedeId }).where(eq(reservas.id, recente.id));

    await aplicarConservacao(bd, em("2029-01-01"));
    expect((await hospede(antiga.hospedeId!)).email).toBe("rui@example.com");
    // As mensagens da estadia antiga já saíram; as da recente ficam.
    expect((await daReserva(antiga.id)).mensagem).toBeNull();
    expect((await daReserva(recente.id)).mensagem).toBe("Chegamos tarde.");

    await aplicarConservacao(bd, em("2029-06-05"));
    expect((await hospede(antiga.hospedeId!)).email).toBeNull();
  });
});
