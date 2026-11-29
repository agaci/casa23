import { cn } from "cn";

/**
 * Dado em falta. Aparece entre parênteses rectos para ser visto em revisão;
 * `pnpm marcadores` lista-os e a publicação fica bloqueada enquanto existirem.
 */
export function Marcador({ children, className }: { children: string; className?: string }) {
  return (
    <span data-marcador className={cn("font-semibold whitespace-nowrap", className)}>
      [{children}]
    </span>
  );
}
