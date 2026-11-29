import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("next/headers", () => ({ headers: async () => new Headers() }));

const { dentroDoLimite, limparLimites } = await import("@/servidor/limite");
const { transporteDoAmbiente } = await import("@/emails/envio");

describe("limite de pedidos por visitante", () => {
  it("5 por hora; a seguir recusa; passada a hora volta a aceitar", () => {
    limparLimites();
    const t0 = Date.UTC(2026, 10, 28, 12);
    for (let i = 0; i < 5; i++) expect(dentroDoLimite("ip:1", t0 + i)).toBe(true);
    expect(dentroDoLimite("ip:1", t0 + 10)).toBe(false);
    expect(dentroDoLimite("ip:2", t0 + 10)).toBe(true); // outro visitante não é afectado
    expect(dentroDoLimite("ip:1", t0 + 60 * 60 * 1000 + 1)).toBe(true);
  });
});

describe("transporte de email", () => {
  it("por omissão nenhum email sai: ficam em ficheiros", () => {
    const antes = process.env.EMAIL_TRANSPORTE;
    delete process.env.EMAIL_TRANSPORTE;
    expect(transporteDoAmbiente()?.nome).toBe("ficheiro");
    if (antes === undefined) delete process.env.EMAIL_TRANSPORTE;
    else process.env.EMAIL_TRANSPORTE = antes;
  });

  it("resend sem chave nem remetente: sem transporte (os emails esperam), sem impedir o arranque", () => {
    const antes = { ...process.env };
    process.env.EMAIL_TRANSPORTE = "resend";
    delete process.env.RESEND_API_KEY;
    expect(transporteDoAmbiente()).toBeNull();
    process.env.RESEND_API_KEY = "re_teste";
    process.env.EMAIL_REMETENTE = "Casa 23 <reservas@exemplo.pt>";
    expect(transporteDoAmbiente()?.nome).toBe("resend");
    process.env = antes;
  });
});

describe("palavra-passe do painel", () => {
  it("pelo menos 12 caracteres e 6 diferentes", async () => {
    const { problemaPalavraPasse } = await import("@/auth/palavra-passe");
    expect(problemaPalavraPasse("curta")).toMatch(/12 caracteres/);
    expect(problemaPalavraPasse("111111111111")).toMatch(/demasiado fácil/);
    expect(problemaPalavraPasse("abcabcabcabc")).toMatch(/demasiado fácil/);
    expect(problemaPalavraPasse("palavra-passe-dos-testes-23")).toBeNull();
    expect(problemaPalavraPasse("casa azul junto ao lago")).toBeNull();
  });
});
