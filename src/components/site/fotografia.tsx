import { useLocale } from "next-intl";
import { cn } from "cn";
import type { Foto } from "@/content/fotos";
import { Marcador } from "./marcador";

type Props = {
  foto: Foto;
  /** Atributo `sizes` (largura ocupada em cada ecrã), para o navegador escolher o ficheiro certo. */
  sizes: string;
  className?: string;
  /** Imagem principal do ecrã: carrega de imediato e com prioridade. */
  prioridade?: boolean;
  /** Fundo do espaço reservado quando não há fotografia. */
  tom?: "claro" | "escuro";
};

/**
 * Fotografia optimizada (AVIF com alternativa WebP), gerada por `pnpm fotos`.
 * Sem ficheiro, mostra o espaço reservado com o marcador.
 */
export function Fotografia({ foto, sizes, className, prioridade, tom = "claro" }: Props) {
  const locale = useLocale();

  if (foto.imagem === null) {
    return (
      <div
        className={cn(
          className,
          // Depois de className: o espaço reservado é sempre flex, para centrar o marcador.
          "flex items-center justify-center p-4 text-center",
          tom === "claro" ? "bg-areia-clara text-eucalipto" : "bg-eucalipto-escuro text-areia",
        )}
      >
        <Marcador>{`FOTO: ${foto.marcador}`}</Marcador>
      </div>
    );
  }

  const { imagem } = foto;
  const srcSet = (formato: "avif" | "webp") =>
    imagem.larguras.map((l) => `/fotos/${imagem.base}-${l}.${formato} ${l}w`).join(", ");
  const alternativa = imagem.larguras.find((l) => l >= 1080) ?? imagem.larguras.at(-1)!;

  return (
    <picture className="contents">
      <source type="image/avif" srcSet={srcSet("avif")} sizes={sizes} />
      <source type="image/webp" srcSet={srcSet("webp")} sizes={sizes} />
      <img
        src={`/fotos/${imagem.base}-${alternativa}.webp`}
        alt={foto.alt[locale as keyof typeof foto.alt]}
        width={imagem.largura}
        height={imagem.altura}
        loading={prioridade ? "eager" : "lazy"}
        fetchPriority={prioridade ? "high" : undefined}
        decoding="async"
        className={cn("foto-tom object-cover", className)}
        style={{
          objectPosition: foto.foco,
          backgroundImage: `url(${imagem.desfocada})`,
          backgroundSize: "cover",
          backgroundPosition: foto.foco,
        }}
      />
    </picture>
  );
}
