import { writeFile } from "node:fs/promises";
import { expect, test } from "@playwright/test";
import { CHAVE_TOTP, codigoTotp, DONO, SESSAO_PAINEL } from "./bd-e2e";

// Primeiro login do proprietário: palavra-passe, activação obrigatória do segundo factor (TOTP)
// e entrada no painel. A sessão fica guardada para os testes do painel.

test("primeiro login: palavra-passe, activar o segundo factor, entrar", async ({ page }) => {
  await page.goto("/admin");
  await expect(page).toHaveURL(/\/admin\/entrar$/);

  await page.getByLabel("Email").fill(DONO.email);
  await page.getByLabel("Palavra-passe").fill(DONO.palavraPasse);
  await page.getByRole("button", { name: "Entrar" }).click();
  await expect(page).toHaveURL(/\/admin\/seguranca$/);

  // Sem segundo factor activo, o painel não abre.
  await page.goto("/admin/reservas");
  await expect(page).toHaveURL(/\/admin\/seguranca$/);

  await page.getByLabel("Palavra-passe").fill(DONO.palavraPasse);
  await page.getByRole("button", { name: "Continuar" }).click();
  const segredo = (await page.locator("[data-segredo]").textContent())!.trim();
  expect(segredo.length).toBeGreaterThan(15);
  await expect(page.locator("[data-codigos-recuperacao] li")).toHaveCount(10);

  await page.getByLabel("Código que aparece agora na aplicação").fill(codigoTotp(segredo));
  await page.getByRole("button", { name: "Activar e entrar" }).click();
  await expect(page).toHaveURL(/\/admin$/);
  await expect(page.getByRole("heading", { level: 1, name: "Hoje" })).toBeVisible();

  await writeFile(CHAVE_TOTP, segredo);
  await page.context().storageState({ path: SESSAO_PAINEL });
});
