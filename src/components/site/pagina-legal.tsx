import type { ReactNode } from "react";
import { casa } from "@/content/casa";
import { Texto } from "./texto";

/** Termos e privacidade. Enquanto `casa.legalEmRascunho`, mostra o aviso de rascunho (e as páginas não são indexadas). */
export function PaginaLegal({
  titulo,
  avisoRascunho,
  seccoes,
}: {
  titulo: string;
  avisoRascunho: string;
  /** Texto com marcadores "[...]", ou conteúdo já composto (ex.: dependente da base de dados). */
  seccoes: { titulo: string; texto: string | ReactNode }[];
}) {
  return (
    <article className="mx-auto flex max-w-[760px] flex-col gap-8 px-5 pt-8 pb-16 md:pt-14 md:pb-24">
      <h1 className="text-[38px] leading-[1.1] md:text-[52px]">{titulo}</h1>
      {casa.legalEmRascunho && (
        <p role="note" className="rounded-md border border-poente bg-areia-clara px-4 py-3 font-semibold">
          {avisoRascunho}
        </p>
      )}
      {seccoes.map((s) => (
        <section key={s.titulo} className="flex flex-col gap-2">
          <h2 className="text-2xl md:text-[28px]">{s.titulo}</h2>
          <p className="text-texto-secundario">
            {typeof s.texto === "string" ? <Texto>{s.texto}</Texto> : s.texto}
          </p>
        </section>
      ))}
    </article>
  );
}
