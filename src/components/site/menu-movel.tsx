"use client";

import { Dialog } from "@base-ui/react/dialog";
import { MenuIcon, XIcon } from "lucide-react";
import { useState } from "react";
import { Link } from "@/i18n/navigation";
import type { Destino } from "./ligacoes";

type Props = {
  itens: { href: Destino; texto: string }[];
  reservar: { href: Destino; texto: string };
  rotulos: { abrir: string; fechar: string; menu: string; nav: string };
};

/** Menu do telemóvel e de ecrãs estreitos: painel lateral com as mesmas ligações do cabeçalho. */
export function MenuMovel({ itens, reservar, rotulos }: Props) {
  const [aberto, setAberto] = useState(false);
  const fechar = () => setAberto(false);

  return (
    <Dialog.Root open={aberto} onOpenChange={setAberto}>
      <Dialog.Trigger
        aria-label={rotulos.abrir}
        className="inline-flex size-toque items-center justify-center rounded-md text-carvao hover:bg-areia-clara lg:hidden"
      >
        <MenuIcon aria-hidden="true" className="size-6" />
      </Dialog.Trigger>
      <Dialog.Portal>
        <Dialog.Backdrop className="fixed inset-0 z-50 bg-carvao/40 transition-opacity duration-200 data-ending-style:opacity-0 data-starting-style:opacity-0" />
        <Dialog.Popup className="fixed inset-y-0 right-0 z-50 flex w-[min(86vw,360px)] flex-col gap-6 bg-cal px-6 pt-3 pb-8 shadow-xl transition-transform duration-200 data-ending-style:translate-x-full data-starting-style:translate-x-full">
          <div className="flex items-center justify-between">
            <Dialog.Title className="font-heading text-2xl font-medium">{rotulos.menu}</Dialog.Title>
            <Dialog.Close
              aria-label={rotulos.fechar}
              className="-mr-2 inline-flex size-toque items-center justify-center rounded-md text-carvao hover:bg-areia-clara"
            >
              <XIcon aria-hidden="true" className="size-6" />
            </Dialog.Close>
          </div>
          <nav aria-label={rotulos.nav}>
            <ul className="flex flex-col">
              {itens.map((i) => (
                <li key={i.texto} className="border-b border-areia">
                  <Link
                    href={i.href}
                    onClick={fechar}
                    className="flex min-h-14 items-center text-lg font-semibold text-carvao no-underline"
                  >
                    {i.texto}
                  </Link>
                </li>
              ))}
            </ul>
          </nav>
          <Link
            href={reservar.href}
            onClick={fechar}
            className="inline-flex min-h-13 items-center justify-center rounded-full bg-poente px-8 font-bold text-white no-underline hover:bg-poente-escuro hover:text-white"
          >
            {reservar.texto}
          </Link>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
