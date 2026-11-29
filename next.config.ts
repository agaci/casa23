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
    if (process.env.SITE_URL?.startsWith("https://")) {
      cabecalhos.push({ key: "Strict-Transport-Security", value: "max-age=31536000; includeSubDomains" });
    }
    return [{ source: "/:path*", headers: cabecalhos }];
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
