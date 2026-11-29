"use client";

import { Dialog } from "@base-ui/react/dialog";
import { useState, useTransition } from "react";
import { cn } from "cn";
import { BOTAO_PRINCIPAL, BOTAO_SECUNDARIO } from "./formato";

type Resultado = { ok: boolean; mensagem?: string };

/**
 * Botão que corre uma acção do servidor. Com `confirmar`, pede confirmação antes (acções irreversíveis).
 * Mostra a mensagem do resultado por baixo (anunciada a leitores de ecrã).
 */
export function BotaoAccao({
  accao,
  texto,
  confirmar,
  variante = "secundario",
  className,
  aoTerminar,
}: {
  accao: () => Promise<Resultado>;
  texto: string;
  confirmar?: { titulo: string; texto: string; botao: string };
  variante?: "principal" | "secundario" | "perigo";
  className?: string;
  /** Chamado depois de a acção correr com sucesso. */
  aoTerminar?: () => void;
}) {
  const [aCorrer, iniciar] = useTransition();
  const [resultado, setResultado] = useState<Resultado | null>(null);
  const [aberto, setAberto] = useState(false);
  const correr = () =>
    iniciar(async () => {
      const r = await accao();
      setResultado(r);
      setAberto(false);
      if (r.ok) aoTerminar?.();
    });
  const estilo =
    variante === "principal"
      ? BOTAO_PRINCIPAL
      : variante === "perigo"
        ? "inline-flex min-h-toque items-center justify-center rounded-full border-2 border-poente-escuro px-6 font-bold text-poente-escuro hover:bg-areia-clara disabled:opacity-50"
        : BOTAO_SECUNDARIO;

  return (
    <div className={cn("flex flex-col gap-1", className)}>
      {confirmar ? (
        <Dialog.Root open={aberto} onOpenChange={setAberto}>
          <Dialog.Trigger className={estilo} disabled={aCorrer}>
            {texto}
          </Dialog.Trigger>
          <Dialog.Portal>
            <Dialog.Backdrop className="fixed inset-0 z-50 bg-carvao/40" />
            <Dialog.Popup className="fixed inset-x-4 top-1/2 z-50 mx-auto flex max-w-[420px] -translate-y-1/2 flex-col gap-4 rounded-xl bg-cal p-5 shadow-xl">
              <Dialog.Title className="font-heading text-2xl">{confirmar.titulo}</Dialog.Title>
              <Dialog.Description className="text-texto-secundario">{confirmar.texto}</Dialog.Description>
              <div className="flex flex-wrap justify-end gap-3">
                <Dialog.Close className={BOTAO_SECUNDARIO}>Voltar</Dialog.Close>
                <button type="button" onClick={correr} disabled={aCorrer} className={BOTAO_PRINCIPAL}>
                  {aCorrer ? "…" : confirmar.botao}
                </button>
              </div>
            </Dialog.Popup>
          </Dialog.Portal>
        </Dialog.Root>
      ) : (
        <button type="button" onClick={correr} disabled={aCorrer} className={estilo}>
          {aCorrer ? "…" : texto}
        </button>
      )}
      <p aria-live="polite" className={cn("text-sm", resultado?.ok === false ? "font-semibold text-poente-escuro" : "text-texto-secundario")}>
        {resultado?.mensagem}
      </p>
    </div>
  );
}
