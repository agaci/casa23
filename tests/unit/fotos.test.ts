import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import sharp from "sharp";
import { describe, expect, it } from "vitest";
import { manifestoSchema, type FotosGeradas } from "@/content/fotos-esquema";
import { impressaoDoManifesto } from "@/content/fotos-impressao";
import gerado from "@/content/fotos.gerado.json";

const dados = gerado as FotosGeradas;
const texto = readFileSync("fotos/fotos.json", "utf8");
const ficheiros = dados.fotos.flatMap((f) =>
  f.imagem ? f.imagem.larguras.flatMap((l) => ["avif", "webp"].map((e) => `${f.imagem!.base}-${l}.${e}`)) : [],
);

describe("fotografias", () => {
  it("fotos/fotos.json é válido", () => {
    expect(() => manifestoSchema.parse(JSON.parse(texto))).not.toThrow();
  });

  it("`pnpm fotos` foi corrido depois da última alteração a fotos/fotos.json", () => {
    expect(dados.manifesto).toBe(impressaoDoManifesto(texto));
  });

  it("todos os ficheiros publicados existem", () => {
    const emFalta = ficheiros.filter((f) => !existsSync(path.join("public/fotos", f)));
    expect(emFalta).toEqual([]);
    expect(dados.partilha && existsSync(path.join("public", dados.partilha))).toBe(true);
  });

  it("nenhuma imagem publicada leva metadados (EXIF, GPS, XMP)", async () => {
    const lista = [...ficheiros, path.basename(dados.partilha ?? "")];
    const metadados = await Promise.all(lista.map((f) => sharp(path.join("public/fotos", f)).metadata()));
    const comMetadados = lista.filter((_, i) => metadados[i]!.exif || metadados[i]!.xmp || metadados[i]!.iptc);
    expect(comMetadados).toEqual([]);
  }, 30_000);

  it("todas as fotografias têm texto alternativo nos três idiomas", () => {
    for (const f of dados.fotos) {
      if (f.imagem) expect([f.alt.pt, f.alt.en, f.alt.es].every((t) => t.trim().length > 0)).toBe(true);
    }
  });
});
