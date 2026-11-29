// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { casa } from "@/content/casa";
import type { FotosGeradas } from "@/content/fotos-esquema";
import { listarPendentes } from "@/content/marcadores";
import { render } from "@testing-library/react";
import { Texto } from "@/components/site/texto";

const semFotos: FotosGeradas = { manifesto: "", partilha: null, fotos: [] };

describe("marcadores", () => {
  it("lista os textos legais em rascunho", () => {
    const lista = listarPendentes({ casa: { ...casa, legalEmRascunho: true }, mensagens: {}, fotos: semFotos });
    expect(lista.map((p) => p.oQue)).toEqual(["legalEmRascunho (termos e privacidade em rascunho)"]);
  });

  it("lista textos com [A CONFIRMAR] e fotografias em falta", () => {
    const lista = listarPendentes({
      casa: { ...casa, legalEmRascunho: false },
      mensagens: { pt: { Perguntas: { wifiResposta: "Wi-Fi: [A CONFIRMAR]", outra: "Sim." } } },
      fotos: { ...semFotos, fotos: [{ id: "quarto-1", lugares: ["galeria"], marcador: "quarto 1", imagem: null }] },
    });
    expect(lista.filter((p) => p.onde === "messages/pt.json").map((p) => p.oQue)).toEqual([
      "Perguntas.wifiResposta: [A CONFIRMAR]",
    ]);
    expect(lista.some((p) => p.onde === "fotos/fotos.json" && p.oQue.startsWith("quarto-1"))).toBe(true);
  });

  it("com tudo preenchido a lista fica vazia (a publicação pode avançar)", () => {
    const completa = { ...casa, legalEmRascunho: false };
    expect(listarPendentes({ casa: completa, mensagens: { pt: { a: "texto" } }, fotos: semFotos })).toEqual([]);
  });

  it("os marcadores nos textos aparecem destacados", () => {
    const { container } = render(<Texto>{"Wi-Fi: [A CONFIRMAR]"}</Texto>);
    expect(container.querySelector("[data-marcador]")?.textContent).toBe("[A CONFIRMAR]");
    expect(container.textContent).toBe("Wi-Fi: [A CONFIRMAR]");
  });
});
