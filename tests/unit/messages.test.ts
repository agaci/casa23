import { describe, expect, it } from "vitest";
import pt from "../../messages/pt.json";
import en from "../../messages/en.json";
import es from "../../messages/es.json";

function keys(obj: unknown, prefix = ""): string[] {
  if (typeof obj !== "object" || obj === null) return [prefix];
  return Object.entries(obj).flatMap(([k, v]) => keys(v, prefix ? `${prefix}.${k}` : k));
}

describe("mensagens", () => {
  const base = keys(pt).sort();

  it.each([
    ["en", en],
    ["es", es],
  ])("%s tem exactamente as mesmas chaves que pt", (_nome, messages) => {
    expect(keys(messages).sort()).toEqual(base);
  });

  it.each([
    ["pt", pt],
    ["en", en],
    ["es", es],
  ])("%s não tem textos vazios", (_nome, messages) => {
    const vazios = keys(messages).filter((k) => {
      const v = k.split(".").reduce<unknown>((o, p) => (o as Record<string, unknown>)[p], messages);
      return typeof v !== "string" || v.trim() === "";
    });
    expect(vazios).toEqual([]);
  });
});
