// Worker: chama a rota interna das tarefas de 5 em 5 minutos (contentor próprio, mesma imagem da app).
// Variáveis: APP_URL (ex.: http://app:3000), TAREFAS_SEGREDO, INTERVALO_MIN (por omissão 5).
// JavaScript simples, sem dependências: corre com `node worker.mjs` na imagem de produção.

const url = `${process.env.APP_URL ?? "http://127.0.0.1:3000"}/api/tarefas`;
const segredo = process.env.TAREFAS_SEGREDO;
const intervalo = Number(process.env.INTERVALO_MIN || 5) * 60_000;
if (!segredo) {
  console.error("[worker] Falta TAREFAS_SEGREDO");
  process.exit(1);
}

async function ronda() {
  try {
    const r = await fetch(url, { method: "POST", headers: { authorization: `Bearer ${segredo}` }, signal: AbortSignal.timeout(120_000) });
    const corpo = await r.json().catch(() => ({}));
    if (!r.ok) console.error(`[worker] ${new Date().toISOString()} HTTP ${r.status}`);
    else if (corpo.ocupado) console.log(`[worker] ${new Date().toISOString()} ronda anterior ainda a correr`);
    else console.log(`[worker] ${new Date().toISOString()} airbnb=${typeof corpo.airbnb === "string" ? corpo.airbnb : corpo.airbnb?.ok ? "ok" : "falhou"} emails=${corpo.emails ?? 0}`);
  } catch (e) {
    // Sem dados pessoais nem o segredo no registo.
    console.error(`[worker] ${new Date().toISOString()} falhou: ${e instanceof Error ? e.name : "erro"}`);
  }
}

await ronda();
setInterval(ronda, intervalo);
