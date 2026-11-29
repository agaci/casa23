import { describe, expect, it } from "vitest";
import { filtroFotos, lerOutras, linhas, TOM_FOTOS_INICIAL, tomFotosSchema } from "@/content/opcoes-casa";

const form = (campos: Record<string, string>) => {
  const f = new FormData();
  for (const [k, v] of Object.entries(campos)) f.set(k, v);
  return f;
};

describe("opções da casa (Definições)", () => {
  it("tom das fotografias: filtro CSS e limites", () => {
    expect(filtroFotos(TOM_FOTOS_INICIAL)).toBe("brightness(100%) contrast(105%) saturate(95%) sepia(8%)");
    expect(tomFotosSchema.safeParse({ brilho: "110", contraste: "100", saturacao: "90", calor: "0" }).success).toBe(true);
    expect(tomFotosSchema.safeParse({ brilho: "300", contraste: "100", saturacao: "90", calor: "0" }).success).toBe(false);
    expect(tomFotosSchema.safeParse({ brilho: "100", contraste: "100", saturacao: "90" }).success).toBe(false);
  });

  it("texto livre: nos três idiomas ou em nenhum; uma linha por item", () => {
    expect(lerOutras(form({}), "x")).toEqual({ ok: true, valor: null });
    expect(lerOutras(form({ x_pt: "  ", x_en: "", x_es: "" }), "x")).toEqual({ ok: true, valor: null });
    expect(lerOutras(form({ x_pt: "Silêncio depois das 22h" }), "x")).toEqual({ ok: false });
    expect(lerOutras(form({ x_pt: " A \n\n B ", x_en: "A\nB", x_es: "A\nB" }), "x")).toEqual({
      ok: true,
      valor: { pt: "A\nB", en: "A\nB", es: "A\nB" },
    });
    expect(linhas("A\nB")).toEqual(["A", "B"]);
    expect(linhas(undefined)).toEqual([]);
  });
});
