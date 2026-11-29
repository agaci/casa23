import Link from "next/link";
import { Suspense } from "react";
import { cn } from "cn";
import { CARTAO } from "@/components/painel/formato";
import { EMAILS_HOSPEDE, EMAILS_PROPRIETARIO, type TipoEmail } from "@/emails/fila";
import { montarEmail } from "@/emails/modelos";
import { diaEmLisboa, somarDias } from "@/lib/datas";
import { reembolsoTotalAte } from "@/motor/prazos";
import { exigirProprietario } from "@/servidor/sessao";

export const metadata = { title: "Emails · Casa 23" };

const NOMES: Record<TipoEmail, string> = {
  pedido_recebido: "Pedido recebido",
  pedido_aceite: "Pedido aceite",
  pedido_recusado: "Pedido recusado",
  pedido_expirado: "Pedido expirado",
  reserva_confirmada: "Reserva confirmada (C)",
  pagamento_recebido: "Pagamento recebido",
  prop_novo_pedido: "Aviso: novo pedido",
  prop_nova_reserva: "Aviso: nova reserva",
  prop_actualizar_airbnb: "Aviso: actualizar o Airbnb",
  chegada: "Chegada (com morada)",
  agradecimento: "Agradecimento",
  prop_conflito: "Aviso: conflito com o Airbnb",
  prop_prazo_pedido: "Aviso: prazo de resposta",
  prop_prazo_pagamento: "Aviso: prazo de pagamento",
  prop_siba: "Aviso: boletins do SIBA",
};

/** Pré-visualização dos emails com dados de EXEMPLO (os textos mudam-se nos ficheiros messages/*.json). */
export default function Emails({ searchParams }: PageProps<"/admin/definicoes/emails">) {
  return (
    <div className="flex flex-col gap-4">
      <Link href="/admin/definicoes" className="inline-flex min-h-toque items-center self-start font-semibold">
        ← Definições
      </Link>
      <h1 className="text-[30px] leading-tight md:text-[38px]">Emails</h1>
      <Suspense fallback={<p aria-busy="true">…</p>}>
        <Conteudo searchParams={searchParams} />
      </Suspense>
    </div>
  );
}

async function Conteudo({ searchParams }: { searchParams: PageProps<"/admin/definicoes/emails">["searchParams"] }) {
  await exigirProprietario();
  const q = await searchParams;
  const tipos = [...EMAILS_HOSPEDE, ...EMAILS_PROPRIETARIO] as TipoEmail[];
  const tipo: TipoEmail = tipos.includes(q.tipo as TipoEmail) ? (q.tipo as TipoEmail) : "pedido_recebido";
  const idioma = (["pt", "en", "es"] as const).find((l) => l === q.idioma) ?? "pt";
  const entrada = somarDias(diaEmLisboa(), 14);
  const email = montarEmail(tipo, {
    codigo: "C23-0000",
    entrada,
    saida: somarDias(entrada, 2),
    hospedes: 2,
    totalCent: 22500,
    prazo: reembolsoTotalAte(somarDias(entrada, -13), 0),
    checkinFeito: false,
    idioma,
    condicoes: { horaEntrada: "16:00", horaSaida: "11:00", reembolsoTotalDias: 7, reembolsoTotalAte: reembolsoTotalAte(entrada, 7).toISOString() },
    linhasPreco: null,
    hospede: { nome: "Hóspede de exemplo", email: "hospede@example.com", telemovel: "+351 900 000 000", pais: "PT" },
    mensagem: "Mensagem de exemplo.",
    pagamento: { iban: "[IBAN]", mbway: "[MB WAY]" },
    chegada: { morada: "[MORADA]", indicacoes: "[INDICAÇÕES DE CHEGADA]", mapaUrl: "https://exemplo/mapa" },
    ligacao: "https://exemplo/reserva/…",
  });
  const separador = (activo: boolean) =>
    cn("inline-flex min-h-toque items-center rounded-full px-3.5 font-bold whitespace-nowrap no-underline", activo ? "bg-eucalipto text-white hover:text-white" : "bg-white text-carvao hover:bg-areia-clara hover:text-carvao");

  return (
    <div className="flex flex-col gap-3">
      <nav aria-label="Idioma" className="flex gap-2">
        {(["pt", "en", "es"] as const).map((l) => (
          <Link key={l} href={`/admin/definicoes/emails?tipo=${tipo}&idioma=${l}`} aria-current={l === idioma ? "page" : undefined} className={separador(l === idioma)}>
            {l.toUpperCase()}
          </Link>
        ))}
      </nav>
      <nav aria-label="Email" className="-mx-4 overflow-x-auto px-4">
        <ul className="flex gap-2">
          {tipos.map((t) => (
            <li key={t}>
              <Link href={`/admin/definicoes/emails?tipo=${t}&idioma=${idioma}`} aria-current={t === tipo ? "page" : undefined} className={separador(t === tipo)}>
                {NOMES[t]}
              </Link>
            </li>
          ))}
        </ul>
      </nav>
      <p className={CARTAO}>
        <strong>Assunto:</strong> {email.assunto}
      </p>
      <iframe title={email.assunto} srcDoc={email.html} sandbox="" className="h-[640px] w-full rounded-lg border border-areia bg-white" />
    </div>
  );
}
