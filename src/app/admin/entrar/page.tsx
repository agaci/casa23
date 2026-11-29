import { Suspense } from "react";
import { FormularioEntrar } from "./formulario";

export const metadata = { title: "Entrar · Casa 23" };

export default function Entrar() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[420px] flex-col justify-center gap-6 px-5 py-12">
      <p className="font-heading text-2xl font-medium">Casa 23</p>
      <h1 className="text-[32px] leading-tight">Entrar no painel</h1>
      <Suspense>
        <FormularioEntrar />
      </Suspense>
    </main>
  );
}
