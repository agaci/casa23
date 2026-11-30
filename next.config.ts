import type { NextConfig } from "next";
import createNextIntlPlugin from "next-intl/plugin";

const withNextIntl = createNextIntlPlugin("./src/i18n/request.ts");

const nextConfig: NextConfig = {
  // Imagem Docker mínima (ver Dockerfile).
  output: "standalone",
  poweredByHeader: false,
  // Só em desenvolvimento: abrir o `pnpm dev` no telemóvel pela rede de casa (http://192.168.x.x:3000).
  // Sem isto o Next.js recusa os scripts vindos desse endereço e nenhum botão funciona (ex.: o menu).
  allowedDevOrigins: ["192.168.*.*"],
  cacheComponents: true,
  // Cabeçalhos de segurança básicos em todas as respostas (a política de conteúdo — CSP — fica para a
  // revisão de segurança). HSTS só quando o site é publicado em https.
  async headers() {
    const cabecalhos = [
      { key: "X-Content-Type-Options", value: "nosniff" },
      { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
      { key: "X-Frame-Options", value: "DENY" },
      { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=(), payment=(), usb=()" },
    ];
    const https = process.env.SITE_URL?.startsWith("https://");
    if (https) {
      cabecalhos.push({ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" });
    }
    // Política de conteúdo (só na compilação de produção: o modo de desenvolvimento precisa de eval).
    // Tudo do próprio site: scripts, estilos, imagens, fontes, ligações. Sem molduras, plugins nem <base>.
    // 'unsafe-inline' nos scripts: o Next.js escreve scripts inline de arranque; a alternativa (nonce)
    // obrigaria a gerar todas as páginas a cada pedido. O site não tem conteúdo de terceiros.
    if (process.env.NODE_ENV === "production") {
      cabecalhos.push({
        key: "Content-Security-Policy",
        value: [
          "default-src 'self'",
          "script-src 'self' 'unsafe-inline'",
          "style-src 'self' 'unsafe-inline'",
          "img-src 'self' data: blob:",
          "font-src 'self'",
          "connect-src 'self'",
          "frame-src 'self'",
          "frame-ancestors 'none'",
          "form-action 'self'",
          "base-uri 'self'",
          "object-src 'none'",
          ...(https ? ["upgrade-insecure-requests"] : []),
        ].join("; "),
      });
    }
    return [
      { source: "/:path*", headers: cabecalhos },
      // O navegador procura actualizações do service worker sem usar a cache HTTP.
      { source: "/sw.js", headers: [{ key: "Cache-Control", value: "no-cache" }] },
    ];
  },
  experimental: {
    // 404 próprio (src/app/global-not-found.tsx) para endereços sem página.
    globalNotFound: true,
    // Desligado: o router do navegador deduzia a rota a partir de padrões já vistos e não conhece
    // as reescritas de idioma (/a-casa → /pt/a-casa); pedia o segmento errado e a navegação falhava.
    optimisticRouting: false,
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default withNextIntl(nextConfig);
