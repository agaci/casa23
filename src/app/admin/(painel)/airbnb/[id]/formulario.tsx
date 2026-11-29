"use client";

import { useRouter } from "next/navigation";
import { useActionState } from "react";
import { BOTAO_PRINCIPAL, CAMPO } from "@/components/painel/formato";
import { Campo } from "@/components/painel/formulario-accao";
import { completarAirbnb, type Resultado } from "../../accoes";

/** Dados que o iCal do Airbnb não traz: nome, hóspedes e valor (o resto é opcional). */
export function FormularioCompletar({ eventoId }: { eventoId: number }) {
  const router = useRouter();
  const [estado, accao, aEnviar] = useActionState(async (anterior: Resultado, form: FormData) => {
    const r = await completarAirbnb(anterior, form);
    if (r.ok && r.reservaId) router.push(`/admin/reservas/${r.reservaId}`);
    return r;
  }, { ok: true });

  return (
    <form action={accao} className="flex flex-col gap-3">
      <input type="hidden" name="eventoId" value={eventoId} />
      <Campo rotulo="Nome do hóspede">
        <input name="nome" required minLength={2} maxLength={120} autoComplete="off" className={CAMPO} />
      </Campo>
      <div className="grid grid-cols-2 gap-3">
        <Campo rotulo="Hóspedes">
          <input name="hospedes" type="number" required min={1} max={6} defaultValue={2} className={CAMPO} />
        </Campo>
        <Campo rotulo="Valor recebido (€)" ajuda="O que o Airbnb paga (sem a comissão).">
          <input name="total" inputMode="decimal" className={CAMPO} />
        </Campo>
      </div>
      <details className="rounded-md border border-dashed border-contorno p-3">
        <summary className="flex min-h-toque cursor-pointer items-center font-bold">Mais dados (opcional)</summary>
        <div className="flex flex-col gap-3 pt-3">
          <Campo rotulo="Email">
            <input name="email" type="email" autoComplete="off" className={CAMPO} />
          </Campo>
          <div className="grid grid-cols-2 gap-3">
            <Campo rotulo="Telemóvel">
              <input name="telemovel" inputMode="tel" autoComplete="off" className={CAMPO} />
            </Campo>
            <Campo rotulo="País (código)" ajuda="PT, ES, FR…">
              <input name="pais" maxLength={2} className={`${CAMPO} uppercase`} />
            </Campo>
          </div>
          <Campo rotulo="Notas">
            <textarea name="notas" rows={3} className={CAMPO} />
          </Campo>
        </div>
      </details>
      <button type="submit" disabled={aEnviar} className={`${BOTAO_PRINCIPAL} self-start`}>
        {aEnviar ? "…" : "Guardar reserva"}
      </button>
      <p role="status" className={estado.ok ? "text-sm text-texto-secundario" : "text-sm font-semibold text-poente-escuro"}>
        {estado.mensagem}
      </p>
    </form>
  );
}
