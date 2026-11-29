import { useLocale, useTranslations } from "next-intl";
import { cn } from "cn";
import { grelhaDoMes, mesDe, mesSeguinte, type Dia, type Mes } from "@/lib/datas";
import { dataPorExtenso, diasDaSemana, nomeDoMes } from "@/lib/formatar";
import type { Locale } from "@/i18n/routing";
import { dadosPublicos } from "@/servidor/publico";

/**
 * Calendário de disponibilidade (página principal): mês actual e seguinte, em Lisboa.
 * Noites ocupadas (reservas, bloqueios, Airbnb) riscadas. O dia de saída de uma estadia aparece livre.
 * Lê a base de dados em cada pedido: tem de ficar dentro de <Suspense>.
 */
export async function Calendario({ meses = 2, semDados }: { meses?: number; semDados: string }) {
  const dados = await dadosPublicos();
  if (!dados) return <p className="flex-[2_1_520px] text-texto-secundario">{semDados}</p>;
  const primeiro = mesDe(dados.hoje);
  const lista = Array.from({ length: meses }, (_, i) => mesSeguinte(primeiro, i));
  return <Meses meses={lista} hoje={dados.hoje} ocupados={dados.ocupadas} />;
}

function Meses({ meses, hoje, ocupados }: { meses: Mes[]; hoje: Dia; ocupados: ReadonlySet<Dia> }) {
  const locale = useLocale() as Locale;
  const t = useTranslations("Disponibilidade");
  const semana = diasDaSemana(locale);

  return (
    <div className="flex flex-[2_1_520px] flex-wrap gap-6">
      {meses.map((mes) => (
        <table
          key={`${mes.ano}-${mes.mes}`}
          className="flex-[1_1_280px] border-separate border-spacing-1 rounded-xl bg-white p-[18px] text-center"
        >
          <caption className="caption-top pb-2 text-left font-heading text-[22px]">{nomeDoMes(locale, mes)}</caption>
          <thead>
            <tr>
              {semana.map((d) => (
                <th key={d.longo} scope="col" className="text-[13px] font-normal text-texto-secundario">
                  <abbr title={d.longo} className="no-underline">
                    {d.curto}
                  </abbr>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {grelhaDoMes(mes).map((semanaDias, i) => (
              <tr key={i}>
                {semanaDias.map((dia, j) => {
                  if (!dia) return <td key={j} />;
                  const passado = dia < hoje;
                  const ocupado = ocupados.has(dia);
                  return (
                    <td
                      key={dia}
                      data-dia={dia}
                      data-estado={passado ? "passado" : ocupado ? "ocupado" : "livre"}
                      className={cn(
                        "h-9 rounded-sm tabular-nums",
                        passado && "text-ocupado-texto",
                        !passado && ocupado && "bg-ocupado text-ocupado-texto line-through",
                        !passado && !ocupado && "bg-cal text-carvao",
                        dia === hoje && "font-bold",
                      )}
                    >
                      <span aria-hidden="true">{Number(dia.slice(8))}</span>
                      <span className="sr-only">
                        {dataPorExtenso(locale, dia)}
                        {!passado && ocupado && `, ${t("diaOcupado")}`}
                      </span>
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      ))}
    </div>
  );
}

/** Mostrado enquanto o calendário carrega: mesma forma, sem conteúdo. */
export function CalendarioEsqueleto({ rotulo }: { rotulo: string }) {
  return (
    <div className="flex flex-[2_1_520px] flex-wrap gap-6" aria-busy="true" aria-label={rotulo}>
      {[0, 1].map((i) => (
        <div key={i} className="h-[330px] flex-[1_1_280px] animate-pulse rounded-xl bg-white" />
      ))}
    </div>
  );
}
