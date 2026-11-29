import Link from "next/link";
import { Copiar } from "@/components/painel/copiar";
import { BOTAO_SECUNDARIO, diaCurto, instante } from "@/components/painel/formato";
import { db } from "@/db";
import { caminhoReserva } from "@/i18n/caminhos";
import type { Dia } from "@/lib/datas";
import { somarDiasUteis } from "@/lib/feriados";
import { lerDefinicoes } from "@/motor/bd";
import { tokenDaReserva } from "@/motor/token";

type EstadoCheckin = {
  estrangeiros: number;
  portugueses: number;
  preenchidoEm: Date;
  entradaComunicadaEm: Date | null;
  saidaComunicadaEm: Date | null;
  apagadoEm: Date | null;
} | null;

/** Secção "Check-in online e SIBA" da ficha: estado, prazos e ligação para o hóspede (sem os dados). */
export async function Checkin({
  reservaId,
  estado,
  pago,
  entrada,
  saida,
  checkin: c,
  idioma = "pt",
}: {
  reservaId: string;
  estado: string;
  pago: boolean;
  entrada: Dia;
  saida: Dia;
  checkin: EstadoCheckin;
  idioma?: "pt" | "en" | "es";
}) {
  const disponivel = (estado === "confirmada" || estado === "concluida") && pago;
  if (!disponivel) return <p className="text-texto-secundario">Disponível com a reserva confirmada e paga.</p>;

  const defs = await lerDefinicoes(db());
  const prazo = (d: Dia) => diaCurto(somarDiasUteis(d, 3, defs.feriadoMunicipal));
  const ligacao = `${process.env.SITE_URL ?? ""}${caminhoReserva(idioma, tokenDaReserva(reservaId))}`;

  if (!c) {
    return (
      <div className="flex flex-col gap-2" data-checkin-painel="por_fazer">
        <p>
          <strong>Por preencher.</strong> O hóspede recebeu o convite no email de pagamento. Também pode enviar-lhe a ligação (ou
          preencher com ele à chegada):
        </p>
        <Copiar rotulo="Ligação da página do hóspede" valor={ligacao} />
        <p className="text-sm text-texto-secundario">Hóspedes estrangeiros: comunicar a entrada ao SIBA até {prazo(entrada)} (três dias úteis).</p>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-2" data-checkin-painel={c.apagadoEm ? "apagado" : "feito"}>
      <p>
        Preenchido {instante(c.preenchidoEm)}: {c.estrangeiros} estrangeiro(s), {c.portugueses} português(es).
      </p>
      {c.estrangeiros === 0 ? (
        <p className="text-texto-secundario">Só hóspedes portugueses: não há boletins a comunicar.</p>
      ) : c.apagadoEm ? (
        <p className="text-texto-secundario">Dados apagados {instante(c.apagadoEm)} (já não são precisos).</p>
      ) : (
        <>
          <ul className="flex flex-col gap-1">
            <li>
              Entrada no SIBA:{" "}
              {c.entradaComunicadaEm ? `comunicada ${instante(c.entradaComunicadaEm)}` : <strong>por comunicar (prazo {prazo(entrada)})</strong>}
            </li>
            <li>
              Saída no SIBA:{" "}
              {c.saidaComunicadaEm ? `comunicada ${instante(c.saidaComunicadaEm)}` : `por comunicar (no dia ${diaCurto(saida)}; prazo ${prazo(saida)})`}
            </li>
          </ul>
          <Link href={`/admin/reservas/${reservaId}/siba`} className={`${BOTAO_SECUNDARIO} self-start`}>
            Ver dados para o SIBA
          </Link>
        </>
      )}
    </div>
  );
}
