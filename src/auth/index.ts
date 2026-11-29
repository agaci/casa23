import "server-only";
import { db } from "@/db";
import * as schema from "@/db/schema";
import { criarAuth, type Auth } from "./configuracao";

// Criada no primeiro uso (não na compilação, que não tem o segredo nem a base de dados).
const global = globalThis as unknown as { casa23Auth?: Auth };

export function auth(): Auth {
  return (global.casa23Auth ??= criarAuth(db() as never, schema));
}
