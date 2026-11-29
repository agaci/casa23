import { cloneElement, type ReactElement } from "react";
import { cn } from "cn";

/** Campo de formulário do site: rótulo, controlo e mensagem de erro ligada (aria-describedby). */
export function Campo({ id, rotulo, erro, children }: { id: string; rotulo: string; erro: string | null; children: ReactElement<Record<string, unknown>> }) {
  // O campo com erro é anunciado como inválido e ligado à mensagem.
  const campo = cloneElement(children, erro ? { "aria-invalid": true, "aria-describedby": `erro-${id}` } : {});
  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="font-semibold">
        {rotulo}
      </label>
      <div
        className={cn(
          "[&>*]:min-h-toque [&>*]:w-full [&>*]:rounded-md [&>*]:border [&>*]:border-contorno [&>*]:bg-white [&>*]:px-3.5 [&>*]:py-2.5 [&>*]:text-base",
          "[&>*]:focus:outline-2 [&>*]:focus:outline-offset-1 [&>*]:focus:outline-eucalipto",
          erro && "[&>*]:border-poente-escuro",
        )}
      >
        {campo}
      </div>
      {erro && (
        <p id={`erro-${id}`} className="text-sm font-semibold text-poente-escuro">
          {erro}
        </p>
      )}
    </div>
  );
}
