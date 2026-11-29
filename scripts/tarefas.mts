// `pnpm tarefas`: uma ronda das tarefas agendadas, já (base local). `--airbnb` força a leitura do Airbnb.

import { drizzle } from "drizzle-orm/node-postgres";
import pg from "pg";
import * as schema from "../src/db/schema.ts";
import { correrTarefas } from "../src/tarefas/correr.ts";
import { loadDotEnv } from "./env.mts";

loadDotEnv();
const pool = new pg.Pool({ connectionString: process.env.DATABASE_URL, max: 4 });
try {
  const relatorio = await correrTarefas(drizzle({ client: pool, schema }), { forcarAirbnb: process.argv.includes("--airbnb") });
  console.log(JSON.stringify(relatorio, null, 2));
} finally {
  await pool.end();
}
