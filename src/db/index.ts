import "server-only";
import { drizzle } from "drizzle-orm/node-postgres";
import { sql } from "drizzle-orm";
import { Pool } from "pg";
import { env } from "@/lib/env";
import * as schema from "./schema";

// Um único pool por processo (sobrevive ao recarregamento em desenvolvimento).
const globalForDb = globalThis as unknown as { casa23Pool?: Pool };

function pool(): Pool {
  globalForDb.casa23Pool ??= new Pool({
    connectionString: env().DATABASE_URL,
    max: 10,
    connectionTimeoutMillis: 3_000,
    idleTimeoutMillis: 30_000,
    application_name: "casa23",
  });
  return globalForDb.casa23Pool;
}

export function db() {
  return drizzle({ client: pool(), schema });
}

/** Verifica se a base de dados responde. Não lança excepções. */
export async function databaseIsUp(): Promise<boolean> {
  try {
    await db().execute(sql`select 1`);
    return true;
  } catch {
    return false;
  }
}
