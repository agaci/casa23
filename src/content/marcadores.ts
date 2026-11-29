import type { Casa } from "./casa";
import type { FotosGeradas } from "./fotos-esquema";

export type Pendente = { onde: string; oQue: string };

const MARCADOR = /\[[^\]]+\]/;

/**
 * Tudo o que ainda está por preencher no site: valores `null` em src/content/casa.ts,
 * textos com "[...]" nas traduções, fotografias em falta e textos legais em rascunho.
 * Usado por `pnpm marcadores`; com `--estrito` (antes de publicar) falha se a lista não estiver vazia.
 */
export function listarPendentes({
  casa,
  mensagens,
  fotos,
}: {
  casa: Casa;
  mensagens: Record<string, unknown>;
  fotos: FotosGeradas;
}): Pendente[] {
  const pendentes: Pendente[] = [];

  const percorrer = (valor: unknown, caminho: string, ao: (caminho: string, v: unknown) => void) => {
    if (valor !== null && typeof valor === "object") {
      for (const [k, v] of Object.entries(valor)) percorrer(v, caminho ? `${caminho}.${k}` : k, ao);
    } else ao(caminho, valor);
  };

  percorrer(casa, "", (c, v) => {
    if (v === null) pendentes.push({ onde: "src/content/casa.ts", oQue: c });
  });
  if (casa.legalEmRascunho) {
    pendentes.push({ onde: "src/content/casa.ts", oQue: "legalEmRascunho (termos e privacidade em rascunho)" });
  }

  for (const [idioma, m] of Object.entries(mensagens)) {
    percorrer(m, "", (c, v) => {
      if (typeof v === "string" && MARCADOR.test(v)) {
        pendentes.push({ onde: `messages/${idioma}.json`, oQue: `${c}: ${v.match(MARCADOR)![0]}` });
      }
    });
  }

  for (const f of fotos.fotos) {
    if (f.imagem === null) pendentes.push({ onde: "fotos/fotos.json", oQue: `${f.id} (${f.marcador})` });
  }

  return pendentes;
}
