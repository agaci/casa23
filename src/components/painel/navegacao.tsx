"use client";

import { CalendarDaysIcon, EuroIcon, HomeIcon, ListIcon, SettingsIcon } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "cn";

const ITENS = [
  { href: "/admin", texto: "Hoje", icone: HomeIcon },
  { href: "/admin/calendario", texto: "Calendário", icone: CalendarDaysIcon },
  { href: "/admin/reservas", texto: "Reservas", icone: ListIcon },
  { href: "/admin/precos", texto: "Preços", icone: EuroIcon },
  { href: "/admin/definicoes", texto: "Definições", icone: SettingsIcon },
] as const;

/** Telemóvel: menu em baixo. Computador: menu lateral. */
export function Navegacao() {
  const pathname = usePathname();
  const activo = (href: string) => (href === "/admin" ? pathname === "/admin" : pathname.startsWith(href));
  return (
    <nav aria-label="Painel" className="fixed inset-x-0 bottom-0 z-40 border-t border-areia bg-white px-1.5 pt-2 pb-[max(14px,env(safe-area-inset-bottom))] md:static md:inset-auto md:flex md:h-full md:flex-col md:gap-1 md:border-t-0 md:border-r md:p-4">
      <p className="hidden px-3 pb-4 font-heading text-2xl font-medium md:block">Casa 23</p>
      <ul className="grid grid-cols-5 md:flex md:flex-col md:gap-1">
        {ITENS.map(({ href, texto, icone: Icone }) => (
          <li key={href}>
            <Link
              href={href}
              aria-current={activo(href) ? "page" : undefined}
              className={cn(
                "flex min-h-12 flex-col items-center justify-center gap-0.5 rounded-md text-[12px] font-bold text-carvao no-underline md:flex-row md:justify-start md:gap-3 md:px-3 md:text-[15px]",
                activo(href) ? "bg-eucalipto text-white hover:text-white" : "hover:bg-areia-clara hover:text-carvao",
              )}
            >
              <Icone aria-hidden="true" className="size-5 md:size-5" />
              {texto}
            </Link>
          </li>
        ))}
      </ul>
    </nav>
  );
}
