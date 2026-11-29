import type { ReactNode } from "react";
import { cn } from "cn";

/** Abertura das páginas interiores: título em duas linhas e texto de entrada. */
export function AberturaPagina({ linha1, linha2, intro }: { linha1: string; linha2?: string; intro?: ReactNode }) {
  return (
    <header className="flex flex-col gap-5 px-5 pt-8 pb-10 md:flex-row md:flex-wrap md:items-end md:justify-between md:gap-10 md:px-[5%] md:pt-14 md:pb-16">
      <h1 className="text-[38px] leading-[1.1] md:flex-[1_1_420px] md:text-[clamp(44px,4.8vw,64px)]">
        {linha1}
        {linha2 && (
          <>
            <br />
            {linha2}
          </>
        )}
      </h1>
      {intro && <p className="max-w-[560px] text-texto-secundario md:flex-[1_1_360px] md:text-lg">{intro}</p>}
    </header>
  );
}

export function Seccao({
  titulo,
  id,
  children,
  className,
}: {
  titulo: string;
  id: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section aria-labelledby={id} className={cn("flex flex-col gap-8 px-5 py-12 md:px-[5%] md:py-20", className)}>
      <h2 id={id} className="text-[30px] leading-[1.15] md:text-[40px]">
        {titulo}
      </h2>
      {children}
    </section>
  );
}

export const PILULA_RESERVAR =
  "inline-flex min-h-13 items-center justify-center self-start rounded-full bg-poente px-8 font-bold text-white no-underline hover:bg-poente-escuro hover:text-white";
