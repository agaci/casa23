"use client";

import { DownloadIcon, XIcon } from "lucide-react";
import { useEffect, useState, useSyncExternalStore } from "react";

type PedidoInstalacao = Event & { prompt(): Promise<void>; userChoice: Promise<{ outcome: "accepted" | "dismissed" }> };

const DISPENSADO = "casa23-instalar-dispensado";
const semSubscricao = () => () => {};

/** Já instalada (aberta como app) ou dispensada neste aparelho. */
function naoMostrar(): boolean {
  const instalada =
    window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
  return instalada || localStorage.getItem(DISPENSADO) !== null;
}

/** iPhone/iPad: o Safari não oferece instalação automática; mostram-se os passos. */
function eIos(): boolean {
  return /iPhone|iPad|iPod/.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
}

/**
 * Convite para instalar o painel como app. Só aparece quando o aparelho o permite e a app ainda não está instalada:
 * Android e computador (Chrome/Edge) instalam com um toque; no iPhone/iPad (Safari) mostra os passos.
 * "Agora não" esconde-o neste aparelho (localStorage, não é um cookie).
 */
export function InstalarApp() {
  // No servidor (e na primeira passagem no navegador) não se mostra nada.
  const escondido = useSyncExternalStore(semSubscricao, naoMostrar, () => true);
  const ios = useSyncExternalStore(semSubscricao, eIos, () => false);
  const [pedido, setPedido] = useState<PedidoInstalacao | null>(null);
  const [fechado, setFechado] = useState(false);
  const [passos, setPassos] = useState(false);

  useEffect(() => {
    const aoPedir = (e: Event) => {
      e.preventDefault();
      setPedido(e as PedidoInstalacao);
    };
    const aoInstalar = () => setFechado(true);
    window.addEventListener("beforeinstallprompt", aoPedir);
    window.addEventListener("appinstalled", aoInstalar);
    return () => {
      window.removeEventListener("beforeinstallprompt", aoPedir);
      window.removeEventListener("appinstalled", aoInstalar);
    };
  }, []);

  if (escondido || fechado || (!pedido && !ios)) return null;

  const instalar = async () => {
    if (!pedido) return setPassos(true);
    await pedido.prompt();
    const { outcome } = await pedido.userChoice;
    if (outcome === "accepted") setFechado(true);
    setPedido(null);
  };
  const dispensar = () => {
    localStorage.setItem(DISPENSADO, "1");
    setFechado(true);
  };

  return (
    <aside aria-label="Instalar a app" className="mb-4 flex flex-col gap-2 rounded-xl border border-areia bg-white p-4" data-instalar-app>
      <div className="flex flex-wrap items-center gap-3">
        <p className="min-w-0 flex-1">
          <strong>Instalar o painel como app</strong>
          <span className="block text-sm text-texto-secundario">Abre directamente do ecrã inicial, em janela própria.</span>
        </p>
        <button
          type="button"
          onClick={instalar}
          className="inline-flex min-h-toque items-center gap-2 rounded-full bg-eucalipto px-5 font-bold text-white hover:bg-carvao"
        >
          <DownloadIcon aria-hidden="true" className="size-5" />
          Instalar
        </button>
        <button
          type="button"
          onClick={dispensar}
          aria-label="Agora não"
          className="inline-flex size-toque items-center justify-center rounded-md text-texto-secundario hover:bg-areia-clara"
        >
          <XIcon aria-hidden="true" className="size-5" />
        </button>
      </div>
      {passos && (
        <ol className="list-decimal pl-5 text-sm" data-passos-ios>
          <li>No Safari, toque em Partilhar (o quadrado com a seta para cima).</li>
          <li>Escolha «Adicionar ao ecrã principal» e confirme.</li>
        </ol>
      )}
    </aside>
  );
}
