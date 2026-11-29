"use client";

import { Check, Copy } from "lucide-react";
import { useState } from "react";

/** Campo só de leitura com botão para copiar (ex.: a ligação do calendário para colar no Airbnb). */
export function Copiar({ valor, rotulo }: { valor: string; rotulo: string }) {
  const [copiado, setCopiado] = useState(false);
  return (
    <div className="flex flex-col gap-1.5">
      <span className="font-bold">{rotulo}</span>
      <div className="flex gap-2">
        <input
          readOnly
          value={valor}
          aria-label={rotulo}
          onFocus={(e) => e.currentTarget.select()}
          className="min-h-toque min-w-0 flex-1 rounded-md border border-contorno bg-areia-clara px-3 font-mono text-sm"
        />
        <button
          type="button"
          onClick={async () => {
            await navigator.clipboard.writeText(valor);
            setCopiado(true);
            setTimeout(() => setCopiado(false), 2000);
          }}
          className="inline-flex min-h-toque min-w-toque items-center justify-center gap-1.5 rounded-full border-2 border-carvao px-4 font-bold"
        >
          {copiado ? <Check aria-hidden size={18} /> : <Copy aria-hidden size={18} />}
          <span aria-live="polite">{copiado ? "Copiado" : "Copiar"}</span>
        </button>
      </div>
    </div>
  );
}
