import { z } from "zod";

// Formato de fotos/fotos.json (escrito à mão) e de src/content/fotos.gerado.json (gerado por `pnpm fotos`).

export const LUGARES = [
  "topo",
  "casa",
  "galeria",
  "galeria-completa",
  "agua",
  "mina",
  "natureza",
  "reserva",
] as const;
export type Lugar = (typeof LUGARES)[number];

const textoPorIdioma = z.object({
  pt: z.string().trim().min(1),
  en: z.string().trim().min(1),
  es: z.string().trim().min(1),
});
export type TextoPorIdioma = z.infer<typeof textoPorIdioma>;

/**
 * Ajuste de cor aplicado por `pnpm fotos` (o original não muda).
 * brilho e saturacao: multiplicadores (1 = sem mudança). calor: positivo aquece, negativo arrefece (azul).
 * contraste: multiplicador à volta do cinzento médio. mate: levanta os pretos (0 a 0,3). vinheta: escurece os cantos (0 a 1).
 */
export const ajusteSchema = z
  .object({
    brilho: z.number().min(0.1).max(2).optional(),
    saturacao: z.number().min(0).max(2).optional(),
    calor: z.number().min(-2).max(2).optional(),
    contraste: z.number().min(0.5).max(2).optional(),
    mate: z.number().min(0).max(0.3).optional(),
    vinheta: z.number().min(0).max(1).optional(),
  })
  .strict();
export type Ajuste = z.infer<typeof ajusteSchema>;

const base = {
  id: z.string().regex(/^[a-z0-9-]+$/, "id só com minúsculas, algarismos e hífens"),
  lugares: z.array(z.enum(LUGARES)).min(1),
};

const comFicheiro = z.object({
  ...base,
  // HEIC (iPhone) não é suportado: exportar em JPEG antes.
  ficheiro: z.string().regex(/\.(jpe?g|png|webp|avif)$/i, "ficheiro JPEG, PNG, WebP ou AVIF"),
  foco: z.string().default("50% 50%"),
  alt: textoPorIdioma,
  /** Ajuste só desta fotografia, gravado no ficheiro. O tom comum a todas é aplicado no site (painel, Definições). */
  ajuste: ajusteSchema.optional(),
});

const semFicheiro = z.object({
  ...base,
  ficheiro: z.null(),
  marcador: z.string().trim().min(1),
});

export const manifestoSchema = z
  .object({
    fotos: z.array(z.union([comFicheiro, semFicheiro])),
  })
  .superRefine((m, ctx) => {
    const vistos = new Set<string>();
    for (const f of m.fotos) {
      if (vistos.has(f.id)) ctx.addIssue({ code: "custom", message: `id repetido: ${f.id}` });
      vistos.add(f.id);
    }
  });
export type Manifesto = z.infer<typeof manifestoSchema>;

export type Imagem = {
  largura: number;
  altura: number;
  /** Larguras geradas, por ordem crescente. Ficheiros: /fotos/{base}-{largura}.{avif,webp} */
  larguras: number[];
  base: string;
  /** Miniatura desfocada (data URL) mostrada enquanto a imagem carrega. */
  desfocada: string;
};

export type Foto =
  | { id: string; lugares: Lugar[]; foco: string; alt: TextoPorIdioma; imagem: Imagem; marcador?: undefined }
  | { id: string; lugares: Lugar[]; marcador: string; imagem: null; foco?: undefined; alt?: undefined };

export type FotoComImagem = Extract<Foto, { imagem: Imagem }>;

export type FotosGeradas = {
  /** Impressão digital de fotos/fotos.json: um teste confirma que `pnpm fotos` foi corrido depois da última alteração. */
  manifesto: string;
  /** Imagem para partilha (Open Graph), 1200 × 630. */
  partilha: string | null;
  fotos: Foto[];
};
