import { expect, test } from "@playwright/test";
import { diaEmLisboa, somarDias } from "@/lib/datas";

// Dados preparados em tests/e2e/preparar.ts: base 95 €, sexta e sábado 110 €, limpeza 35 €,
// e um período ocupado de 3 noites a começar daqui a 3 dias.

test("o calendário risca as noites ocupadas que vêm da base de dados", async ({ page }) => {
  await page.goto("/");
  const hoje = diaEmLisboa();
  for (const d of [3, 4, 5]) {
    await expect(page.locator(`[data-dia="${somarDias(hoje, d)}"]`)).toHaveAttribute("data-estado", "ocupado");
  }
  // O dia de saída fica livre para outra entrada.
  await expect(page.locator(`[data-dia="${somarDias(hoje, 6)}"]`)).toHaveAttribute("data-estado", "livre");
  await expect(page.locator(`[data-dia="${somarDias(hoje, 2)}"]`)).toHaveAttribute("data-estado", "livre");
  await expect(page.locator(`[data-dia="${somarDias(hoje, 3)}"]`)).toContainText("ocupado");
});

test("preço desde e condições vêm das definições", async ({ page }) => {
  await page.goto("/");
  const disponibilidade = page.locator("#disponibilidade");
  await expect(disponibilidade).toContainText(/Desde\s*95\s*€\s*por noite/);
  await expect(disponibilidade).toContainText("Estadia mínima de 2 noites");
  await expect(disponibilidade).toContainText("Entrada a partir das 16h, saída até às 11h");
  await expect(disponibilidade).toContainText("Reembolso total até 7 dias antes da entrada");

  await page.goto("/en");
  await expect(page.locator("#disponibilidade")).toContainText(/From\s*€95\s*per night/);
  await expect(page.locator("#disponibilidade")).toContainText("Check-in from 4 pm, check-out by 11 am");
});

test("termos e A Casa mostram as condições em vigor", async ({ page }) => {
  await page.goto("/termos");
  await expect(page.locator("article")).toContainText("Reembolso total até 7 dias antes da data de entrada");
  await expect(page.locator("article")).toContainText("Lotação máxima: 4 hóspedes");
  await page.goto("/a-casa");
  await expect(page.locator("#regras").locator("..")).toContainText("Entrada a partir das 16h, saída até às 11h.");
});

test("telemóvel: a barra Reservar mostra o preço desde", async ({ page, isMobile }) => {
  test.skip(!isMobile, "só no telemóvel");
  await page.goto("/a-casa");
  await expect(page.locator("[data-barra-reservar]")).toContainText(/Desde\s*95\s*€\s*\/ noite/);
});
