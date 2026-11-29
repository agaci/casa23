import type { MetadataRoute } from "next";
import { siteUrl } from "@/lib/site";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: {
      userAgent: "*",
      allow: "/",
      // Dashboard, API e páginas de reserva (privadas, com token) nunca indexados.
      disallow: ["/admin", "/api/", "/reservar", "/reserva/", "/en/book", "/en/booking/", "/es/reservar", "/es/reserva/"],
    },
    sitemap: `${siteUrl()}/sitemap.xml`,
  };
}
