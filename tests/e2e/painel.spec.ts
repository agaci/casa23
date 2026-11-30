import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { expect, test, type Page } from "@playwright/test";
import { drizzle } from "drizzle-orm/node-postgres";
import { and, eq, gte, lt, sql } from "drizzle-orm";
import pg from "pg";
import { COMODIDADES_INICIAIS, REGRAS_INICIAIS } from "@/content/opcoes-casa";
import * as schema from "@/db/schema";
import { diaEmLisboa, somarDias } from "@/lib/datas";
import { criarReserva, transitarReserva } from "@/motor/reservas";
import { tokenDaReserva } from "@/motor/token";
import { CHAVE_TOTP, codigoTotp, DONO, urlBdE2e } from "./bd-e2e";

// Painel, com a sessão do proprietário (painel.setup.ts). Corre no telemóvel e depois no computador,
// com datas próprias em cada um. Muda dados partilhados: corre depois dos outros testes.

test.describe.configure({ mode: "serial" });

const pool = new pg.Pool({ connectionString: urlBdE2e(), max: 3 });
const bd = drizzle({ client: pool, schema });
test.afterAll(() => pool.end());

const hoje = diaEmLisboa();
let base = 190;
test.beforeEach(({ isMobile }) => {
  // Telemóvel: dias 190–252; computador: 255–317 (os testes de reserva usam até ao dia 182).
  base = isMobile ? 190 : 255;
});
const dia = (n: number) => somarDias(hoje, base + n);

async function pedidoDoSite(entrada: string, saida: string, nome: string) {
  const r = await criarReserva(bd, {
    entrada,
    saida,
    hospedes: 2,
    hospede: { nome, email: `${nome.toLowerCase().replaceAll(" ", "-")}@example.com`, pais: "PT" },
    idioma: "pt",
    origem: "site",
  });
  if (!r.ok) throw new Error(`devia criar: ${r.erro}`);
  return r.reserva;
}

async function irParaMes(page: Page, diaAlvo: string) {
  await page.goto(`/admin/calendario?mes=${diaAlvo.slice(0, 7)}`);
  await expect(page.getByRole("heading", { level: 1, name: "Calendário" })).toBeVisible();
}

test("Hoje mostra o pedido; aceitar e marcar como paga na ficha", async ({ page }) => {
  const reserva = await pedidoDoSite(dia(0), dia(2), "Hóspede Pedido");
  await page.goto("/admin");
  const cartao = page.locator(`[data-pedido="${reserva.codigo}"]`);
  await expect(cartao).toContainText("Pedido por responder");
  await expect(cartao).toContainText(/restam \d+ h/);
  await expect(page.locator("[data-airbnb-actualizar]")).toBeVisible();

  await cartao.getByRole("link", { name: "Ver e responder" }).click();
  await expect(page.getByRole("heading", { level: 1, name: reserva.codigo })).toBeVisible();
  await page.getByRole("button", { name: "Aceitar pedido" }).click();
  await expect(page.locator("[data-estado]")).toContainText("Confirmada · Por pagar");

  await page.getByRole("button", { name: "Marcar como paga" }).click();
  await expect(page.locator("[data-estado]")).toContainText("Confirmada · Paga");
  const [r] = await bd.select().from(schema.reservas).where(eq(schema.reservas.id, reserva.id));
  expect(r!.estadoPagamento).toBe("pago");
});

test("cancelar pede confirmação e liberta as datas", async ({ page }) => {
  const reserva = await pedidoDoSite(dia(5), dia(7), "Hóspede Cancelar");
  await page.goto(`/admin/reservas/${reserva.id}`);
  await page.getByRole("button", { name: "Cancelar reserva" }).click();
  const dialogo = page.getByRole("dialog");
  await expect(dialogo).toContainText("Não se pode desfazer");
  await dialogo.getByRole("button", { name: "Voltar" }).click();
  await expect(page.locator("[data-estado]")).toContainText("Pendente");

  await page.getByRole("button", { name: "Cancelar reserva" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Cancelar reserva" }).click();
  await expect(page.locator("[data-estado]")).toContainText("Cancelada");
  const activas = await bd
    .select()
    .from(schema.ocupacoes)
    .where(and(eq(schema.ocupacoes.reservaId, reserva.id), eq(schema.ocupacoes.activa, true)));
  expect(activas).toHaveLength(0);
});

test("reserva manual para 6 pessoas, com aviso de excepção", async ({ page }) => {
  await page.goto(`/admin/reservas/nova?entrada=${dia(10)}&saida=${dia(13)}`);
  await page.getByLabel("Hóspedes").selectOption("6");
  await expect(page.locator("[data-aviso-excepcao]")).toContainText("sofá-cama");
  await page.getByLabel("Nome", { exact: true }).fill("Família Grande");
  await expect(page.getByLabel("Total (€)")).not.toHaveValue("");
  await page.getByRole("button", { name: "Criar reserva" }).click();
  await expect(page).toHaveURL(/\/admin\/reservas\/[0-9a-f-]{36}$/);
  await expect(page.getByText("6 hóspedes (excepção: sofá-cama)")).toBeVisible();
  await expect(page.locator("[data-estado]")).toContainText("Confirmada");
});

test("calendário: bloquear, desbloquear e preço especial", async ({ page }) => {
  // Datas no mesmo mês (o calendário mostra um mês de cada vez): de "a" a "a + 6", com "a" entre os dias 1 e 20.
  let a = dia(20);
  while (Number(a.slice(8)) > 20) a = somarDias(a, 1);
  const d = (n: number) => somarDias(a, n);

  await irParaMes(page, a);
  await page.locator(`button[data-dia="${d(0)}"]`).click();
  await page.locator(`button[data-dia="${d(2)}"]`).click();
  await expect(page.locator("[data-seleccao]")).toContainText("2 noites");
  await page.getByRole("button", { name: "Bloquear" }).click();
  await expect(page.getByText("Datas bloqueadas.")).toBeVisible();
  await expect(page.locator(`button[data-dia="${d(0)}"]`)).toHaveAttribute("data-tipo", "bloqueio");

  await page.locator(`button[data-dia="${d(1)}"]`).click();
  await page.getByRole("button", { name: "Desbloquear" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Desbloquear" }).click();
  await expect(page.locator(`button[data-dia="${d(1)}"]`)).toHaveAttribute("data-tipo", "livre");

  await page.locator(`button[data-dia="${d(4)}"]`).click();
  await page.locator(`button[data-dia="${d(6)}"]`).click();
  await page.getByLabel("Preço especial por noite (€)").fill("150");
  await page.getByRole("button", { name: "Preço especial" }).click();
  await expect(page.getByText("Preço especial guardado.")).toBeVisible();
  const especiais = await bd
    .select()
    .from(schema.precosDia)
    .where(and(gte(schema.precosDia.dia, d(4)), lt(schema.precosDia.dia, d(6))));
  expect(especiais.map((p) => p.precoCent)).toEqual([15000, 15000]);
});

test("preços: época sobreposta é recusada; o preço base muda o site", async ({ page, isMobile }) => {
  await page.goto("/admin/precos");
  const adicionar = async (nome: string, primeira: string, ultima: string) => {
    const form = page.locator("details").filter({ hasText: "Adicionar época" }).last();
    if ((await form.getAttribute("open")) === null) await form.locator("summary").click();
    await form.getByLabel("Nome").fill(nome);
    await form.getByLabel("Primeira noite").fill(primeira);
    await form.getByLabel("Última noite").fill(ultima);
    await form.getByLabel("Preço por noite (€)").fill("120");
    await form.getByRole("button", { name: "Guardar época" }).click();
  };
  await adicionar(`Época ${isMobile ? "T" : "C"}`, dia(30), dia(40));
  await expect(page.locator(`[data-epoca="Época ${isMobile ? "T" : "C"}"]`)).toBeVisible();
  await adicionar("Sobreposta", dia(35), dia(45));
  await expect(page.getByText("Esta época sobrepõe-se a outra.")).toBeVisible();

  await page.getByLabel("Noite base (€)").fill("90");
  await page.getByRole("button", { name: "Guardar preços" }).click();
  await expect(page.getByText("Preços guardados.")).toBeVisible();
  await page.goto("/");
  await expect(page.locator("#disponibilidade")).toContainText(/Desde\s*90\s*€/);
  await bd.update(schema.definicoes).set({ precoBaseCent: 9500 });
});

test("mudar a modalidade só afecta as reservas novas", async ({ page }) => {
  const antiga = await pedidoDoSite(dia(50), dia(52), "Hóspede Antigo");
  await page.goto("/admin/definicoes");
  await page.getByLabel(/C · Imediata, pagamento posterior/).check();
  await page.getByRole("button", { name: "Guardar", exact: true }).first().click();
  await expect(page.getByRole("status").filter({ hasText: "Guardado. Aplica-se só a novas reservas." })).toBeVisible();
  const nova = await pedidoDoSite(dia(55), dia(57), "Hóspede Novo");
  const [a] = await bd.select().from(schema.reservas).where(eq(schema.reservas.id, antiga.id));
  expect(a!.estado).toBe("pendente");
  expect(nova.estado).toBe("confirmada");
  await bd.update(schema.definicoes).set({ modalidade: "A" });
});

test("dados da casa e avaliações aparecem no site", async ({ page }) => {
  await page.goto("/admin/definicoes");
  await page.getByLabel("N.º de registo (RNAL)").fill("123456/AL");
  await page.getByRole("button", { name: "Guardar dados da casa" }).click();
  await expect(page.getByText("Dados da casa guardados.")).toBeVisible();

  await page.getByText("Adicionar avaliação").click();
  await page.getByLabel("Texto", { exact: true }).fill("Casa luminosa e muito tranquila.");
  await page.getByLabel("Autor", { exact: true }).fill("Marta");
  await page.getByRole("button", { name: "Guardar avaliação" }).click();
  await expect(page.getByText("Avaliação guardada.")).toBeVisible();

  await page.goto("/");
  await expect(page.locator("footer")).toContainText("123456/AL");
  await expect(page.locator("[data-avaliacoes]")).toContainText("Casa luminosa e muito tranquila.");
  await expect(page.locator("[data-avaliacoes]")).toContainText("via Airbnb");

  await bd.update(schema.definicoes).set({ rnal: null });
  await bd.execute(sql`delete from avaliacoes`);
  await page.reload();
  await expect(page.locator("[data-avaliacoes]")).toHaveCount(0);
});

test("titular, comodidades e regras do painel aparecem no site", async ({ page }) => {
  await page.goto("/admin/definicoes");
  await page.getByLabel("Nome ou denominação").fill("Titular Teste");
  await page.getByLabel("NIF", { exact: true }).fill("12345678");
  await page.getByRole("button", { name: "Guardar dados da casa" }).click();
  await expect(page.getByText("O NIF tem 9 algarismos.")).toBeVisible();
  // A gravação recusada não apaga o que foi escrito.
  await expect(page.getByLabel("Nome ou denominação")).toHaveValue("Titular Teste");
  await page.getByLabel("NIF", { exact: true }).fill("123 456 789");
  await page.getByRole("button", { name: "Guardar dados da casa" }).click();
  await expect(page.getByText("Dados da casa guardados.")).toBeVisible();

  const opcoes = page.locator("[data-definicoes-opcoes]");
  const outrasRegras = opcoes.locator("fieldset", { hasText: "Outras regras" });
  await opcoes.getByLabel("Máquina de café").uncheck();
  await opcoes.getByLabel("Festas e eventos").selectOption("nao");
  await outrasRegras.getByLabel("Português").fill("Silêncio depois das 22h.");
  await opcoes.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(opcoes.getByRole("status")).toContainText("Os textos escritos à mão têm de estar nos três idiomas");
  await expect(outrasRegras.getByLabel("Português")).toHaveValue("Silêncio depois das 22h.");
  await outrasRegras.getByLabel("English").fill("Quiet after 10 pm.");
  await outrasRegras.getByLabel("Español").fill("Silencio después de las 22 h.");
  await opcoes.getByRole("button", { name: "Guardar", exact: true }).click();
  await expect(opcoes.getByText("Guardado. O site já mostra as alterações.")).toBeVisible();

  await page.goto("/a-casa");
  await expect(page.locator("section[aria-labelledby=comodidades]")).toContainText("Wi-Fi por fibra");
  await expect(page.locator("section[aria-labelledby=comodidades]")).not.toContainText("Máquina de café");
  await expect(page.locator("section[aria-labelledby=regras]")).toContainText("Não são permitidas festas nem eventos.");
  await expect(page.locator("section[aria-labelledby=regras]")).toContainText("Silêncio depois das 22h.");
  await page.goto("/termos");
  await expect(page.locator("article")).toContainText("Titular Teste, NIF 123456789");
  await expect(page.locator("article [data-marcador]").first()).toContainText("MORADA DO TITULAR");
  await expect(page.locator("article")).toContainText("Não são permitidas festas nem eventos. Silêncio depois das 22h.");

  await bd.update(schema.definicoes).set({
    titularNome: null,
    titularNif: null,
    comodidades: [...COMODIDADES_INICIAIS],
    regras: REGRAS_INICIAIS,
    regrasOutras: null,
  });
});

test("painel como app: manifesto próprio e convite «Instalar» só quando o aparelho permite", async ({ page }) => {
  await page.goto("/admin");
  await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/painel/manifest.webmanifest");
  await expect(page.locator("[data-instalar-app]")).toHaveCount(0);

  // O navegador anuncia que pode instalar (Chrome/Edge): aparece o convite.
  await page.evaluate(() => {
    const e = Object.assign(new Event("beforeinstallprompt", { cancelable: true }), {
      prompt: async () => {},
      userChoice: Promise.resolve({ outcome: "dismissed" }),
    });
    window.dispatchEvent(e);
  });
  const convite = page.locator("[data-instalar-app]");
  await expect(convite.getByRole("button", { name: "Instalar" })).toBeVisible();

  // «Agora não» esconde-o neste aparelho, mesmo que o navegador volte a anunciar.
  await convite.getByRole("button", { name: "Agora não" }).click();
  await expect(convite).toHaveCount(0);
  await page.reload();
  await page.evaluate(() => window.dispatchEvent(new Event("beforeinstallprompt")));
  await expect(page.locator("[data-instalar-app]")).toHaveCount(0);
});

test("selo do Airbnb: esconder e mostrar a partir do painel", async ({ page }) => {
  await page.goto("/admin/definicoes");
  const selo = page.locator("[data-definicoes-selo]");
  await selo.locator("summary").click();
  await selo.getByLabel("Nota (de 1 a 5)").fill("");
  await selo.getByRole("button", { name: "Guardar classificação" }).click();
  await expect(selo.getByRole("status")).toContainText("Selo escondido.");
  await page.goto("/");
  await expect(page.locator("[data-selo]")).toHaveCount(0);

  await page.goto("/admin/definicoes");
  await selo.locator("summary").click();
  await selo.getByLabel("Nota (de 1 a 5)").fill("4.9");
  await selo.getByRole("button", { name: "Guardar classificação" }).click();
  await expect(selo.getByRole("status")).toContainText("Classificação guardada.");
  await page.goto("/");
  await expect(page.locator("[data-selo]").first()).toContainText("4,9");
  await bd.update(schema.definicoes).set({ airbnbNota: 50 });
});

test("tom das fotografias: pré-visualizar, guardar e repor", async ({ page }) => {
  const filtro = () => page.evaluate(() => getComputedStyle(document.documentElement).getPropertyValue("--foto-filtro"));
  await page.goto("/admin/definicoes");
  const seccao = page.locator("[data-definicoes-fotos]");
  // Como um utilizador de teclado: 15 passos de 1 % a partir de 100 %.
  const brilho = seccao.getByRole("slider", { name: "Brilho" });
  await brilho.focus();
  for (let i = 0; i < 15; i++) await brilho.press("ArrowRight");
  await expect(brilho).toHaveValue("115");
  await expect(seccao.locator("[data-previsao-tom] img").first()).toHaveCSS("filter", /brightness\(1\.15\)/);
  await seccao.getByRole("button", { name: "Guardar tom" }).click();
  await expect(seccao.getByText("Tom das fotografias guardado.")).toBeVisible();
  await page.goto("/");
  expect(await filtro()).toContain("brightness(115%)");

  await page.goto("/admin/definicoes");
  await seccao.getByRole("button", { name: "Repor valores iniciais" }).click();
  await expect(seccao.getByText("Valores iniciais repostos.")).toBeVisible();
  await page.goto("/");
  expect(await filtro()).toContain("brightness(100%)");
});

test("pré-visualização dos emails nos três idiomas", async ({ page }) => {
  await page.goto("/admin/definicoes/emails?tipo=pedido_aceite&idioma=en");
  await expect(page.locator("p", { hasText: "Assunto:" })).toContainText("Request accepted");
});

test("SIBA: o hóspede faz o check-in; Hoje avisa; dados, ficheiro .DAT e entrada comunicada", async ({ page, isMobile, baseURL }) => {
  const r = await criarReserva(bd, {
    entrada: dia(58),
    saida: dia(60),
    hospedes: 1,
    hospede: { nome: `Hóspede SIBA ${isMobile ? "tel" : "pc"}`, email: "siba@example.com" },
    idioma: "pt",
    origem: "manual",
    pagaManual: { meio: "transferencia" },
  });
  if (!r.ok) throw new Error(r.erro);
  // O hóspede faz o check-in na página da reserva (outra sessão, sem cookies do painel).
  const hospede = await page.context().browser()!.newContext();
  const ph = await hospede.newPage();
  await ph.goto(`${baseURL}/reserva/${tokenDaReserva(r.reserva.id)}`);
  const h0 = ph.locator('[data-hospede="0"]');
  await h0.getByLabel("Nacionalidade").selectOption("ESP");
  await h0.getByLabel("Apelido(s)").fill("García López");
  await h0.getByLabel("Nome(s) próprio(s)").fill("María");
  await h0.getByLabel("Data de nascimento").fill("1990-05-01");
  await h0.getByLabel("Número do documento").fill("12345678Z");
  await ph.getByRole("checkbox").check();
  await ph.getByRole("button", { name: "Enviar check-in" }).click();
  await expect(ph.locator('[data-checkin="feito"]')).toBeVisible();
  await hospede.close();

  // A estadia começa hoje (só as datas da reserva; a ocupação fica onde estava).
  await bd.update(schema.reservas).set({ entrada: hoje, saida: somarDias(hoje, 2) }).where(eq(schema.reservas.id, r.reserva.id));
  await bd.update(schema.definicoes).set({
    sibaUnidade: { nif: "123456789", estabelecimento: 0, nome: "Casa 23", morada: "Rua de Teste, 23", localidade: "Mina de Sao Domingos", codigoPostal: "7750-171", telefone: "912345678", contacto: "Dono", email: "dono@example.com" },
  });

  await page.goto("/admin");
  const cartao = page.locator(`[data-siba="${r.reserva.codigo}"]`);
  await expect(cartao).toContainText("SIBA: comunicar a entrada");
  await cartao.getByRole("link", { name: "Ver dados para o SIBA" }).click();
  const boletim = page.locator('[data-boletim="0"]');
  await expect(boletim).toContainText("GARCÍA LÓPEZ");
  await expect(boletim.getByLabel("Número do documento")).toHaveValue("12345678Z");
  await expect(boletim.getByLabel("Nacionalidade")).toHaveValue("Espanha (ESP)");

  const descarga = page.waitForEvent("download");
  await page.getByRole("button", { name: "Descarregar ficheiro .DAT" }).click();
  const ficheiro = await descarga;
  expect(ficheiro.suggestedFilename()).toMatch(/^12345678900\d{5}\.DAT$/);
  const conteudo = (await readFile((await ficheiro.path())!)).toString("latin1");
  expect(conteudo).toMatch(/^0\|BA03\|123456789\|00\|/);
  expect(conteudo).toContain(`1|GARCÍA LÓPEZ|MARÍA|ESP||19900501|12345678Z|P|ESP|ESP||${hoje.replaceAll("-", "")}||`);

  await page.getByRole("button", { name: "Marcar entrada comunicada" }).click();
  // O botão dá lugar ao seguinte passo (a saída) e o estado fica escrito na página.
  await expect(page.getByText(/Entrada: comunicada/)).toBeVisible();
  await expect(page.getByRole("button", { name: "Marcar saída comunicada" })).toBeVisible();
  await page.goto("/admin");
  await expect(page.locator(`[data-siba="${r.reserva.codigo}"]`)).toHaveCount(0);
  // Consultar os dados ficou no histórico da reserva.
  const eventos = (await bd.select().from(schema.historico).where(eq(schema.historico.reservaId, r.reserva.id))).map((h) => h.evento);
  expect(eventos).toEqual(expect.arrayContaining(["checkin", "checkin_consultado", "siba_ficheiro", "siba_entrada"]));
  await bd.update(schema.definicoes).set({ sibaUnidade: null });
});

test.describe("Airbnb", () => {
  // Um "Airbnb" local: o servidor da aplicação lê daqui o calendário quando se carrega em «Sincronizar agora».
  let servidor: Server;
  let calendario = "";
  test.beforeAll(async () => {
    servidor = createServer((_, res) => {
      res.writeHead(200, { "content-type": "text/calendar; charset=utf-8" });
      res.end(calendario);
    });
    await new Promise<void>((r) => servidor.listen(0, "127.0.0.1", r));
    const { port } = servidor.address() as AddressInfo;
    await bd.update(schema.definicoes).set({ airbnbIcalUrl: `http://127.0.0.1:${port}/airbnb.ics`, airbnbLidoEm: null });
  });
  test.afterAll(async () => {
    await bd.update(schema.definicoes).set({ airbnbIcalUrl: null, airbnbLidoEm: null, icalSegredo: null });
    await bd.delete(schema.eventosAirbnb);
    await new Promise((r) => servidor.close(r));
  });
  const ics = (eventos: { uid: string; inicio: string; fim: string }[]) =>
    [
      "BEGIN:VCALENDAR",
      "PRODID;X-RICAL-TZSOURCE=TZINFO:-//Airbnb Inc//Hosting Calendar 1.0//EN",
      "VERSION:2.0",
      ...eventos.flatMap((e) => [
        "BEGIN:VEVENT",
        `DTEND;VALUE=DATE:${e.fim.replaceAll("-", "")}`,
        `DTSTART;VALUE=DATE:${e.inicio.replaceAll("-", "")}`,
        `UID:${e.uid}@airbnb.com`,
        "SUMMARY:Reserved",
        "END:VEVENT",
      ]),
      "END:VCALENDAR",
    ].join("\r\n");

  test("conflito em Hoje, aceitar recusado, e completar uma reserva do Airbnb", async ({ page, isMobile }) => {
    const sufixo = isMobile ? "tel" : "pc";
    const nossa = await pedidoDoSite(dia(14), dia(17), "Hóspede Conflito");
    calendario = ics([
      { uid: `choque-${sufixo}`, inicio: dia(15), fim: dia(19) },
      { uid: `livre-${sufixo}`, inicio: dia(46), fim: dia(49) },
    ]);

    await page.goto("/admin");
    await expect(page.locator("[data-airbnb-atrasado]")).toContainText("nunca");
    await page.locator("[data-estado-airbnb]").getByRole("button", { name: "Sincronizar agora" }).click();
    await expect(page.getByText(/Airbnb lido: 2 eventos, 2 novo\(s\), 1 em conflito/)).toBeVisible();

    const conflito = page.locator("[data-conflito]");
    await expect(conflito).toContainText("Conflito com o Airbnb");
    await expect(conflito.getByRole("link", { name: nossa.codigo })).toBeVisible();
    await expect(page.locator("[data-airbnb-atrasado]")).toHaveCount(0);

    // Aceitar o pedido em conflito é recusado (o painel lê de novo o Airbnb).
    await conflito.getByRole("link", { name: nossa.codigo }).click();
    await page.getByRole("button", { name: "Aceitar pedido" }).click();
    await expect(page.getByText("O Airbnb tem estas datas ocupadas")).toBeVisible();
    await expect(page.locator("[data-estado]")).toContainText("Pendente");

    // Completar a outra reserva do Airbnb.
    await page.goto("/admin");
    const porCompletar = page.locator("[data-airbnb-completar]");
    await expect(porCompletar).toHaveCount(1);
    await porCompletar.getByRole("link", { name: "Completar" }).click();
    await page.getByLabel("Nome do hóspede").fill("Hóspede Airbnb");
    await page.getByLabel("Hóspedes").fill("3");
    await page.getByLabel("Valor recebido (€)").fill("312,50");
    await page.getByRole("button", { name: "Guardar reserva" }).click();
    await expect(page.locator("[data-estado]")).toContainText("Confirmada · Paga");
    await expect(page.locator("body")).toContainText("Hóspede Airbnb");
    await page.goto("/admin");
    await expect(page.locator("[data-airbnb-completar]")).toHaveCount(0);

    // Resolver o conflito: recusar o nosso pedido e ler de novo.
    await transitarReserva(bd, nossa.id, "recusada");
    await page.locator("[data-estado-airbnb]").getByRole("button", { name: "Sincronizar agora" }).click();
    await expect(page.getByText(/Airbnb lido: 2 eventos\./)).toBeVisible();
    await expect(page.locator("[data-conflito]")).toHaveCount(0);
  });

  test("ligação do calendário da Casa 23: só datas, e a antiga deixa de funcionar ao trocar", async ({ page, request, isMobile }) => {
    test.skip(!!isMobile, "uma vez chega (a ligação é global)");
    const nossa = await pedidoDoSite(dia(24), dia(27), "Hóspede Exportado");
    await page.goto("/admin/definicoes");
    const seccao = page.locator("[data-definicoes-airbnb]");
    await seccao.getByRole("button", { name: "Criar ligação do calendário" }).click();
    const campo = seccao.getByLabel("Calendário da Casa 23 (para colar no Airbnb)");
    await expect(campo).toHaveValue(/\/api\/ical\/[\w-]{20,}\.ics$/);
    const ligacao = await campo.inputValue();

    const r = await request.get(ligacao);
    expect(r.status()).toBe(200);
    expect(r.headers()["content-type"]).toContain("text/calendar");
    const texto = await r.text();
    expect(texto).toContain(`DTSTART;VALUE=DATE:${dia(24).replaceAll("-", "")}`);
    for (const proibido of ["Hóspede", "example.com", nossa.codigo]) expect(texto).not.toContain(proibido);
    // Leituras anteriores do registo aparecem nas Definições.
    await expect(seccao.locator("[data-leituras]")).toContainText("eventos");

    await seccao.getByRole("button", { name: "Trocar a ligação" }).click();
    await page.getByRole("dialog").getByRole("button", { name: "Trocar" }).click();
    await expect(campo).not.toHaveValue(ligacao);
    expect((await request.get(ligacao)).status()).toBe(404);
    expect((await request.get("/api/ical/nao-existe.ics")).status()).toBe(404);
  });

  test("a rota das tarefas exige a chave", async ({ request, isMobile }) => {
    test.skip(!!isMobile, "uma vez chega");
    expect((await request.post("/api/tarefas")).status()).toBe(401);
    expect((await request.post("/api/tarefas", { headers: { authorization: "Bearer errada" } })).status()).toBe(401);
    // Vindo da Cloudflare (de fora), nem com a chave certa: a rota não existe.
    const chave = process.env.TAREFAS_SEGREDO ?? "";
    const deFora = await request.post("/api/tarefas", { headers: { authorization: `Bearer ${chave}`, "cf-ray": "8f0000000000-LIS" } });
    expect(deFora.status()).toBe(404);
  });
});

test.describe("sem sessão", () => {
  test.use({ storageState: { cookies: [], origins: [] } });

  test("todas as páginas do painel levam ao login", async ({ page }) => {
    const reserva = await pedidoDoSite(dia(60), dia(62), "Hóspede Protegido");
    for (const url of [
      "/admin",
      "/admin/calendario",
      "/admin/reservas",
      `/admin/reservas/${reserva.id}`,
      "/admin/reservas/nova",
      "/admin/precos",
      "/admin/definicoes",
      "/admin/definicoes/emails",
      "/admin/airbnb/1",
      `/admin/reservas/${reserva.id}/siba`,
    ]) {
      await page.goto(url);
      await expect(page, url).toHaveURL(/\/admin\/entrar$/);
      await expect(page.locator("body")).not.toContainText("Hóspede Protegido");
    }
  });

  test("login com palavra-passe e código; errar muitas vezes bloqueia", async ({ page, isMobile }) => {
    test.skip(!!isMobile, "uma vez chega (o limite é por endereço)");
    await page.goto("/admin/entrar");
    await page.getByLabel("Email").fill(DONO.email);
    await page.getByLabel("Palavra-passe").fill(DONO.palavraPasse);
    await page.getByRole("button", { name: "Entrar" }).click();
    await page.getByLabel("Código da aplicação de autenticação").fill("000000");
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(page.getByRole("alert").filter({ hasText: /Código errado|Demasiadas/ })).toBeVisible();
    await page.getByLabel("Código da aplicação de autenticação").fill(codigoTotp((await readFile(CHAVE_TOTP, "utf8")).trim()));
    await page.getByRole("button", { name: "Confirmar" }).click();
    await expect(page).toHaveURL(/\/admin$/);

    // Por último (o bloqueio dura um minuto para este endereço): palavras-passe erradas seguidas.
    const outra = await page.context().browser()!.newContext();
    const p2 = await outra.newPage();
    await p2.goto(page.url().replace(/\/admin$/, "/admin/entrar"));
    let bloqueado = false;
    for (let i = 0; i < 8 && !bloqueado; i++) {
      await p2.getByLabel("Email").fill(DONO.email);
      await p2.getByLabel("Palavra-passe").fill("errada-errada-errada");
      await p2.getByRole("button", { name: "Entrar" }).click();
      const alerta = p2.getByRole("alert").filter({ hasText: /Email ou palavra-passe errados|Demasiadas tentativas/ });
      await expect(alerta).toBeVisible();
      bloqueado = (await alerta.textContent())!.includes("Demasiadas tentativas");
    }
    expect(bloqueado).toBe(true);
    await outra.close();
  });
});
