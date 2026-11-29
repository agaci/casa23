// Regras da palavra-passe do painel (servidor e navegador).

export const MINIMO_CARACTERES = 12;
const MINIMO_DIFERENTES = 6;

/** Motivo para recusar a palavra-passe, ou null se servir. */
export function problemaPalavraPasse(p: string): string | null {
  if (p.length < MINIMO_CARACTERES) return `A palavra-passe tem de ter pelo menos ${MINIMO_CARACTERES} caracteres.`;
  if (new Set(p).size < MINIMO_DIFERENTES) {
    return `A palavra-passe é demasiado fácil: use pelo menos ${MINIMO_DIFERENTES} caracteres diferentes (uma frase com espaços serve).`;
  }
  return null;
}
