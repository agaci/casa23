"use client";

import { Dialog } from "@base-ui/react/dialog";
import { ChevronLeftIcon, ChevronRightIcon, XIcon } from "lucide-react";
import { useLocale, useTranslations } from "next-intl";
import { useRef, useState, type PointerEvent } from "react";
import { cn } from "cn";
import type { Foto, FotoComImagem } from "@/content/fotos";
import { Fotografia } from "./fotografia";

type Props = {
  fotos: Foto[];
  /**
   * principal: página inicial (duas grandes e as restantes pequenas; no telemóvel, faixa deslizante).
   * completa: página A Casa (grelha regular).
   */
  variante: "principal" | "completa";
};

/** Galeria que abre em ecrã inteiro. Os espaços reservados aparecem mas não abrem. */
export function Galeria({ fotos, variante }: Props) {
  const t = useTranslations("Galeria");
  const locale = useLocale() as "pt" | "en" | "es";
  const comImagem = fotos.filter((f): f is FotoComImagem => f.imagem !== null);
  const [aberta, setAberta] = useState<number | null>(null);

  const abrir = (foto: FotoComImagem) => setAberta(comImagem.indexOf(foto));

  const miniatura = (foto: Foto, classe: string, sizes: string) =>
    foto.imagem === null ? (
      <Fotografia key={foto.id} foto={foto} sizes={sizes} className={cn(classe, "rounded-[18px]")} />
    ) : (
      <button
        key={foto.id}
        type="button"
        onClick={() => abrir(foto)}
        aria-label={t("abrir", { alt: foto.alt[locale] })}
        className={cn(
          classe,
          "group relative block overflow-hidden rounded-[18px] focus-visible:ring-3 focus-visible:ring-eucalipto focus-visible:ring-offset-2 focus-visible:outline-none",
        )}
      >
        <Fotografia
          foto={foto}
          sizes={sizes}
          className="size-full transition-transform duration-500 group-hover:scale-[1.02]"
        />
      </button>
    );

  let grelha;
  if (variante === "principal") {
    const [a, b, ...resto] = fotos;
    grelha = (
      <>
        {/* Telemóvel: faixa deslizante */}
        <div className="-mx-5 flex snap-x snap-mandatory gap-2.5 overflow-x-auto px-5 pb-2 md:hidden">
          {fotos.map((f) => miniatura(f, "h-[200px] w-[270px] shrink-0 snap-start", "270px"))}
        </div>
        {/* Computador: duas grandes, depois as pequenas */}
        <div className="hidden flex-col gap-4 md:flex">
          <div className="flex flex-wrap gap-4">
            {[a, b].map((f) => f && miniatura(f, "h-[420px] min-w-0 flex-[1_1_380px]", "(min-width: 768px) 45vw, 100vw"))}
          </div>
          {resto.length > 0 && (
            <div className="flex flex-wrap gap-4">
              {resto.map((f) => miniatura(f, "h-[220px] min-w-0 flex-[1_1_220px]", "(min-width: 768px) 23vw, 100vw"))}
            </div>
          )}
        </div>
      </>
    );
  } else {
    grelha = (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {fotos.map((f) => miniatura(f, "aspect-[4/3] w-full", "(min-width: 1024px) 30vw, (min-width: 640px) 45vw, 100vw"))}
      </div>
    );
  }

  return (
    <>
      {grelha}
      <EcraInteiro fotos={comImagem} indice={aberta} aoMudar={setAberta} />
    </>
  );
}

function EcraInteiro({
  fotos,
  indice,
  aoMudar,
}: {
  fotos: FotoComImagem[];
  indice: number | null;
  aoMudar: (i: number | null) => void;
}) {
  const t = useTranslations("Galeria");
  const locale = useLocale() as "pt" | "en" | "es";
  const inicioToque = useRef<number | null>(null);
  const total = fotos.length;
  const foto = indice === null ? undefined : fotos[indice];

  const ir = (passo: number) => {
    if (indice === null || total === 0) return;
    aoMudar((indice + passo + total) % total);
  };

  const aoTocar = (e: PointerEvent) => {
    inicioToque.current = e.clientX;
  };
  const aoLargar = (e: PointerEvent) => {
    if (inicioToque.current === null) return;
    const dx = e.clientX - inicioToque.current;
    inicioToque.current = null;
    if (Math.abs(dx) > 50) ir(dx < 0 ? 1 : -1);
  };

  const botao =
    "inline-flex size-12 items-center justify-center rounded-full bg-white/10 text-white hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white focus-visible:outline-none";

  return (
    <Dialog.Root open={indice !== null} onOpenChange={(aberto) => !aberto && aoMudar(null)}>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-carvao/95 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup
          className="fixed inset-0 z-50 flex flex-col text-cal outline-none"
          onKeyDown={(e) => {
            if (e.key === "ArrowRight") ir(1);
            if (e.key === "ArrowLeft") ir(-1);
          }}
        >
          <div className="flex items-center justify-between px-4 pt-3 md:px-6">
            <Dialog.Title className="text-sm">
              <span className="sr-only">{t("dialogo")}: </span>
              {indice !== null && t("contador", { atual: indice + 1, total })}
            </Dialog.Title>
            <Dialog.Close aria-label={t("fechar")} className={botao}>
              <XIcon aria-hidden="true" className="size-6" />
            </Dialog.Close>
          </div>

          <div
            className="relative flex min-h-0 flex-1 touch-pan-y items-center justify-center px-2 md:px-20"
            onPointerDown={aoTocar}
            onPointerUp={aoLargar}
          >
            {foto && (
              <Fotografia
                key={foto.id}
                foto={foto}
                sizes="100vw"
                className="max-h-full w-auto max-w-full object-contain!"
                prioridade
              />
            )}
            {total > 1 && (
              <>
                <button
                  type="button"
                  onClick={() => ir(-1)}
                  aria-label={t("anterior")}
                  className={cn(botao, "absolute left-4 hidden md:inline-flex")}
                >
                  <ChevronLeftIcon aria-hidden="true" className="size-7" />
                </button>
                <button
                  type="button"
                  onClick={() => ir(1)}
                  aria-label={t("seguinte")}
                  className={cn(botao, "absolute right-4 hidden md:inline-flex")}
                >
                  <ChevronRightIcon aria-hidden="true" className="size-7" />
                </button>
              </>
            )}
          </div>

          <div className="flex items-center justify-between gap-4 px-4 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] md:justify-center md:px-6 md:pb-6">
            {total > 1 && (
              <button type="button" onClick={() => ir(-1)} aria-label={t("anterior")} className={cn(botao, "md:hidden")}>
                <ChevronLeftIcon aria-hidden="true" className="size-7" />
              </button>
            )}
            <p className="text-center text-sm text-areia-clara" aria-live="polite">
              {foto?.alt[locale]}
            </p>
            {total > 1 && (
              <button type="button" onClick={() => ir(1)} aria-label={t("seguinte")} className={cn(botao, "md:hidden")}>
                <ChevronRightIcon aria-hidden="true" className="size-7" />
              </button>
            )}
          </div>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
