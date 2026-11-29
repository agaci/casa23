import { existsSync } from "node:fs";
import path from "node:path";
import EmbeddedPostgres from "embedded-postgres";
import pg from "pg";

/**
 * PostgreSQL local para desenvolvimento, sem Docker nem instalação no sistema
 * (binários do pacote embedded-postgres, versão principal igual à de produção).
 * Dados em .data/postgres (fora do Git).
 */
export async function startDevDatabase(databaseUrl: string): Promise<() => Promise<void>> {
  const url = new URL(databaseUrl);
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error("A base de dados de desenvolvimento só corre em 127.0.0.1.");
  }
  const user = decodeURIComponent(url.username);
  const password = decodeURIComponent(url.password);
  const port = Number(url.port || 5432);
  const database = url.pathname.replace(/^\//, "");
  const databaseDir = path.resolve(".data/postgres");

  // Já a correr (por exemplo, `pnpm dev` aberto noutro terminal)? Reutiliza.
  const probe = new pg.Client({ host: "127.0.0.1", port, user, password, database: "postgres" });
  try {
    await probe.connect();
    await probe.end();
    console.log(`[casa23] PostgreSQL já está a correr em 127.0.0.1:${port}; a reutilizar.`);
    await criarBaseSeFaltar({ port, user, password, database });
    return async () => {};
  } catch {
    await probe.end().catch(() => {});
  }

  const server = new EmbeddedPostgres({
    databaseDir,
    port,
    user,
    password,
    authMethod: "scram-sha-256",
    persistent: true,
    initdbFlags: ["--encoding=UTF8", "--no-locale"],
    postgresFlags: ["-c", "listen_addresses=127.0.0.1", "-c", "TimeZone=UTC"],
    onLog: () => {},
    onError: (e) => console.error("[postgres]", e),
  });

  if (!existsSync(path.join(databaseDir, "PG_VERSION"))) {
    console.log("[casa23] A criar o PostgreSQL local em .data/postgres ...");
    await server.initialise();
  }
  await server.start();

  await criarBaseSeFaltar({ port, user, password, database });
  console.log(`[casa23] PostgreSQL pronto em 127.0.0.1:${port}`);
  return () => server.stop();
}

async function criarBaseSeFaltar(o: { port: number; user: string; password: string; database: string }) {
  const admin = new pg.Client({ host: "127.0.0.1", port: o.port, user: o.user, password: o.password, database: "postgres" });
  await admin.connect();
  try {
    const exists = await admin.query("select 1 from pg_database where datname = $1", [o.database]);
    if (exists.rowCount === 0) {
      await admin.query(`create database "${o.database.replaceAll('"', "")}"`);
      console.log(`[casa23] Base de dados "${o.database}" criada.`);
    }
  } finally {
    await admin.end();
  }
}
