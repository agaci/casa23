/**
 * Um só comando para desenvolvimento:
 *   pnpm dev        PostgreSQL local + migrações + next dev
 *   pnpm start:local PostgreSQL local + migrações + servidor standalone (depois de pnpm build),
 *                    tal como corre no Docker; porta em PORT (por omissão 3000)
 *   pnpm db         só PostgreSQL local + migrações (fica a correr)
 */
import { spawn, type ChildProcess } from "node:child_process";
import { cpSync, existsSync } from "node:fs";
import path from "node:path";
import { createRequire } from "node:module";
import { startDevDatabase } from "./dev-db.mts";
import { loadDotEnv } from "./env.mts";
import { runMigrations } from "./migrate-lib.mts";

const mode = process.argv[2] ?? "dev";
if (!["dev", "start", "db"].includes(mode)) {
  console.error(`Modo desconhecido: ${mode}`);
  process.exit(1);
}

loadDotEnv();
const databaseUrl = process.env.DATABASE_URL!;
const stopDb = await startDevDatabase(databaseUrl);
await runMigrations(databaseUrl);

let stopping = false;
let child: ChildProcess | undefined;
async function shutdown(code: number) {
  if (stopping) return;
  stopping = true;
  if (child && child.exitCode === null) child.kill();
  await stopDb().catch(() => {});
  process.exit(code);
}
process.on("SIGINT", () => void shutdown(0));
process.on("SIGTERM", () => void shutdown(0));

if (mode === "db") {
  console.log("[casa23] Base de dados a correr. Ctrl+C para parar.");
} else if (mode === "start") {
  const standalone = ".next/standalone";
  if (!existsSync(`${standalone}/server.js`)) {
    console.error("[casa23] Falta a compilação. Corre primeiro: pnpm build");
    await shutdown(1);
  }
  // O servidor standalone não inclui estes ficheiros (ver Dockerfile).
  cpSync(".next/static", `${standalone}/.next/static`, { recursive: true });
  if (existsSync("public")) cpSync("public", `${standalone}/public`, { recursive: true });
  child = spawn(process.execPath, [`${standalone}/server.js`], {
    stdio: "inherit",
    // HOSTNAME tem de ser 0.0.0.0: com 127.0.0.1 o servidor standalone gera
    // reescritas absolutas para "localhost" e o encaminhamento de idiomas entra em ciclo.
    // (O Docker também define HOSTNAME; ver Dockerfile.)
    // O servidor standalone muda de pasta (.next/standalone): a pasta dos emails tem de ser absoluta.
    env: { ...process.env, HOSTNAME: "0.0.0.0", EMAIL_DIR: path.resolve(process.env.EMAIL_DIR || ".data/emails") },
  });
  child.on("exit", (code) => void shutdown(code ?? 0));
} else {
  const nextBin = createRequire(import.meta.url).resolve("next/dist/bin/next");
  child = spawn(process.execPath, [nextBin, "dev", ...process.argv.slice(3)], {
    stdio: "inherit",
    env: process.env,
  });
  child.on("exit", (code) => void shutdown(code ?? 0));

  // Tarefas agendadas também em desenvolvimento (como o worker em produção): a primeira ao fim de 1 min.
  const porta = process.env.PORT ?? "3000";
  const ronda = () =>
    fetch(`http://127.0.0.1:${porta}/api/tarefas`, {
      method: "POST",
      headers: { authorization: `Bearer ${process.env.TAREFAS_SEGREDO}` },
      signal: AbortSignal.timeout(120_000),
    })
      .then((r) => (r.ok ? undefined : console.error(`[casa23] Tarefas: HTTP ${r.status}`)))
      .catch(() => console.error("[casa23] Tarefas: o servidor não respondeu"));
  setTimeout(() => {
    void ronda();
    setInterval(() => void ronda(), 5 * 60_000).unref();
  }, 60_000).unref();
}
