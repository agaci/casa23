import { createHash } from "node:crypto";
import { manifestoSchema } from "./fotos-esquema";

/** Impressão digital do conteúdo de fotos/fotos.json (ignora comentários e espaçamento). */
export function impressaoDoManifesto(texto: string): string {
  const manifesto = manifestoSchema.parse(JSON.parse(texto));
  return createHash("sha256").update(JSON.stringify(manifesto)).digest("hex").slice(0, 16);
}
