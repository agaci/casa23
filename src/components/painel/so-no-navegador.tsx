"use client";

import { useSyncExternalStore, type ReactNode } from "react";

const semSubscricao = () => () => {};

/** Desenha só no navegador (conteúdo com Intl/crypto que podia diferir do servidor). */
export function SoNoNavegador({ children, reserva = null }: { children: ReactNode; reserva?: ReactNode }) {
  const noNavegador = useSyncExternalStore(semSubscricao, () => true, () => false);
  return noNavegador ? children : reserva;
}
