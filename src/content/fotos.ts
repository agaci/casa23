import gerado from "./fotos.gerado.json";
import type { Foto, FotosGeradas, Lugar } from "./fotos-esquema";

export type { Foto, FotoComImagem, Imagem, Lugar } from "./fotos-esquema";

// Gerado por `pnpm fotos` a partir de fotos/fotos.json. Um teste unitário valida o formato.
const dados = gerado as FotosGeradas;

/** Fotografias (e espaços reservados) de um lugar, pela ordem de fotos/fotos.json. */
export function fotosEm(lugar: Lugar): Foto[] {
  return dados.fotos.filter((f) => f.lugares.includes(lugar));
}

/** A primeira fotografia (ou espaço reservado) de um lugar. */
export function fotoEm(lugar: Lugar): Foto | undefined {
  return fotosEm(lugar)[0];
}

export const imagemPartilha = dados.partilha;
