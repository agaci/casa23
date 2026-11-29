"use client";

import { useRouter } from "next/navigation";
import { useActionState, useEffect, useRef, useState, useTransition } from "react";
import { BOTAO_PRINCIPAL, CAMPO, CARTAO, euros, eurosCampo } from "@/components/painel/formato";
import { listaPaises } from "@/components/reserva/paises";
import { criarReservaManual, simularPreco, type Resultado } from "../../accoes";

/** Reserva manual: confirmada logo; única via para 5 ou 6 pessoas (sofá-cama, nunca publicado). */
export function FormularioNovaReserva({ entrada: e0, saida: s0 }: { entrada: string; saida: string }) {
  const router = useRouter();
  const [entrada, setEntrada] = useState(e0);
  const [saida, setSaida] = useState(s0);
  const [hospedes, setHospedes] = useState(2);
  const [email, setEmail] = useState("");
  const [total, setTotal] = useState("");
  const [calculado, setCalculado] = useState<string | null>(null);
  const [aCalcular, iniciar] = useTransition();
  const [chave] = useState(() => crypto.randomUUID());
  const [paises] = useState(() => listaPaises("pt"));

  const calcular = (e: string, s: string) => {
    if (!e || !s || s <= e) return;
    iniciar(async () => {
      const r = await simularPreco(e, s);
      if (r.ok) {
        setTotal(eurosCampo(r.totalCent));
        setCalculado(euros(r.totalCent));
      } else setCalculado(null);
    });
  };

  // Datas vindas do calendário: calcular o total ao abrir.
  const calculou = useRef(false);
  useEffect(() => {
    if (calculou.current || !e0 || !s0 || s0 <= e0) return;
    calculou.current = true;
    iniciar(async () => {
      const r = await simularPreco(e0, s0);
      if (r.ok) {
        setTotal(eurosCampo(r.totalCent));
        setCalculado(euros(r.totalCent));
      }
    });
  }, [e0, s0]);

  const [estado, accao, aEnviar] = useActionState(async (anterior: Resultado, form: FormData) => {
    const r = await criarReservaManual(anterior, form);
    if (r.ok && r.reservaId) router.push(`/admin/reservas/${r.reservaId}`);
    return r;
  }, { ok: true });

  return (
    <form action={accao} className="flex max-w-[640px] flex-col gap-4">
      <input type="hidden" name="chave" value={chave} />
      <div className={`${CARTAO} grid gap-3 sm:grid-cols-2`}>
        <label className="flex flex-col gap-1.5 font-semibold">
          Entrada
          <input name="entrada" type="date" required value={entrada} onChange={(ev) => { setEntrada(ev.target.value); calcular(ev.target.value, saida); }} className={CAMPO} />
        </label>
        <label className="flex flex-col gap-1.5 font-semibold">
          Saída
          <input name="saida" type="date" required value={saida} min={entrada || undefined} onChange={(ev) => { setSaida(ev.target.value); calcular(entrada, ev.target.value); }} className={CAMPO} />
        </label>
        <label className="flex flex-col gap-1.5 font-semibold sm:col-span-2">
          Hóspedes
          <select name="hospedes" value={hospedes} onChange={(ev) => setHospedes(Number(ev.target.value))} className={CAMPO}>
            {[1, 2, 3, 4, 5, 6].map((n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </select>
        </label>
        {hospedes > 4 && (
          <p role="alert" className="rounded-md border border-poente-escuro bg-areia-clara px-3 py-2 font-semibold sm:col-span-2" data-aviso-excepcao>
            Excepção: mais de 4 pessoas usa o sofá-cama. Confirme que o registo e o seguro o cobrem.
          </p>
        )}
      </div>

      <div className={`${CARTAO} grid gap-3 sm:grid-cols-2`}>
        <label className="flex flex-col gap-1.5 font-semibold sm:col-span-2">
          Nome
          <input name="nome" required className={CAMPO} />
        </label>
        <label className="flex flex-col gap-1.5 font-semibold">
          Email (opcional)
          <input name="email" type="email" value={email} onChange={(ev) => setEmail(ev.target.value)} className={CAMPO} />
        </label>
        <label className="flex flex-col gap-1.5 font-semibold">
          Telemóvel (opcional)
          <input name="telemovel" type="tel" className={CAMPO} />
        </label>
        <label className="flex flex-col gap-1.5 font-semibold">
          País
          <select name="pais" defaultValue="PT" className={CAMPO}>
            {paises.map((p) => (
              <option key={p.codigo} value={p.codigo}>
                {p.nome}
              </option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1.5 font-semibold">
          Idioma dos emails
          <select name="idioma" defaultValue="pt" className={CAMPO}>
            <option value="pt">Português</option>
            <option value="en">English</option>
            <option value="es">Español</option>
          </select>
        </label>
      </div>

      <div className={`${CARTAO} grid gap-3 sm:grid-cols-2`}>
        <label className="flex flex-col gap-1.5 font-semibold">
          Total (€)
          <input name="total" inputMode="decimal" value={total} onChange={(ev) => setTotal(ev.target.value)} className={CAMPO} />
          <span className="text-sm font-normal text-texto-secundario">
            {aCalcular ? "A calcular…" : calculado ? `Calculado pelos preços: ${calculado} (pode ajustar)` : "Escolha as datas para calcular."}
          </span>
        </label>
        <label className="flex flex-col gap-1.5 font-semibold">
          Pagamento
          <select name="pagamento" defaultValue="por_pagar" className={CAMPO}>
            <option value="por_pagar">Por pagar</option>
            <option value="transferencia">Pago por transferência</option>
            <option value="mbway">Pago por MB WAY</option>
            <option value="numerario">Pago em numerário</option>
            <option value="outro">Pago (outro meio)</option>
          </select>
        </label>
        <label className="flex min-h-toque items-center gap-3 sm:col-span-2">
          <input type="checkbox" name="notificar" disabled={!email} className="size-5 accent-eucalipto" />
          Enviar confirmação ao hóspede por email
        </label>
      </div>

      {estado.mensagem && (
        <p role="status" className={estado.ok ? "text-texto-secundario" : "font-semibold text-poente-escuro"}>
          {estado.mensagem}
        </p>
      )}
      <button type="submit" disabled={aEnviar} className={`${BOTAO_PRINCIPAL} self-start`}>
        {aEnviar ? "…" : "Criar reserva"}
      </button>
    </form>
  );
}
