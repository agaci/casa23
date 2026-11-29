import { describe, expect, it } from "vitest";
import { parseEnv } from "@/lib/env-schema";

const valido = {
  DATABASE_URL: "postgres://u:p@127.0.0.1:5433/casa23",
  SITE_URL: "https://exemplo.pt",
  SEGREDO_TOKENS: "x".repeat(40),
  BETTER_AUTH_SECRET: "y".repeat(40),
  SIBA_CHAVE: "Y2hhdmUtZGUtdGVzdGVzLTMyLWJ5dGVzLW5hby11c2E",
};

describe("parseEnv", () => {
  it("aceita uma configuração válida", () => {
    expect(parseEnv(valido)).toMatchObject({ ...valido, NODE_ENV: "development" });
  });

  it("recusa DATABASE_URL que não seja postgres", () => {
    expect(() => parseEnv({ ...valido, DATABASE_URL: "mongodb://x" })).toThrow(/DATABASE_URL/);
  });

  it("exige SIBA_CHAVE com 32 bytes (base64url)", () => {
    expect(() => parseEnv({ ...valido, SIBA_CHAVE: undefined })).toThrow(/SIBA_CHAVE/);
    expect(() => parseEnv({ ...valido, SIBA_CHAVE: "curta" })).toThrow(/SIBA_CHAVE/);
  });

  it("recusa SITE_URL com barra no fim", () => {
    expect(() => parseEnv({ ...valido, SITE_URL: "https://exemplo.pt/" })).toThrow(/SITE_URL/);
  });

  it("emails: por omissão nenhum sai (ficheiro); resend sem chave não impede o arranque", () => {
    expect(parseEnv(valido).EMAIL_TRANSPORTE).toBe("ficheiro");
    // A app arranca; os emails esperam na fila e o painel avisa (ver tests/integracao/emails.test.ts).
    expect(parseEnv({ ...valido, EMAIL_TRANSPORTE: "resend" }).EMAIL_TRANSPORTE).toBe("resend");
    expect(parseEnv({ ...valido, EMAIL_TRANSPORTE: "resend", RESEND_API_KEY: "re_x", EMAIL_REMETENTE: "a@b.pt" }).EMAIL_TRANSPORTE).toBe("resend");
  });

  it("recusa SEGREDO_TOKENS curto", () => {
    expect(() => parseEnv({ ...valido, SEGREDO_TOKENS: "curto" })).toThrow(/SEGREDO_TOKENS/);
  });

  it("nunca inclui valores na mensagem de erro", () => {
    const segredo = "postgres-nao://segredo-123";
    try {
      parseEnv({ ...valido, DATABASE_URL: segredo });
    } catch (e) {
      expect(String(e)).not.toContain("segredo-123");
    }
  });
});
