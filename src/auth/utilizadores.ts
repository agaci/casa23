import { drizzle } from "drizzle-orm/node-postgres";
import { eq } from "drizzle-orm";
import pg from "pg";
import * as schema from "@/db/schema";
import { criarAuth } from "./configuracao";

// Criação de utilizadores e reposição do segundo factor: só por comando no servidor (pnpm admin:*).

export async function criarProprietario(databaseUrl: string, email: string, nome: string, palavraPasse: string) {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 2 });
  try {
    const bd = drizzle({ client: pool, schema });
    const auth = criarAuth(bd as never, schema);
    const ctx = await auth.$context;
    if (palavraPasse.length < ctx.password.config.minPasswordLength) {
      throw new Error(`A palavra-passe tem de ter pelo menos ${ctx.password.config.minPasswordLength} caracteres.`);
    }
    const [existe] = await bd.select().from(schema.utilizadores).where(eq(schema.utilizadores.email, email.toLowerCase()));
    if (existe) throw new Error(`Já existe um utilizador com o email ${email}.`);
    const utilizador = await ctx.internalAdapter.createUser({ email: email.toLowerCase(), name: nome, emailVerified: true, perfil: "proprietario" }, { method: "admin" });
    await ctx.internalAdapter.linkAccount({
      userId: utilizador.id,
      providerId: "credential",
      accountId: utilizador.id,
      password: await ctx.password.hash(palavraPasse),
    });
    return utilizador.id;
  } finally {
    await pool.end();
  }
}

export async function reporDoisFactores(databaseUrl: string, email: string) {
  const pool = new pg.Pool({ connectionString: databaseUrl, max: 1 });
  try {
    const bd = drizzle({ client: pool, schema });
    const [u] = await bd.select().from(schema.utilizadores).where(eq(schema.utilizadores.email, email.toLowerCase()));
    if (!u) throw new Error(`Não existe utilizador com o email ${email}.`);
    await bd.delete(schema.doisFactores).where(eq(schema.doisFactores.userId, u.id));
    await bd.update(schema.utilizadores).set({ twoFactorEnabled: false }).where(eq(schema.utilizadores.id, u.id));
    await bd.delete(schema.sessoes).where(eq(schema.sessoes.userId, u.id));
  } finally {
    await pool.end();
  }
}

