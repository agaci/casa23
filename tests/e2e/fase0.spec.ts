import { expect, test } from "@playwright/test";

test("/api/health responde com a base de dados ligada", async ({ request }) => {
  const res = await request.get("/api/health");
  expect(res.status()).toBe(200);
  expect(res.headers()["cache-control"]).toContain("no-store");
  expect(await res.json()).toEqual({ status: "ok", database: "ok" });
});

const idiomas = [
  { caminho: "/", lang: "pt-PT", titulo: "Por dentro, luz." },
  { caminho: "/en", lang: "en", titulo: "Inside, light." },
  { caminho: "/es", lang: "es", titulo: "Dentro, luz." },
];

for (const { caminho, lang, titulo } of idiomas) {
  test(`página inicial em ${lang}`, async ({ page }) => {
    await page.goto(caminho);
    await expect(page.locator("html")).toHaveAttribute("lang", lang);
    await expect(page.getByRole("heading", { level: 1 })).toContainText(titulo);
  });
}

test("sem pedidos a servidores externos e com as fontes locais carregadas", async ({ page, baseURL }) => {
  const externos: string[] = [];
  page.on("request", (req) => {
    const url = req.url();
    if (!url.startsWith(baseURL!) && !url.startsWith("data:")) externos.push(url);
  });
  await page.goto("/");
  await page.waitForLoadState("networkidle");
  expect(externos).toEqual([]);

  const familias = await page.evaluate(async () => {
    await document.fonts.ready;
    return [...document.fonts].filter((f) => f.status === "loaded").map((f) => f.family);
  });
  expect(familias.some((f) => /fraunces/i.test(f))).toBe(true);
  expect(familias.some((f) => /manrope/i.test(f))).toBe(true);
});

test("visitante com o navegador em espanhol entra em /es", async ({ browser }) => {
  const context = await browser.newContext({ locale: "es-ES" });
  const page = await context.newPage();
  await page.goto("/");
  await expect(page).toHaveURL(/\/es$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
  await context.close();
});

test("mudar de idioma leva a /en", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "English" }).click();
  await expect(page).toHaveURL(/\/en$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});

test("/admin não é indexado", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
});

test("ícones existem (o /favicon.ico não pode cair na rota de idiomas)", async ({ request }) => {
  const ico = await request.get("/favicon.ico");
  expect(ico.status()).toBe(200);
  expect(ico.headers()["content-type"]).toContain("image/x-icon");
  const svg = await request.get("/icon.svg");
  expect(svg.status()).toBe(200);
  expect(svg.headers()["content-type"]).toContain("image/svg+xml");
});

test("página de tokens não existe em produção", async ({ request }) => {
  expect((await request.get("/tokens")).status()).toBe(404);
});
