"use client";

import { useEffect } from "react";

/** Regista o service worker (/sw.js) para o site e o painel funcionarem como app. Só em produção. */
export function RegistarSW() {
  useEffect(() => {
    if (process.env.NODE_ENV !== "production" || !("serviceWorker" in navigator)) return;
    navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => {
      // Sem service worker o site funciona na mesma (só não fica instalável nem mostra "Sem ligação").
    });
  }, []);
  return null;
}
