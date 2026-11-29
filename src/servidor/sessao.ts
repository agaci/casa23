import "server-only";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import { auth } from "@/auth";

export type Sessao = NonNullable<Awaited<ReturnType<ReturnType<typeof auth>["api"]["getSession"]>>>;

/** Sessão do pedido (ou null). Lê cookies: só dentro de <Suspense> ou em acções. */
export async function sessaoActual(): Promise<Sessao | null> {
  await connection();
  return auth().api.getSession({ headers: await headers() });
}

/**
 * Obrigatório em todas as páginas e acções do painel: sessão válida, segundo factor activo
 * e perfil de proprietário. Sem isso, leva ao login (ou à activação do segundo factor).
 */
export async function exigirProprietario(): Promise<Sessao> {
  const s = await sessaoActual();
  if (!s) redirect("/admin/entrar");
  if (!s.user.twoFactorEnabled) redirect("/admin/seguranca");
  if (s.user.perfil !== "proprietario") redirect("/admin/entrar?sem-acesso=1");
  return s;
}

/** Só para a activação do segundo factor: sessão válida, ainda sem segundo factor. */
export async function exigirSessao(): Promise<Sessao> {
  const s = await sessaoActual();
  if (!s) redirect("/admin/entrar");
  return s;
}
