import type { ComponentProps } from "react";
import type { Link } from "@/i18n/navigation";

export type Destino = ComponentProps<typeof Link>["href"];

/** Menu principal: páginas próprias para A Casa e Experiência, secções da página principal para o resto. */
export const MENU = [
  { chave: "aCasa", href: "/a-casa" },
  { chave: "experiencia", href: "/experiencia" },
  { chave: "disponibilidade", href: { pathname: "/", hash: "disponibilidade" } },
  { chave: "contactos", href: { pathname: "/", hash: "contactos" } },
] as const satisfies readonly { chave: string; href: Destino }[];

export const RESERVAR: Destino = "/reservar";

/** Formulário de datas do topo da página principal (âncora e referência da barra Reservar). */
export const ID_PESQUISA_TOPO = "pesquisa-topo";
