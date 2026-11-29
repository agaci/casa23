import { readdir, readFile } from "node:fs/promises";
import path from "node:path";
import AxeBuilder from "@axe-core/playwright";
import { expect, test, type Page } from "@playwright/test";
import { drizzle } from "drizzle-orm/node-postgres";
import { eq, sql } from "drizzle-orm";
import pg from "pg";
import * as schema from "@/db/schema";
import { enviarPendentes, transporteFicheiro } from "@/emails/envio";
import { diaEmLisboa, somarDias } from "@/lib/datas";
import { criarBloqueio, criarReserva, registarPagamento, transitarReserva } from "@/motor/reservas";
import { hashToken, tokenDaReserva } from "@/motor/token";
import { DIR_EMAILS_E2E, urlBdE2e } from "./bd-e2e";

// Percurso de reserva completo, contra o servidor de produção local e a base casa23_e2e.
// Corre primeiro no telemóvel e depois no computador (nunca ao mesmo tempo): ver playwright.config.ts.
// Cada projecto usa datas próprias, para as reservas de um não ocuparem as do outro.

test.describe.configure({ mode: "serial" });

const pool = new pg.Pool({ connectionString: urlBdE2e(), max: 3 });
const bd = drizzle({ client: pool, schema });
test.afterAll(() => pool.end());

const hoje = diaEmLisboa();
let base = 30;
test.beforeEach(({ isMobile }) => {
  base = isMobile ? 30 : 130;
});
const dia = (n: number) => somarDias(hoje, base + n);

async function emailsPara(para: string, tipo: string, esperar = true) {
  for (let i = 0; i < 40; i++) {
    const ficheiros = await readdir(DIR_EMAILS_E2E).catch(() => [] as string[]);
    const encontrados = [];
    for (const f of ficheiros.filter((x) => x.endsWith(".json"))) {
      const m = JSON.parse(await readFile(path.join(DIR_EMAILS_E2E, f), "utf8")) as { para: string; tipo: string; texto: string };
      if (m.para === para && m.tipo === tipo) encontrados.push(m);
    }
    if (encontrados.length || !esperar) return encontrados;
    await new Promise((r) => setTimeout(r, 250));
  }
  return [];
}

async function enviarEmailsDoTeste() {
  await enviarPendentes(bd, { transporte: transporteFicheiro(DIR_EMAILS_E2E), siteUrl: "http://127.0.0.1:3923" });
}

async function preencherEEnviar(page: Page, email: string, { duploClique = false } = {}) {
  await page.getByLabel("Nome completo").fill("Ana Teste");
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Telemóvel").fill("+351 910 000 000");
  await page.getByRole("checkbox").check();
  const botao = page.getByRole("button", { name: /Enviar pedido de reserva|Confirmar reserva/ });
  if (duploClique) await botao.dblclick();
  else await botao.click();
}

async function abrirDados(page: Page, entrada: string, saida: string) {
  await page.goto(`/reservar?entrada=${entrada}&saida=${saida}&hospedes=2`);
  await expect(page.locator("[data-total]").first()).toBeVisible();
  await page.getByRole("button", { name: "Continuar" }).filter({ visible: true }).first().click();
  await expect(page).toHaveURL(/passo=2/);
}

async function reservaDoEndereco(page: Page) {
  const token = decodeURIComponent(new URL(page.url()).pathname.split("/").pop()!);
  const [r] = await bd.select().from(schema.reservas).where(eq(schema.reservas.tokenHash, hashToken(token)));
  return r!;
}

test("pedido (A) completo: enviar, aceitar, pagar e ver a morada", async ({ page, isMobile }) => {
  const email = `ana-a-${isMobile ? "tel" : "pc"}@example.com`;
  await abrirDados(page, dia(0), dia(3));
  await preencherEEnviar(page, email);

  await expect(page).toHaveURL(/\/reserva\/[A-Za-z0-9_-]{40,}$/);
  await expect(page.locator("[data-estado-reserva]")).toHaveAttribute("data-estado-reserva", "pendente");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Pedido enviado");
  await expect(page.locator("body")).not.toContainText("Rua de Teste");
  const [recebido] = await emailsPara(email, "pedido_recebido");
  expect(recebido?.texto).toContain(new URL(page.url()).pathname); // ligação com o token
  expect(await emailsPara("dono@example.com", "prop_novo_pedido")).not.toHaveLength(0);

  const reserva = await reservaDoEndereco(page);
  expect(await transitarReserva(bd, reserva.id, "confirmada")).toEqual({ ok: true });
  await page.reload();
  await expect(page.locator("[data-estado-reserva]")).toContainText("Confirmada · por pagar");
  await expect(page.locator("body")).toContainText("PT50 0000 0000 0000 0000 0000 0");
  await expect(page.locator("body")).not.toContainText("Rua de Teste");

  expect(await registarPagamento(bd, reserva.id, { meio: "mbway" })).toEqual({ ok: true });
  await page.reload();
  await expect(page.locator("[data-estado-reserva]")).toContainText("Confirmada · paga");
  await expect(page.locator("[data-chegada]")).toContainText("Rua de Teste, 23");
  await expect(page.getByRole("link", { name: "Abrir no mapa" })).toHaveAttribute("href", "https://mapa.exemplo/23");

  await enviarEmailsDoTeste();
  expect(await emailsPara(email, "pedido_aceite")).toHaveLength(1);
  expect(await emailsPara(email, "pagamento_recebido")).toHaveLength(1);
});

test("modalidade C: confirmada logo, por pagar, sem morada", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "uma vez chega (a modalidade é global)");
  await bd.update(schema.definicoes).set({ modalidade: "C" });
  try {
    const email = "ana-c@example.com";
    await abrirDados(page, dia(5), dia(7));
    await expect(page.getByRole("button", { name: "Confirmar reserva" })).toBeVisible();
    await preencherEEnviar(page, email);
    await expect(page.locator("[data-estado-reserva]")).toContainText("Confirmada · por pagar");
    await expect(page.getByRole("heading", { level: 1 })).toContainText("A casa é sua");
    await expect(page.locator("body")).not.toContainText("Rua de Teste");
    expect(await emailsPara(email, "reserva_confirmada")).toHaveLength(1);
  } finally {
    await bd.update(schema.definicoes).set({ modalidade: "A" });
  }
});

test("modalidade C com o Airbnb por ler há mais de 1 hora: o site recebe só pedidos", async ({ page, isMobile }) => {
  test.skip(!!isMobile, "uma vez chega (a modalidade é global)");
  await bd
    .update(schema.definicoes)
    .set({ modalidade: "C", airbnbIcalUrl: "https://www.airbnb.pt/calendar/ical/0.ics?s=e2e", airbnbLidoEm: new Date(Date.now() - 2 * 3_600_000) });
  try {
    await abrirDados(page, dia(25), dia(27));
    await expect(page.getByRole("button", { name: "Enviar pedido de reserva" })).toBeVisible();
    await preencherEEnviar(page, "ana-airbnb-atrasado@example.com");
    await expect(page.locator("[data-estado-reserva]")).toHaveAttribute("data-estado-reserva", "pendente");
  } finally {
    await bd.update(schema.definicoes).set({ modalidade: "A", airbnbIcalUrl: null, airbnbLidoEm: null });
  }
});

test("check-in online: um hóspede português e um estrangeiro; os dados ficam cifrados", async ({ page }) => {
  const r = await criarReserva(bd, {
    entrada: dia(45),
    saida: dia(47),
    hospedes: 2,
    hospede: { nome: "Anna Teste", email: "anna-checkin@example.com" },
    idioma: "pt",
    origem: "manual",
    pagaManual: { meio: "transferencia" },
  });
  if (!r.ok) throw new Error(r.erro);
  await page.goto(`/reserva/${tokenDaReserva(r.reserva.id)}`);
  const seccao = page.locator('[data-checkin="formulario"]');
  await expect(seccao).toContainText("Check-in online");

  const h0 = seccao.locator('[data-hospede="0"]');
  await h0.getByLabel("Nacionalidade").selectOption("PRT");
  await expect(h0).toContainText("não é preciso mais nada");
  await expect(h0.getByLabel("Número do documento")).toHaveCount(0);

  const h1 = seccao.locator('[data-hospede="1"]');
  await h1.getByLabel("Nacionalidade").selectOption("D");
  // Emissor e residência acompanham a nacionalidade.
  await expect(h1.getByLabel("País que emitiu o documento")).toHaveValue("D");
  await h1.getByLabel("Apelido(s)").fill("Müller");
  await h1.getByLabel("Nome(s) próprio(s)").fill("Anna");
  await h1.getByLabel("Data de nascimento").fill("1985-02-03");
  await h1.getByLabel("Número do documento").fill("c01x 00t47");

  const acessibilidade = await new AxeBuilder({ page }).include('[data-checkin="formulario"]').withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(acessibilidade.violations).toEqual([]);

  // Sem a declaração, o navegador não envia.
  await seccao.getByRole("button", { name: "Enviar check-in" }).click();
  await expect(page.locator('[data-checkin="feito"]')).toHaveCount(0);
  await seccao.getByRole("checkbox").check();
  await seccao.getByRole("button", { name: "Enviar check-in" }).click();
  await expect(page.locator('[data-checkin="feito"]')).toContainText("Recebemos os dados de 2 hóspedes");

  const [linha] = await bd.select().from(schema.checkins).where(eq(schema.checkins.reservaId, r.reserva.id));
  expect(linha).toMatchObject({ estrangeiros: 1, portugueses: 1 });
  expect(linha!.dados).toMatch(/^v1\./);
  for (const dado of ["MULLER", "C01X00T47", "1985"]) expect(linha!.dados).not.toContain(dado);

  // Corrigir: o formulário volta vazio (os dados enviados nunca regressam ao navegador).
  await page.getByRole("button", { name: "Corrigir os dados" }).click();
  await expect(page.locator('[data-checkin="formulario"]')).toContainText("preencha de novo");
  await expect(page.locator("body")).not.toContainText("C01X00T47");
});

test("datas ocupadas entretanto: volta ao calendário sem perder os dados", async ({ page }) => {
  await abrirDados(page, dia(10), dia(12));
  await page.getByLabel("Nome completo").fill("Ana Teste");
  await criarBloqueio(bd, { entrada: dia(10), saida: dia(12), motivo: "outra reserva" });
  await page.getByLabel("Email").fill("ana-ocupada@example.com");
  await page.getByLabel("Telemóvel").fill("+351 910 000 000");
  await page.getByRole("checkbox").check();
  await page.getByRole("button", { name: "Enviar pedido de reserva" }).click();

  await expect(page.getByRole("alert").filter({ hasText: "acabaram de ser reservadas" })).toBeVisible();
  await expect(page).not.toHaveURL(/passo=2/);
  await expect(page.locator(`button[data-dia="${dia(10)}"]`)).toHaveCount(await page.locator(`button[data-dia="${dia(10)}"]`).count());
  expect(await page.locator("#nome").inputValue()).toBe("Ana Teste");
  const [{ n }] = (await bd.execute(sql`select count(*)::int as n from hospedes where email = 'ana-ocupada@example.com'`)).rows as [{ n: number }];
  expect(n).toBe(0);
});

test("duplo clique no envio cria uma só reserva", async ({ page, isMobile }) => {
  const email = `ana-duplo-${isMobile ? "tel" : "pc"}@example.com`;
  await abrirDados(page, dia(15), dia(17));
  await preencherEEnviar(page, email, { duploClique: true });
  await expect(page).toHaveURL(/\/reserva\//);
  const [{ n }] = (await bd.execute(sql`select count(*)::int as n from hospedes where email = ${email}`)).rows as [{ n: number }];
  expect(n).toBe(1);
});

test("campo armadilha e campos inválidos: nada é gravado", async ({ page }) => {
  await abrirDados(page, dia(20), dia(22));
  await page.getByRole("button", { name: "Enviar pedido de reserva" }).click();
  await expect(page.getByText("Escreva o nome completo.")).toBeVisible();
  await expect(page.locator("#nome")).toHaveAttribute("aria-invalid", "true");

  await page.locator('input[name="website"]').evaluate((el: HTMLInputElement) => (el.value = "http://spam.example"));
  await preencherEEnviar(page, "robo@example.com");
  await expect(page.getByRole("alert").filter({ hasText: "Não foi possível enviar" })).toBeVisible();
  const [{ n }] = (await bd.execute(sql`select count(*)::int as n from hospedes where email = 'robo@example.com'`)).rows as [{ n: number }];
  expect(n).toBe(0);
});

test("ligação inválida: página própria, não indexada", async ({ page }) => {
  await page.goto("/reserva/AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA");
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("Reserva não encontrada");
  await expect(page.locator('meta[name="robots"]')).toHaveAttribute("content", /noindex/);
  await expect(page.locator('meta[name="referrer"]')).toHaveAttribute("content", "no-referrer");
});

test("a pesquisa do topo abre o percurso com as datas escolhidas", async ({ page }) => {
  await page.goto("/");
  await page.getByLabel("Entrada").fill(dia(40));
  await page.getByLabel("Saída").fill(dia(43));
  await page.getByRole("button", { name: "Ver disponibilidade" }).click();
  await expect(page).toHaveURL(new RegExp(`/reservar\\?entrada=${dia(40)}&saida=${dia(43)}`));
  await expect(page.locator("[data-total]").first()).toBeVisible();
  await expect(page.locator(`button[data-dia="${dia(40)}"]`).first()).toHaveAttribute("aria-pressed", "true");
});

test("percurso noutro idioma e acessibilidade (WCAG 2.1 AA)", async ({ page }) => {
  await page.goto(`/en/book?entrada=${dia(50)}&saida=${dia(52)}&hospedes=3`);
  await expect(page.getByRole("heading", { level: 1 })).toHaveText("When are you coming?");
  await expect(page.locator("[data-hospedes]").first()).toHaveText("3");
  await expect(page.locator("[data-total]").first()).toBeVisible();
  const resultado = await new AxeBuilder({ page }).withTags(["wcag2a", "wcag2aa", "wcag21a", "wcag21aa"]).analyze();
  expect(resultado.violations.map((v) => `${v.id}: ${v.nodes[0]?.target}`)).toEqual([]);
});

test("nenhum email sai para fora: ficam todos em ficheiros", async () => {
  const ficheiros = await readdir(DIR_EMAILS_E2E);
  expect(ficheiros.filter((f) => f.endsWith(".html")).length).toBeGreaterThan(0);
  const [{ n }] = (await bd.execute(sql`select count(*)::int as n from emails where estado = 'enviado' and referencia not like '%casa23-email-%'`)).rows as [{ n: number }];
  expect(n).toBe(0);
});
