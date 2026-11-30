import createMiddleware from "next-intl/middleware";
import { routing } from "./i18n/routing";

// Encaminhamento de idiomas. Endereços que não correspondem a nenhuma página (ex.: /en/nada, /x.php)
// ficam sem rota e recebem o src/app/global-not-found.tsx: 404 em HTML completo, no idioma do pedido.
export default createMiddleware(routing);

export const config = {
  // Passam pelo proxy todas as páginas do site, incluindo endereços com extensão (ex.: /x.php → 404).
  // Ficam de fora: /api, /admin (só PT), ficheiros internos do Next, as fotografias publicadas
  // e os ficheiros de metadados. Uma nova pasta em public/ tem de ser acrescentada aqui.
  matcher: "/((?!api|admin|_next|_vercel|fotos/|mapa/|painel/|pwa/|sw\.js|favicon\.ico|icon\.svg|robots\.txt|sitemap\.xml).*)",
};
