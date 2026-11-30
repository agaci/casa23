import { Suspense } from "react";
import { InstalarApp } from "@/components/painel/instalar-app";
import { Navegacao } from "@/components/painel/navegacao";

// Estrutura do painel. Cada página verifica a sessão no servidor (exigirProprietario) antes de mostrar
// qualquer dado; este layout só desenha o menu.
export default function PainelLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh md:grid md:grid-cols-[230px_minmax(0,1fr)]">
      <div className="md:sticky md:top-0 md:h-dvh">
        <Suspense>
          <Navegacao />
        </Suspense>
      </div>
      <main className="mx-auto w-full max-w-[1100px] px-4 pt-5 pb-28 md:px-8 md:pt-8 md:pb-12">
        <InstalarApp />
        {children}
      </main>
    </div>
  );
}
