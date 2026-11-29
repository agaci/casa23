import { Fragment } from "react";
import { Marcador } from "./marcador";

/** Texto traduzido em que "[A CONFIRMAR]" (ou outro "[...]") aparece como marcador. */
export function Texto({ children }: { children: string }) {
  const partes = children.split(/(\[[^\]]+\])/);
  return partes.map((p, i) =>
    /^\[[^\]]+\]$/.test(p) ? <Marcador key={i}>{p.slice(1, -1)}</Marcador> : <Fragment key={i}>{p}</Fragment>,
  );
}
