import { redirect } from "next/navigation";
import { Suspense } from "react";
import { exigirSessao } from "@/servidor/sessao";
import { ActivarDoisFactores } from "./activar";

export const metadata = { title: "Segundo factor · Casa 23" };

export default function Seguranca() {
  return (
    <main className="mx-auto flex min-h-dvh max-w-[520px] flex-col justify-center gap-6 px-5 py-12">
      <p className="font-heading text-2xl font-medium">Casa 23</p>
      <h1 className="text-[32px] leading-tight">Activar o segundo factor</h1>
      <Suspense fallback={<p>…</p>}>
        <Conteudo />
      </Suspense>
    </main>
  );
}

async function Conteudo() {
  const s = await exigirSessao();
  if (s.user.twoFactorEnabled) redirect("/admin");
  return <ActivarDoisFactores />;
}
