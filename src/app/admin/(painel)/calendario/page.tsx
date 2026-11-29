import { and, gte, lt } from "drizzle-orm";
import { Suspense } from "react";
import { db } from "@/db";
import { precosDia } from "@/db/schema";
import { diaEmLisboa, mesDe, mesSeguinte } from "@/lib/datas";
import { calendarioMes, inicioDoMes } from "@/painel/dados";
import { exigirProprietario } from "@/servidor/sessao";
import { CalendarioPainel } from "./calendario";

export const metadata = { title: "Calendário · Casa 23" };

export default function Calendario({ searchParams }: PageProps<"/admin/calendario">) {
  return (
    <Suspense fallback={<p aria-busy="true">…</p>}>
      <Conteudo searchParams={searchParams} />
    </Suspense>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/admin/calendario">["searchParams"] }) {
  await exigirProprietario();
  const hoje = diaEmLisboa();
  const pedido = (await searchParams).mes;
  const m = typeof pedido === "string" && /^\d{4}-(0[1-9]|1[0-2])$/.test(pedido) ? { ano: Number(pedido.slice(0, 4)), mes: Number(pedido.slice(5)) } : mesDe(hoje);
  const bd = db();
  const [cal, especiais] = await Promise.all([
    calendarioMes(bd, m),
    bd
      .select()
      .from(precosDia)
      .where(and(gte(precosDia.dia, inicioDoMes(m)), lt(precosDia.dia, inicioDoMes(mesSeguinte(m))))),
  ]);
  return (
    <CalendarioPainel
      key={`${m.ano}-${m.mes}`}
      mes={m}
      hoje={hoje}
      dias={cal.dias}
      limpezas={cal.limpezas}
      especiais={Object.fromEntries(especiais.map((p) => [p.dia, p.precoCent]))}
    />
  );
}
