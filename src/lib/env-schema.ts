import { z } from "zod";

// Variáveis de ambiente do servidor. Validadas no arranque; nunca expostas ao navegador.
export const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  DATABASE_URL: z
    .string()
    .regex(/^postgres(ql)?:\/\//, "DATABASE_URL tem de ser um endereço postgres://"),
  SITE_URL: z.url().refine((v) => !v.endsWith("/"), "SITE_URL sem barra no fim"),
  SEGREDO_TOKENS: z.string().min(32, "SEGREDO_TOKENS com pelo menos 32 caracteres"),
  BETTER_AUTH_SECRET: z.string().min(32, "BETTER_AUTH_SECRET com pelo menos 32 caracteres"),
  /** Chave de cifra dos dados do check-in: 32 bytes em base64url (43 caracteres). */
  SIBA_CHAVE: z.string().regex(/^[A-Za-z0-9_-]{43}$/, "SIBA_CHAVE: 32 bytes em base64url (43 caracteres)"),
  /** ficheiro (por omissão): nenhum email sai; resend: envio real. */
  EMAIL_TRANSPORTE: z.enum(["ficheiro", "resend"]).default("ficheiro"),
  EMAIL_DIR: z.string().default(".data/emails"),
  RESEND_API_KEY: z.string().optional(),
  EMAIL_REMETENTE: z.string().optional(),
}).refine(
  (e) => e.EMAIL_TRANSPORTE !== "resend" || (!!e.RESEND_API_KEY && !!e.EMAIL_REMETENTE),
  { message: "EMAIL_TRANSPORTE=resend exige RESEND_API_KEY e EMAIL_REMETENTE", path: ["EMAIL_TRANSPORTE"] },
);

export type Env = z.infer<typeof envSchema>;

export function parseEnv(source: Record<string, string | undefined>): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    // Só os nomes e os motivos; nunca os valores (podem ser segredos).
    const problemas = result.error.issues
      .map((i) => `${i.path.join(".")}: ${i.message}`)
      .join("; ");
    throw new Error(`Configuração inválida no .env: ${problemas}`);
  }
  return result.data;
}
