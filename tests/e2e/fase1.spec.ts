import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";

const PAGINAS = [
  { pt: "/", en: "/en", es: "/es" },
  { pt: "/a-casa", en: "/en/the-house", es: "/es/la-casa" },
  { pt: "/experiencia", en: "/en/experience", es: "/es/experiencia" },
  { pt: "/termos", en: "/en/terms", es: "/es/terminos" },
  { pt: "/privacidade", en: "/en/privacy", es: "/es/privacidad" },
];
const LANG = { pt: "pt-PT", en: "en", es: "es" } as const;
const todas = PAGINAS.flatMap((p) => (["pt", "en", "es"] as const).map((l) => ({ url: p[l], lang: LANG[l] })));

async function percorrer(page: Page) {
  // Desce até ao fim (carrega as imagens "lazy" e mostra a barra Reservar) e volta ao topo.
  await page.evaluate(async () => {
    for (let y = 0; y < document.body.scrollHeight; y += 500) {
      window.scrollTo(0, y);
      await new Promise((r) => setTimeout(r, 30));
    }
  });
}

test.describe("páginas nos três idiomas", () => {
  for (const { url, lang } of todas) {
    test(`${url}`, async ({ page }) => {
      const res = await page.goto(url);
      expect(res?.status()).toBe(200);
      await expect(page.locator("html")).toHaveAttribute("lang", lang);
      await expect(page.getByRole("heading", { level: 1 })).toHaveCount(1);
      // Rodapé legal em todas as páginas.
      const rodape = page.locator("footer");
      await expect(rodape.getByRole("link", { name: /Livro de Reclama/ })).toHaveAttribute("href", "https://www.livroreclamacoes.pt");
      await expect(rodape).toContainText("RNAL");
    });
  }
});

test("acessibilidade (WCAG 2.1 AA) em todas as páginas em PT", async ({ page }) => {
  test.setTimeout(90_000); // cinco páginas, cada uma analisada pelo axe
  for (const { pt } of PAGINAS) {
    await page.goto(pt);
    await percorrer(page);
    const resultado = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
    const problemas = resultado.violations.map((v) => `${pt}: ${v.id} (${v.nodes.length}) ${v.nodes[0]?.target}`);
    expect(problemas).toEqual([]);
  }
});

test("sem pedidos a servidores externos e todas as imagens com texto alternativo", async ({ page, baseURL }) => {
  const externos: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(baseURL!) && !r.url().startsWith("data:")) externos.push(r.url());
  });
  for (const { pt } of PAGINAS) {
    await page.goto(pt);
    await percorrer(page);
    const semAlt = await page.locator("img:not([alt]), img[alt='']").count();
    expect(semAlt, `${pt}: imagens sem alt`).toBe(0);
  }
  await page.waitForLoadState("networkidle");
  expect(externos).toEqual([]);
});

test("imagens servidas em AVIF ou WebP, nunca o original", async ({ page }) => {
  const tipos = new Set<string>();
  page.on("response", (r) => {
    if (r.url().includes("/fotos/")) tipos.add(r.headers()["content-type"] ?? "");
  });
  await page.goto("/");
  await percorrer(page);
  await page.waitForLoadState("networkidle");
  expect([...tipos].length).toBeGreaterThan(0);
  expect([...tipos].every((t) => t === "image/avif" || t === "image/webp")).toBe(true);
});

test("lotação pública de 4 e nenhum sofá-cama no site", async ({ page }) => {
  await page.goto("/");
  const opcoes = await page.locator("select[name=hospedes] option").allTextContents();
  expect(opcoes).toEqual(["1 hóspede", "2 hóspedes", "3 hóspedes", "4 hóspedes"]);
  for (const url of ["/", "/a-casa", "/en/the-house", "/es/la-casa", "/termos"]) {
    await page.goto(url);
    const texto = (await page.locator("body").innerText()).toLowerCase();
    expect(texto).not.toMatch(/sofá-cama|sofa bed|sofá cama|[56] (hóspedes|guests|huéspedes)/);
  }
});

test("galeria abre em ecrã inteiro, navega e fecha com Esc", async ({ page }) => {
  await page.goto("/");
  const abrir = page.getByRole("button", { name: /Ver em ecrã inteiro/ }).filter({ visible: true }).first();
  await abrir.click();
  const dialogo = page.getByRole("dialog");
  await expect(dialogo).toBeVisible();
  await expect(dialogo).toContainText(/1 de \d+/);
  const total = Number((await dialogo.textContent())!.match(/1 de (\d+)/)![1]);
  expect(total).toBeGreaterThan(2);
  await page.keyboard.press("ArrowRight");
  await expect(dialogo).toContainText(`2 de ${total}`);
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowLeft");
  await expect(dialogo).toContainText(`${total} de ${total}`);
  await page.keyboard.press("ArrowRight");
  await expect(dialogo).toContainText(`1 de ${total}`);
  await page.keyboard.press("Escape");
  await expect(dialogo).toBeHidden();
  await expect(abrir).toBeFocused();
});

test("selo da classificação no Airbnb no topo, nos três idiomas", async ({ page }) => {
  await page.goto("/");
  await expect(page.locator("#titulo-topo").locator("xpath=..").locator("[data-selo]")).toContainText("5,0 · 23 avaliações no Airbnb · Favorito dos hóspedes");
  await page.goto("/en");
  await expect(page.locator("[data-selo]").first()).toContainText("5.0 · 23 reviews on Airbnb · Guest favourite");
  await page.goto("/es");
  await expect(page.locator("[data-selo]").first()).toContainText("5,0 · 23 reseñas en Airbnb · Favorito de los huéspedes");
  // Sem ligação para o Airbnb.
  await expect(page.locator("[data-selo] a")).toHaveCount(0);
});

test("app: manifesto, service worker, página Sem ligação e nenhuma página guardada no aparelho", async ({ page, context, request }) => {
  const manifesto = await (await request.get("/pwa/manifest.webmanifest")).json();
  expect(manifesto).toMatchObject({ start_url: "/", scope: "/", display: "standalone" });
  expect(manifesto.icons.map((i: { sizes: string }) => i.sizes)).toEqual(expect.arrayContaining(["192x192", "512x512"]));

  await page.goto("/");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/pwa/manifest.webmanifest");
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => undefined));
  await page.goto("/a-casa"); // já controlada pelo service worker: guarda fotografias e ficheiros fixos

  await context.setOffline(true);
  await page.goto("/experiencia").catch(() => {});
  await expect(page.getByRole("heading", { name: "Sem ligação" })).toBeVisible();
  await context.setOffline(false);

  const guardados = await page.evaluate(async () => {
    const caminhos: string[] = [];
    for (const nome of await caches.keys()) {
      const cache = await caches.open(nome);
      for (const pedido of await cache.keys()) caminhos.push(new URL(pedido.url).pathname);
    }
    return caminhos;
  });
  expect(guardados).toContain("/pwa/sem-ligacao.html");
  expect(guardados.filter((c) => !/^\/(_next\/static|fotos|mapa|pwa|painel)\//.test(c))).toEqual([]);
});

test("cookies: nenhum ao visitar; só o técnico do idioma ao mudar de idioma (política de privacidade)", async ({ page, context }) => {
  for (const url of ["/", "/a-casa", "/experiencia", "/reservar", "/termos", "/privacidade"]) await page.goto(url);
  expect((await context.cookies()).map((c) => c.name)).toEqual([]);
  await page.goto("/");
  await page.getByRole("link", { name: /English/ }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/\/en$/);
  const cookies = await context.cookies();
  expect(cookies.map((c) => c.name)).toEqual(["NEXT_LOCALE"]);
  expect(cookies[0]!.expires).toBe(-1); // de sessão: apaga-se ao fechar o navegador
});

test("política de conteúdo (CSP) presente e sem bloqueios nas páginas principais", async ({ page }) => {
  const bloqueios: string[] = [];
  page.on("console", (m) => {
    if (/Content Security Policy|Content-Security-Policy/i.test(m.text())) bloqueios.push(`${page.url()}: ${m.text()}`);
  });
  const resposta = await page.goto("/");
  expect(resposta?.headers()["content-security-policy"]).toContain("frame-ancestors 'none'");
  expect(resposta?.headers()["x-content-type-options"]).toBe("nosniff");
  for (const url of ["/a-casa", "/experiencia", "/reservar", "/termos", "/admin/entrar"]) {
    await page.goto(url);
    await page.waitForLoadState("networkidle");
  }
  expect(bloqueios).toEqual([]);
});

test("Onde fica: mapa ilustrado servido pelo próprio site, com a nota do OpenStreetMap", async ({ page, baseURL }) => {
  const pedidosExternos: string[] = [];
  page.on("request", (r) => {
    if (!r.url().startsWith(baseURL!) && !r.url().startsWith("data:")) pedidosExternos.push(r.url());
  });
  await page.goto("/");
  const mapa = page.locator("[data-mapa] img");
  await mapa.scrollIntoViewIfNeeded();
  await expect(mapa).toHaveAttribute("src", /^\/mapa\/mapa\.[0-9a-f]{10}\.svg$/);
  await expect.poll(() => mapa.evaluate((i: HTMLImageElement) => i.complete && i.naturalWidth > 0)).toBe(true);
  await expect(page.locator("[data-mapa]")).toContainText("Tapada Grande");
  await expect(page.getByRole("link", { name: /colaboradores do OpenStreetMap/ })).toHaveAttribute("href", "https://www.openstreetmap.org/copyright");
  expect(pedidosExternos).toEqual([]);
});

test("todas as fotografias publicadas: nenhum espaço reservado", async ({ page }) => {
  for (const url of ["/", "/a-casa", "/experiencia"]) {
    await page.goto(url);
    await expect(page.locator("main img").first()).toBeAttached();
    await expect(page.getByText("[FOTO:")).toHaveCount(0);
  }
});

test("navegar pela ligação e mudar de idioma mantém a página", async ({ page }) => {
  await page.goto("/");
  await page.getByRole("link", { name: "Conhecer a casa" }).click();
  await expect(page).toHaveURL(/\/a-casa$/);
  await expect(page.getByRole("heading", { level: 1 })).toContainText("Duas casas de mineiro");
  await page.getByRole("link", { name: /Español/ }).click();
  await expect(page).toHaveURL(/\/es\/la-casa$/);
  await expect(page.locator("html")).toHaveAttribute("lang", "es");
});

test("endereços inexistentes respondem 404 com página própria", async ({ request }) => {
  for (const url of ["/nada", "/en/nada", "/es/a/b", "/x.php", "/fotos/nao-existe.webp"]) {
    const res = await request.get(url);
    expect(res.status(), url).toBe(404);
    const html = await res.text();
    expect(html, url).toContain("Página não encontrada");
    expect(html, url).toContain("Page not found");
    expect(html, url).toContain('content="noindex');
  }
});

test("SEO: canónico, hreflang, robots, sitemap e dados estruturados sem morada", async ({ page, request }) => {
  await page.goto("/en/the-house");
  await expect(page.locator('link[rel="canonical"]')).toHaveAttribute("href", /\/en\/the-house$/);
  await expect(page.locator('link[rel="alternate"][hreflang="pt-PT"]')).toHaveAttribute("href", /\/a-casa$/);
  await expect(page.locator('link[rel="alternate"][hreflang="es"]')).toHaveAttribute("href", /\/es\/la-casa$/);

  await page.goto("/termos");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);

  const robots = await (await request.get("/robots.txt")).text();
  expect(robots).toContain("Disallow: /admin");
  const sitemap = await (await request.get("/sitemap.xml")).text();
  expect(sitemap).toContain("/en/the-house");
  expect(sitemap).not.toContain("/termos");

  await page.goto("/");
  const ld = JSON.parse((await page.locator('script[type="application/ld+json"]').textContent())!);
  expect(ld["@type"]).toBe("LodgingBusiness");
  expect(ld.address.streetAddress).toBeUndefined();
  expect(ld.aggregateRating).toBeUndefined();
});

test.describe("telemóvel", () => {
  test.skip(({ isMobile }) => !isMobile, "só no telemóvel");

  test("barra Reservar aparece depois da pesquisa do topo e está sempre nas páginas interiores", async ({ page }) => {
    const barra = page.locator("[data-barra-reservar]");
    await page.goto("/");
    await expect(barra).toHaveAttribute("aria-hidden", "true");
    await page.locator("#casa").scrollIntoViewIfNeeded();
    await page.mouse.wheel(0, 600);
    await expect(barra).toHaveAttribute("aria-hidden", "false");
    await expect(barra.getByRole("link", { name: "Reservar" })).toBeVisible();

    await page.goto("/a-casa");
    await expect(barra).toHaveAttribute("aria-hidden", "false");
  });

  test("menu abre, navega e fecha", async ({ page }) => {
    await page.goto("/");
    await page.getByRole("button", { name: "Abrir menu" }).click();
    const menu = page.getByRole("dialog");
    await expect(menu).toBeVisible();
    await menu.getByRole("link", { name: "Experiência" }).click();
    await expect(page).toHaveURL(/\/experiencia$/);
    await expect(menu).toBeHidden();
  });

  test("alvos de toque com pelo menos 44 px", async ({ page }) => {
    await page.goto("/");
    const pequenos = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>("header a, header button, footer a, form button, form select")]
        .filter((e) => e.offsetParent !== null)
        .map((e) => ({ e: e.textContent?.trim() || e.getAttribute("aria-label"), h: e.getBoundingClientRect().height }))
        .filter((x) => x.h < 44),
    );
    expect(pequenos).toEqual([]);
  });
});

test.describe("computador", () => {
  test.skip(({ isMobile }) => !!isMobile, "só no computador");

  test("menu completo no cabeçalho e sem barra Reservar", async ({ page }) => {
    await page.goto("/");
    const nav = page.getByRole("navigation", { name: "Navegação principal" }).first();
    for (const nome of ["A Casa", "Experiência", "Disponibilidade", "Contactos"]) {
      await expect(nav.getByRole("link", { name: nome })).toBeVisible();
    }
    await expect(page.locator("[data-barra-reservar]")).toBeHidden();
  });
});
