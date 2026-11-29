"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { authCliente } from "@/auth/cliente";
import { problemaPalavraPasse } from "@/auth/palavra-passe";
import { BOTAO_PRINCIPAL, BOTAO_SECUNDARIO, CAMPO, CARTAO } from "@/components/painel/formato";

type SessaoLista = { id: string; token: string; userAgent?: string | null; ipAddress?: string | null; updatedAt: Date | string };

/** A conta do proprietário: palavra-passe, códigos de recuperação, sessões abertas, sair. */
export function Conta({ email }: { email: string }) {
  const router = useRouter();
  const [mensagem, setMensagem] = useState<string | null>(null);
  const [codigos, setCodigos] = useState<string[] | null>(null);
  const [sessoes, setSessoes] = useState<SessaoLista[] | null>(null);

  async function mudarPalavraPasse(form: FormData) {
    const nova = String(form.get("nova"));
    const problema = problemaPalavraPasse(nova);
    if (problema) return setMensagem(problema);
    const { error } = await authCliente.changePassword({
      currentPassword: String(form.get("actual")),
      newPassword: nova,
      revokeOtherSessions: true,
    });
    setMensagem(error ? "Palavra-passe actual errada." : "Palavra-passe mudada. As outras sessões foram terminadas.");
  }

  async function novosCodigos(form: FormData) {
    const { data, error } = await authCliente.twoFactor.generateBackupCodes({ password: String(form.get("palavraPasse")) });
    if (error || !data) return setMensagem("Palavra-passe errada.");
    setCodigos(data.backupCodes);
    setMensagem("Códigos novos. Os anteriores deixaram de servir.");
  }

  async function verSessoes() {
    const { data } = await authCliente.listSessions();
    setSessoes((data as SessaoLista[] | null) ?? []);
  }

  async function terminarOutras() {
    await authCliente.revokeOtherSessions();
    setMensagem("As outras sessões foram terminadas.");
    await verSessoes();
  }

  async function sair() {
    await authCliente.signOut();
    router.replace("/admin/entrar");
  }

  return (
    <section className={`${CARTAO} flex flex-col gap-4`} aria-labelledby="titulo-conta">
      <h2 id="titulo-conta" className="font-heading text-xl">
        A sua conta
      </h2>
      <p className="text-texto-secundario">{email}</p>
      <p aria-live="polite" className="font-semibold">
        {mensagem}
      </p>

      <details>
        <summary className="flex min-h-toque cursor-pointer items-center font-bold">Mudar a palavra-passe</summary>
        <form action={mudarPalavraPasse} className="flex flex-col gap-3 pt-2">
          <label className="flex flex-col gap-1.5 font-semibold">
            Palavra-passe actual
            <input name="actual" type="password" autoComplete="current-password" required className={CAMPO} />
          </label>
          <label className="flex flex-col gap-1.5 font-semibold">
            Nova palavra-passe (mínimo 12 caracteres)
            <input name="nova" type="password" autoComplete="new-password" required minLength={12} className={CAMPO} />
          </label>
          <button type="submit" className={`${BOTAO_PRINCIPAL} self-start`}>
            Mudar
          </button>
        </form>
      </details>

      <details>
        <summary className="flex min-h-toque cursor-pointer items-center font-bold">Novos códigos de recuperação</summary>
        <form action={novosCodigos} className="flex flex-col gap-3 pt-2">
          <label className="flex flex-col gap-1.5 font-semibold">
            Palavra-passe
            <input name="palavraPasse" type="password" autoComplete="current-password" required className={CAMPO} />
          </label>
          <button type="submit" className={`${BOTAO_SECUNDARIO} self-start`}>
            Gerar códigos novos
          </button>
        </form>
        {codigos && (
          <ul className="mt-3 grid grid-cols-2 gap-1 font-mono">
            {codigos.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
        )}
      </details>

      <details onToggle={(e) => (e.currentTarget.open && !sessoes ? verSessoes() : undefined)}>
        <summary className="flex min-h-toque cursor-pointer items-center font-bold">Sessões abertas</summary>
        <ul className="flex flex-col gap-1 pt-2 text-sm">
          {(sessoes ?? []).map((s) => (
            <li key={s.id}>
              {s.userAgent?.slice(0, 80) ?? "Navegador desconhecido"} · {new Date(s.updatedAt).toLocaleString("pt-PT", { timeZone: "Europe/Lisbon" })}
            </li>
          ))}
        </ul>
        <button type="button" onClick={terminarOutras} className={`${BOTAO_SECUNDARIO} mt-2`}>
          Terminar as outras sessões
        </button>
      </details>

      <button type="button" onClick={sair} className={`${BOTAO_SECUNDARIO} self-start`}>
        Sair
      </button>
    </section>
  );
}
