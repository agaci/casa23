"use client";

import { useCallback, useSyncExternalStore, type ReactNode } from "react";
import { cn } from "cn";
import { Link, usePathname } from "@/i18n/navigation";
import { ID_PESQUISA_TOPO, type Destino } from "./ligacoes";

type Props = {
  preco: ReactNode;
  rotulos: { desde: string; porNoite: string; reservar: string };
  href: Destino;
};

// A pesquisa do topo já ficou para cima do ecrã? (actualizado pelo IntersectionObserver)
let pesquisaPassou = false;

function visivelAgora() {
  // Sem pesquisa do topo (páginas interiores), a barra está sempre visível.
  return document.getElementById(ID_PESQUISA_TOPO) ? pesquisaPassou : true;
}

/**
 * Telemóvel: "Reservar" sempre à mão ao percorrer a página.
 * Na página principal só aparece depois de a pesquisa do topo sair do ecrã.
 */
export function BarraReservar({ preco, rotulos, href }: Props) {
  const pathname = usePathname();

  // Nova subscrição em cada mudança de página: a pesquisa do topo só existe na página principal.
  const subscrever = useCallback(
    (avisar: () => void) => {
      pesquisaPassou = false;
      const alvo = document.getElementById(ID_PESQUISA_TOPO);
      avisar();
      if (!alvo) return () => {};
      const observador = new IntersectionObserver(([e]) => {
        if (!e) return;
        pesquisaPassou = !e.isIntersecting && e.boundingClientRect.top < 0;
        avisar();
      });
      observador.observe(alvo);
      return () => observador.disconnect();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps -- pathname só serve para voltar a subscrever
    [pathname],
  );
  const visivel = useSyncExternalStore(subscrever, visivelAgora, () => false);
  // No percurso de reserva e na página da reserva já há botões próprios: a barra não aparece.
  if (pathname === "/reservar" || pathname.startsWith("/reserva/")) return null;

  return (
    <div
      data-barra-reservar
      aria-hidden={!visivel}
      inert={!visivel}
      className={cn(
        "fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-4 border-t border-areia bg-white px-5 pt-3.5 pb-[max(20px,env(safe-area-inset-bottom))] transition-transform duration-200 md:hidden",
        visivel ? "translate-y-0" : "translate-y-full",
      )}
    >
      <p className="text-sm leading-snug text-texto-secundario">
        {rotulos.desde}
        <br />
        <strong className="font-heading text-[22px] font-medium text-carvao">{preco}</strong> {rotulos.porNoite}
      </p>
      <Link
        href={href}
        className="inline-flex min-h-13 items-center rounded-full bg-poente px-10 font-bold text-white no-underline hover:bg-poente-escuro hover:text-white"
      >
        {rotulos.reservar}
      </Link>
    </div>
  );
}
