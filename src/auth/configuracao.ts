import { betterAuth } from "better-auth";
import { drizzleAdapter } from "better-auth/adapters/drizzle";
import { nextCookies } from "better-auth/next-js";
import { twoFactor } from "better-auth/plugins";
import type { NodePgDatabase } from "drizzle-orm/node-postgres";

// Autenticação do painel (Better Auth). Sem registo público: o primeiro utilizador é criado por
// `pnpm admin:criar`. Palavra-passe + segundo factor (TOTP) obrigatório, com códigos de recuperação.

const DIA = 60 * 60 * 24;

export function criarAuth(bd: NodePgDatabase<Record<string, unknown>>, schema?: Record<string, unknown>) {
  return betterAuth({
    appName: "Casa 23",
    baseURL: process.env.SITE_URL,
    secret: process.env.BETTER_AUTH_SECRET,
    database: drizzleAdapter(bd, { provider: "pg", ...(schema ? { schema } : {}) }),
    telemetry: { enabled: false },
    // Produção: só pedidos vindos do SITE_URL. Desenvolvimento: também a origem do próprio pedido
    // (servidor de testes noutra porta) e a rede de casa (telemóvel em http://192.168.x.x:3000;
    // o Next.js dá ao pedido o endereço localhost, por isso a origem vem do cabeçalho Origin).
    trustedOrigins:
      process.env.NODE_ENV === "production"
        ? []
        : (pedido?: Request) => {
            if (!pedido) return [];
            const origem = pedido.headers.get("origin");
            const redeLocal = origem && /^http:\/\/192\.168\.\d{1,3}\.\d{1,3}(:\d+)?$/.test(origem) ? [origem] : [];
            return [new URL(pedido.url).origin, ...redeLocal];
          },
    user: {
      modelName: "utilizadores",
      additionalFields: {
        // proprietario: tudo; limpeza (v2): só tarefas de limpeza.
        perfil: { type: ["proprietario", "limpeza"], required: false, defaultValue: "proprietario", input: false },
      },
    },
    session: {
      modelName: "sessoes",
      // 30 dias, renovada com o uso (p): no telemóvel não pede login a toda a hora.
      expiresIn: 30 * DIA,
      updateAge: DIA,
    },
    account: { modelName: "contas" },
    verification: { modelName: "verificacoes" },
    emailAndPassword: { enabled: true, disableSignUp: true, minPasswordLength: 12 },
    rateLimit: {
      enabled: true,
      storage: "memory",
      customRules: {
        "/sign-in/email": { window: 60, max: 5 },
        "/two-factor/*": { window: 60, max: 5 },
      },
    },
    advanced: {
      cookiePrefix: "casa23",
      // Limite de tentativas por IP real: em produção vem de cf-connecting-ip (ver src/servidor/limite.ts).
      ...(process.env.IP_CABECALHO ? { ipAddress: { ipAddressHeaders: [process.env.IP_CABECALHO] } } : {}),
      useSecureCookies: process.env.NODE_ENV === "production" && process.env.SITE_URL?.startsWith("https://"),
    },
    plugins: [
      twoFactor({ issuer: "Casa 23", twoFactorTable: "doisFactores" }),
      // Tem de ser o último: deixa as acções do servidor gravar os cookies da sessão.
      nextCookies(),
    ],
  });
}

export type Auth = ReturnType<typeof criarAuth>;
