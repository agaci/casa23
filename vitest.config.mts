import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  // server-only só faz sentido no Next (impede importar no navegador); nos testes é um módulo vazio.
  resolve: { tsconfigPaths: true, alias: { "server-only": new URL("./tests/server-only-vazio.ts", import.meta.url).pathname.replace(/^\/([A-Za-z]:)/, "$1") } },
  test: {
    // Chave fixa só para testes (os tokens das reservas derivam dela).
    env: { BETTER_AUTH_SECRET: "segredo-de-testes-das-sessoes-0123456789abcdef", SEGREDO_TOKENS: "chave-de-testes-apenas-nao-usar-em-producao-0123456789", EMAIL_TRANSPORTE: "ficheiro", EMAIL_DIR: ".data/emails-testes", SIBA_CHAVE: "Y2hhdmUtZGUtdGVzdGVzLTMyLWJ5dGVzLW5hby11c2E" },
    projects: [
      {
        extends: true,
        test: {
          name: "unitarios",
          environment: "node",
          include: ["tests/unit/**/*.test.{ts,tsx}", "src/**/*.test.{ts,tsx}"],
        },
      },
      {
        // Com PostgreSQL real (base casa23_test, recriada em cada execução).
        extends: true,
        test: {
          name: "integracao",
          environment: "node",
          include: ["tests/integracao/**/*.test.ts"],
          globalSetup: ["tests/integracao/preparar.ts"],
          fileParallelism: false,
          testTimeout: 20_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
});
