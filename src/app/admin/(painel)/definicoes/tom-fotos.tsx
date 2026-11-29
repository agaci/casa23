"use client";

import { useState } from "react";
import { filtroFotos, LIMITES_TOM, type TomFotos } from "@/content/opcoes-casa";

const ROTULOS: Record<keyof TomFotos, { nome: string; ajuda: string }> = {
  brilho: { nome: "Brilho", ajuda: "100 % = como a fotografia original." },
  contraste: { nome: "Contraste", ajuda: "Acima de 100 %: mais força e menos ar esbatido." },
  saturacao: { nome: "Saturação", ajuda: "Abaixo de 100 %: cores mais suaves." },
  calor: { nome: "Calor", ajuda: "Tom quente, próximo da areia e da madeira do site. 0 % = sem." },
};

/** Barras do tom das fotografias, com pré-visualização imediata (só fica no site depois de guardar). */
export function EditorTom({ inicial, fotos }: { inicial: TomFotos; fotos: { src: string; alt: string }[] }) {
  const [tom, setTom] = useState(inicial);
  return (
    <div className="flex flex-col gap-4">
      <div className="grid grid-cols-3 gap-2" data-previsao-tom>
        {fotos.map((f) => (
          // eslint-disable-next-line @next/next/no-img-element -- pré-visualização no painel; as versões já estão optimizadas
          <img
            key={f.src}
            src={f.src}
            alt={f.alt}
            className="aspect-[4/3] w-full rounded-md object-cover"
            style={{ filter: filtroFotos(tom) }}
          />
        ))}
      </div>
      {(Object.keys(ROTULOS) as (keyof TomFotos)[]).map((k) => (
        // O rótulo aponta para a barra (htmlFor); o valor (<output>) fica fora do <label>.
        <div key={k} className="flex flex-col gap-1">
          <div className="flex justify-between">
            <label htmlFor={`tom-${k}`} className="font-semibold">
              {ROTULOS[k].nome}
            </label>
            <output htmlFor={`tom-${k}`} className="tabular-nums">
              {tom[k]} %
            </output>
          </div>
          <input
            id={`tom-${k}`}
            type="range"
            name={k}
            min={LIMITES_TOM[k].min}
            max={LIMITES_TOM[k].max}
            step={1}
            value={tom[k]}
            aria-valuetext={`${tom[k]} %`}
            aria-describedby={`tom-${k}-ajuda`}
            onChange={(e) => setTom({ ...tom, [k]: Number(e.target.value) })}
            className="min-h-toque w-full accent-eucalipto"
          />
          <span id={`tom-${k}-ajuda`} className="text-sm text-texto-secundario">
            {ROTULOS[k].ajuda}
          </span>
        </div>
      ))}
    </div>
  );
}
