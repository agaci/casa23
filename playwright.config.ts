import { mkdirSync } from "node:fs";
import path from "node:path";
import { defineConfig, devices } from "@playwright/test";
import { DIR_EMAILS_E2E, SESSAO_PAINEL, urlBdE2e } from "./tests/e2e/bd-e2e";

// Neste PC, o Chromium não consegue apagar o perfil temporário em %TEMP% ("Acesso negado"):
// o fecho do navegador bloqueia e o processo de teste morre, escondendo o erro real.
// Uma pasta temporária dentro do projecto (fora do Git) evita o problema.
if (process.platform === "win32") {
  const tmp = path.resolve(".data/tmp");
  mkdirSync(tmp, { recursive: true });
  process.env.TEMP = tmp;
  process.env.TMP = tmp;
}

// Testes de ponta a ponta sobre a compilação de produção (servidor standalone),
// numa porta própria para não colidir com o `pnpm dev`.
const PORT = 3923;
const baseURL = `http://127.0.0.1:${PORT}`;

const telemovel = { ...devices["Desktop Chrome"], viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true };
const computador = { ...devices["Desktop Chrome"], viewport: { width: 1280, height: 800 } };

export default defineConfig({
  testDir: "tests/e2e",
  // Depois de o servidor arrancar: põe dados conhecidos na base casa23_e2e.
  globalSetup: "./tests/e2e/preparar.ts",
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  reporter: [["list"]],
  // Este PC fica lento a compilar e a correr tudo: 10 s por verificação.
  expect: { timeout: 10_000 },
  use: { baseURL, trace: "retain-on-failure", locale: "pt-PT" },
  projects: [
    { name: "telemovel", use: telemovel, testIgnore: /reservas\.spec|painel\./ },
    { name: "computador", use: computador, testIgnore: /reservas\.spec|painel\./ },
    // Os testes de reserva partilham a base e a modalidade activa: correm um projecto de cada vez.
    { name: "reservas-telemovel", use: telemovel, testMatch: /reservas\.spec/ },
    { name: "reservas-computador", use: computador, testMatch: /reservas\.spec/, dependencies: ["reservas-telemovel"] },
    // Painel: entra uma vez (com segundo factor) e guarda a sessão; corre depois de tudo o resto,
    // porque muda preços, modalidade e definições que os outros testes lêem.
    {
      name: "painel-preparar",
      use: computador,
      testMatch: /painel\.setup/,
      dependencies: ["telemovel", "computador", "reservas-computador"],
    },
    {
      name: "painel-telemovel",
      use: { ...telemovel, storageState: SESSAO_PAINEL },
      testMatch: /painel\.spec/,
      dependencies: ["painel-preparar"],
    },
    {
      name: "painel-computador",
      use: { ...computador, storageState: SESSAO_PAINEL },
      testMatch: /painel\.spec/,
      dependencies: ["painel-telemovel"],
    },
  ],
  webServer: {
    // Compila com o SITE_URL dos testes (o mesmo com que corre): os endereços canónicos ficam escritos
    // nas páginas estáticas e o Better Auth só aceita pedidos vindos desse endereço.
    command: "pnpm build && pnpm start:local",
    url: `${baseURL}/api/health`,
    // Base própria dos testes (criada e migrada pelo arranque), para não tocar na de desenvolvimento.
    // SITE_URL do servidor de testes: o Better Auth só aceita pedidos vindos desse endereço.
    env: { PORT: String(PORT), DATABASE_URL: urlBdE2e(), EMAIL_DIR: DIR_EMAILS_E2E, LIMITE_RESERVAS_HORA: "100", SITE_URL: baseURL },
    reuseExistingServer: false,
    timeout: 600_000,
  },
});
