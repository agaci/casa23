import Link from "next/link";
import { Suspense } from "react";
import { dataValida } from "@/motor/regras";
import { exigirProprietario } from "@/servidor/sessao";
import { SoNoNavegador } from "@/components/painel/so-no-navegador";
import { FormularioNovaReserva } from "./formulario";

export const metadata = { title: "Nova reserva · Casa 23" };

export default function NovaReserva({ searchParams }: PageProps<"/admin/reservas/nova">) {
  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin/reservas" className="inline-flex min-h-toque items-center self-start font-semibold">
        ← Reservas
      </Link>
      <h1 className="text-[30px] leading-tight md:text-[38px]">Nova reserva</h1>
      <Suspense fallback={<p aria-busy="true">…</p>}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/admin/reservas/nova">["searchParams"] }) {
  await exigirProprietario();
  const q = await searchParams;
  const valida = (v: unknown) => (typeof v === "string" && dataValida(v) ? v : "");
  return (
    <SoNoNavegador reserva={<div className="min-h-[60svh]" aria-busy="true" />}>
      <FormularioNovaReserva entrada={valida(q.entrada)} saida={valida(q.saida)} />
    </SoNoNavegador>
  );
}
