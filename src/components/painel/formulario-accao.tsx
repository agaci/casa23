"use client";

import { startTransition, useActionState, type FormEvent, type ReactNode } from "react";
import { cn } from "cn";
import { BOTAO_PRINCIPAL } from "./formato";

type Resultado = { ok: boolean; mensagem?: string };

/** Formulário ligado a uma acção do servidor (useActionState), com a mensagem do resultado. */
export function FormularioAccao({
  accao,
  botao,
  children,
  className,
}: {
  accao: (anterior: Resultado, form: FormData) => Promise<Resultado>;
  botao: string;
  children: ReactNode;
  className?: string;
}) {
  const [estado, correr, aCorrer] = useActionState(accao, { ok: true });
  // onSubmit em vez de `action`: com `action`, o React limpa o formulário depois de cada envio e,
  // se a gravação for recusada (ex.: NIF inválido), perdia-se tudo o que foi escrito.
  const submeter = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    // O botão usado (ex.: "Repor valores iniciais", name="repor") também vai nos dados.
    const dados = new FormData(e.currentTarget, (e.nativeEvent as SubmitEvent).submitter);
    startTransition(() => correr(dados));
  };
  return (
    <form onSubmit={submeter} className={cn("flex flex-col gap-3", className)}>
      {children}
      <button type="submit" disabled={aCorrer} className={cn(BOTAO_PRINCIPAL, "self-start")}>
        {aCorrer ? "…" : botao}
      </button>
      <p role="status" className={cn("text-sm", estado.ok ? "text-texto-secundario" : "font-semibold text-poente-escuro")}>
        {estado.mensagem}
      </p>
    </form>
  );
}

export function Campo({ rotulo, children, ajuda }: { rotulo: string; children: ReactNode; ajuda?: string }) {
  return (
    <label className="flex flex-col gap-1.5 font-semibold">
      {rotulo}
      {children}
      {ajuda && <span className="text-sm font-normal text-texto-secundario">{ajuda}</span>}
    </label>
  );
}
