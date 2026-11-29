"use client";

import { useRouter, useSearchParams } from "next/navigation";
import { useState } from "react";
import { authCliente } from "@/auth/cliente";
import { BOTAO_PRINCIPAL, CAMPO } from "@/components/painel/formato";

/** Login em dois passos: email e palavra-passe; depois o código da aplicação (ou um código de recuperação). */
export function FormularioEntrar() {
  const router = useRouter();
  const semAcesso = useSearchParams().get("sem-acesso");
  const [passo, setPasso] = useState<"credenciais" | "codigo">("credenciais");
  const [recuperacao, setRecuperacao] = useState(false);
  const [erro, setErro] = useState<string | null>(semAcesso ? "Esta conta não tem acesso ao painel." : null);
  const [aEnviar, setAEnviar] = useState(false);

  const mensagemErro = (status?: number) =>
    status === 429
      ? "Demasiadas tentativas. Espere um minuto e tente de novo."
      : status === 403
        ? "Este endereço não pode entrar no painel. Abra o painel pelo endereço do site."
        : null;

  async function entrar(form: FormData) {
    setErro(null);
    setAEnviar(true);
    const { data, error } = await authCliente.signIn.email({
      email: String(form.get("email")),
      password: String(form.get("palavraPasse")),
    });
    setAEnviar(false);
    if (error) return setErro(mensagemErro(error.status) ?? "Email ou palavra-passe errados.");
    if (data && "twoFactorRedirect" in data && data.twoFactorRedirect) return setPasso("codigo");
    // Ainda sem segundo factor: tem de o activar antes de usar o painel.
    router.replace("/admin/seguranca");
  }

  async function verificar(form: FormData) {
    setErro(null);
    setAEnviar(true);
    const code = String(form.get("codigo")).replace(/\s/g, "");
    const { error } = recuperacao
      ? await authCliente.twoFactor.verifyBackupCode({ code })
      : await authCliente.twoFactor.verifyTotp({ code, trustDevice: false });
    setAEnviar(false);
    if (error) return setErro(mensagemErro(error.status) ?? "Código errado ou expirado.");
    router.replace("/admin");
    router.refresh();
  }

  return (
    <>
      {erro && (
        <p role="alert" className="rounded-md border border-poente-escuro bg-areia-clara px-4 py-3 font-semibold">
          {erro}
        </p>
      )}
      {passo === "credenciais" ? (
        <form action={entrar} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 font-semibold">
            Email
            <input name="email" type="email" autoComplete="username" required className={CAMPO} />
          </label>
          <label className="flex flex-col gap-1.5 font-semibold">
            Palavra-passe
            <input name="palavraPasse" type="password" autoComplete="current-password" required className={CAMPO} />
          </label>
          <button type="submit" disabled={aEnviar} className={BOTAO_PRINCIPAL}>
            {aEnviar ? "A entrar…" : "Entrar"}
          </button>
        </form>
      ) : (
        <form action={verificar} className="flex flex-col gap-4">
          <label className="flex flex-col gap-1.5 font-semibold">
            {recuperacao ? "Código de recuperação" : "Código da aplicação de autenticação"}
            <input
              name="codigo"
              inputMode={recuperacao ? "text" : "numeric"}
              autoComplete="one-time-code"
              required
              autoFocus
              className={CAMPO}
            />
          </label>
          <button type="submit" disabled={aEnviar} className={BOTAO_PRINCIPAL}>
            {aEnviar ? "A verificar…" : "Confirmar"}
          </button>
          <button type="button" onClick={() => setRecuperacao(!recuperacao)} className="min-h-toque font-semibold text-eucalipto underline">
            {recuperacao ? "Usar o código da aplicação" : "Não tenho o telemóvel: usar um código de recuperação"}
          </button>
        </form>
      )}
    </>
  );
}
