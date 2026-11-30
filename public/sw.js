// Service worker da Casa 23 (site e painel). Registado em src/components/registar-sw.tsx, só em produção.
//
// O que faz:
//  - Páginas: sempre pedidas ao servidor. Sem internet, ou com o servidor de casa em baixo (a Cloudflare
//    responde 502–504 ou 520–530), mostra a página "Sem ligação" (/pwa/sem-ligacao.html).
//  - Ficheiros fixos (/_next/static, /fotos, /mapa, /pwa, /painel): guardados no aparelho depois da primeira vez.
//    Têm todos nomes com versão (ou não mudam), por isso nunca ficam desactualizados.
// O que nunca faz: guardar páginas, respostas da API, o painel ou a página da reserva (tem a morada do hóspede).
// Ao mudar as regras deste ficheiro, mudar VERSAO: a cache antiga é apagada.

const VERSAO = "casa23-v1";
const SEM_LIGACAO = "/pwa/sem-ligacao.html";
const FIXOS = /^\/(_next\/static|fotos|mapa|pwa|painel)\//;

self.addEventListener("install", (evento) => {
  evento.waitUntil(
    caches
      .open(VERSAO)
      .then((cache) => cache.add(SEM_LIGACAO))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (evento) => {
  evento.waitUntil(
    caches
      .keys()
      .then((nomes) => Promise.all(nomes.filter((n) => n !== VERSAO).map((n) => caches.delete(n))))
      .then(() => self.clients.claim()),
  );
});

const servidorEmBaixo = (estado) => (estado >= 502 && estado <= 504) || (estado >= 520 && estado <= 530);
const semLigacao = () => caches.match(SEM_LIGACAO);

self.addEventListener("fetch", (evento) => {
  const pedido = evento.request;
  if (pedido.method !== "GET") return;
  const url = new URL(pedido.url);
  if (url.origin !== self.location.origin) return;

  if (pedido.mode === "navigate") {
    evento.respondWith(
      fetch(pedido)
        .then((resposta) => (servidorEmBaixo(resposta.status) ? semLigacao() : resposta))
        .catch(semLigacao),
    );
    return;
  }

  if (FIXOS.test(url.pathname) && !url.pathname.endsWith(".webmanifest")) {
    evento.respondWith(
      caches.open(VERSAO).then(async (cache) => {
        const guardado = await cache.match(pedido);
        if (guardado) return guardado;
        const resposta = await fetch(pedido);
        if (resposta.ok) cache.put(pedido, resposta.clone());
        return resposta;
      }),
    );
  }
});
