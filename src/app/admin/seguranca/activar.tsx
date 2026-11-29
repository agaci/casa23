"use client";

import { useRouter } from "next/navigation";
import QRCode from "qrcode";
import { useState } from "react";
import { authCliente } from "@/auth/cliente";
import { BOTAO_PRINCIPAL, BOTAO_SECUNDARIO, CAMPO } from "@/components/painel/formato";

/**
 * Activação obrigatória do segundo factor (TOTP):
 * 1) confirmar a palavra-passe; 2) ler o código QR (ou tocar na ligação, no telemóvel) e guardar os
 * códigos de recuperação; 3) escrever o primeiro código da aplicação.
 */
export function ActivarDoisFactores() {
  const router = useRouter();
  const [dados, setDados] = useState<{ uri: string; segredo: string; qr: string; codigos: string[] } | null>(null);
  const [erro, setErro] = useState<string | null>(null);
  const [aEnviar, setAEnviar] = useState(false);

  async function comecar(form: FormData) {
    setErro(null);
    setAEnviar(true);
    const { data, error } = await authCliente.twoFactor.enable({ password: String(form.get("palavraPasse")), method: "totp" });
    setAEnviar(false);
    if (error || !data || data.method !== "totp") return setErro("Palavra-passe errada.");
    const segredo = new URL(data.totpURI).searchParams.get("secret") ?? "";
    // Código QR desenhado aqui mesmo (sem serviços externos).
    const qr = await QRCode.toString(data.totpURI, { type: "svg", margin: 1, color: { dark: "#1d1f1c", light: "#ffffff" } });
    setDados({ uri: data.totpURI, segredo, qr, codigos: data.backupCodes });
  }

  async function confirmar(form: FormData) {
    setErro(null);
    setAEnviar(true);
    const { error } = await authCliente.twoFactor.verifyTotp({ code: String(form.get("codigo")).replace(/\s/g, "") });
    setAEnviar(false);
    if (error) return setErro(error.status === 429 ? "Demasiadas tentativas. Espere um minuto." : "Código errado. Use o código que aparece agora na aplicação.");
    router.replace("/admin");
    router.refresh();
  }

  if (!dados) {
    return (
      <form action={comecar} className="flex flex-col gap-4">
        <p className="text-texto-secundario">
          O painel exige um segundo factor: um código de 6 algarismos de uma aplicação de autenticação no telemóvel
          (por exemplo, a do seu gestor de palavras-passe). Confirme a palavra-passe para começar.
        </p>
        {erro && <p role="alert" className="font-semibold text-poente-escuro">{erro}</p>}
        <label className="flex flex-col gap-1.5 font-semibold">
          Palavra-passe
          <input name="palavraPasse" type="password" autoComplete="current-password" required className={CAMPO} />
        </label>
        <button type="submit" disabled={aEnviar} className={BOTAO_PRINCIPAL}>
          Continuar
        </button>
      </form>
    );
  }

  return (
    <div className="flex flex-col gap-5">
      <section className="flex flex-col gap-3 rounded-lg bg-white p-4">
        <h2 className="font-heading text-xl">1. Ligar a aplicação</h2>
        <p>Leia este código com a aplicação de autenticação. No telemóvel, pode tocar no botão.</p>
        <div className="mx-auto w-[220px]" aria-hidden="true" dangerouslySetInnerHTML={{ __html: dados.qr }} />
        <a href={dados.uri} className={BOTAO_SECUNDARIO}>
          Abrir na aplicação de autenticação
        </a>
        <p className="text-sm text-texto-secundario">
          Ou escreva a chave à mão: <code data-segredo className="break-all font-semibold text-carvao">{dados.segredo}</code>
        </p>
      </section>
      <section className="flex flex-col gap-3 rounded-lg bg-white p-4">
        <h2 className="font-heading text-xl">2. Guardar os códigos de recuperação</h2>
        <p>Servem para entrar se perder o telemóvel. Cada código só serve uma vez. Guarde-os num lugar seguro.</p>
        <ul className="grid grid-cols-2 gap-1 font-mono text-[15px]" data-codigos-recuperacao>
          {dados.codigos.map((c) => (
            <li key={c}>{c}</li>
          ))}
        </ul>
      </section>
      <form action={confirmar} className="flex flex-col gap-3 rounded-lg bg-white p-4">
        <h2 className="font-heading text-xl">3. Confirmar</h2>
        {erro && <p role="alert" className="font-semibold text-poente-escuro">{erro}</p>}
        <label className="flex flex-col gap-1.5 font-semibold">
          Código que aparece agora na aplicação
          <input name="codigo" inputMode="numeric" autoComplete="one-time-code" required className={CAMPO} />
        </label>
        <button type="submit" disabled={aEnviar} className={BOTAO_PRINCIPAL}>
          Activar e entrar
        </button>
      </form>
    </div>
  );
}
