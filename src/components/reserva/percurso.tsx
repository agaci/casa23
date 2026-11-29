"use client";

import { MinusIcon, PlusIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import { useRouter, useSearchParams } from "next/navigation";
import {
  useActionState,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  useTransition,
  type ReactNode,
} from "react";
import { cn } from "cn";
import { enviarReserva, simularEstadia, type EstadoEnvio, type Simulacao } from "@/app/[locale]/reservar/accoes";
import { Link } from "@/i18n/navigation";
import { LINGUA, type Locale } from "@/i18n/routing";
import { dataValida } from "@/motor/regras";
import { partes, somarDias, type Dia } from "@/lib/datas";
import { formatarEuros } from "@/lib/formatar";
import { CalendarioEscolha, entradaPossivel, saidaPossivel, type RegrasCalendario } from "./calendario-escolha";
import { Campo } from "./campo";
import { listaPaises } from "./paises";

export type DadosPercurso = {
  locale: Locale;
  primeiraEntrada: Dia;
  ultimaEntrada: Dia;
  ocupadas: Dia[];
  estadiaMinima: number;
  minimosEpocas: { inicio: Dia; fim: Dia; minimo: number }[];
  modalidade: "A" | "B" | "C";
  prazoRespostaHoras: number;
  prazoPagamentoHoras: number;
  reembolsoTotalDias: number;
  lotacao: number;
};

const dataCurta = (locale: Locale, dia: Dia) => {
  const [a, m, d] = partes(dia);
  return new Intl.DateTimeFormat(LINGUA[locale], { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(
    new Date(Date.UTC(a, m - 1, d)),
  );
};
const dataLonga = (locale: Locale, dia: Dia) => {
  const [a, m, d] = partes(dia);
  return new Intl.DateTimeFormat(LINGUA[locale], { day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(a, m - 1, d)),
  );
};

const semSubscricao = () => () => {};

/**
 * O percurso precisa de JavaScript e mostra datas, nomes de países e identificadores formatados no
 * navegador (Intl, crypto): é desenhado só no cliente, para não haver diferenças entre servidor e navegador.
 */
export function PercursoReserva({ dados }: { dados: DadosPercurso }) {
  const noNavegador = useSyncExternalStore(semSubscricao, () => true, () => false);
  if (!noNavegador) return <div className="min-h-[80svh]" aria-busy="true" />;
  return <Percurso dados={dados} />;
}

function Percurso({ dados }: { dados: DadosPercurso }) {
  const t = useTranslations("Reservar");
  const { locale } = dados;
  const router = useRouter();
  const params = useSearchParams();
  const passo = params.get("passo") === "2" ? 2 : 1;

  const regras: RegrasCalendario = useMemo(() => {
    const ocupadas = new Set(dados.ocupadas);
    return {
      primeiraEntrada: dados.primeiraEntrada,
      ultimaEntrada: dados.ultimaEntrada,
      ocupadas,
      minimoPara: (d: Dia) => dados.minimosEpocas.find((e) => d >= e.inicio && d < e.fim)?.minimo ?? dados.estadiaMinima,
    };
  }, [dados]);

  // Datas e hóspedes vindos do endereço (pesquisa do topo, ou voltar atrás), só se ainda forem válidos.
  const [entrada, setEntrada] = useState<Dia | null>(() => {
    const e = params.get("entrada");
    return e && dataValida(e) && entradaPossivel(e, regras) ? e : null;
  });
  const [saida, setSaida] = useState<Dia | null>(() => {
    const e = params.get("entrada");
    const s = params.get("saida");
    return e && s && dataValida(s) && entradaPossivel(e, regras) && saidaPossivel(e, s, regras) ? s : null;
  });
  const [hospedes, setHospedes] = useState(() => {
    const h = Number(params.get("hospedes"));
    return Number.isInteger(h) && h >= 1 && h <= dados.lotacao ? h : 2;
  });
  const [aviso, setAviso] = useState<string | null>(null);
  const [simulacao, setSimulacao] = useState<Simulacao | null>(null);
  const [aCalcular, iniciarCalculo] = useTransition();

  const actualizarEndereco = (e: Dia | null, s: Dia | null, h: number, novoPasso: 1 | 2, empurrar = false) => {
    const q = new URLSearchParams();
    if (e) q.set("entrada", e);
    if (s) q.set("saida", s);
    q.set("hospedes", String(h));
    if (novoPasso === 2) q.set("passo", "2");
    window.history[empurrar ? "pushState" : "replaceState"](null, "", `?${q}`);
  };

  const simular = (e: Dia | null, s: Dia | null, h: number) => {
    if (!e || !s) {
      setSimulacao(null);
      return;
    }
    iniciarCalculo(async () => setSimulacao(await simularEstadia(e, s, h)));
  };

  // Preço das datas que vieram no endereço (uma vez, ao abrir).
  const simulou = useRef(false);
  useEffect(() => {
    if (simulou.current) return;
    simulou.current = true;
    if (entrada && saida) iniciarCalculo(async () => setSimulacao(await simularEstadia(entrada, saida, hospedes)));
  }, [entrada, saida, hospedes]);

  const escolher = (dia: Dia) => {
    setAviso(null);
    let e = entrada;
    let s = saida;
    if (e && !s && saidaPossivel(e, dia, regras)) s = dia;
    else if (entradaPossivel(dia, regras)) {
      e = dia;
      s = null;
    } else return;
    setEntrada(e);
    setSaida(s);
    actualizarEndereco(e, s, hospedes, 1);
    simular(e, s, hospedes);
  };

  const mudarHospedes = (h: number) => {
    setHospedes(h);
    actualizarEndereco(entrada, saida, h, passo);
    simular(entrada, saida, h);
  };

  const continuar = () => {
    if (!entrada || !saida || !simulacao?.ok) return;
    actualizarEndereco(entrada, saida, hospedes, 2, true);
    window.scrollTo({ top: 0 });
  };

  // Formulário do passo 2: os valores ficam guardados mesmo que se volte ao passo 1.
  const [campos, setCampos] = useState({
    nome: "",
    email: "",
    telemovel: "",
    pais: locale === "pt" ? "PT" : locale === "es" ? "ES" : "",
    mensagem: "",
    aceito: false,
  });
  const [chave] = useState(() => crypto.randomUUID());
  const [estado, accao, aEnviar] = useActionState(async (anterior: EstadoEnvio, form: FormData) => {
    const r = await enviarReserva(anterior, form);
    if (r.erro === "datas_ocupadas") {
      // Alguém reservou entretanto: volta ao calendário (actualizado), sem perder os dados escritos.
      setAviso(t("datasOcupadas"));
      setEntrada(null);
      setSaida(null);
      setSimulacao(null);
      actualizarEndereco(null, null, hospedes, 1);
      router.refresh();
    }
    return r;
  }, {});

  const paises = useMemo(() => listaPaises(locale), [locale]);
  const reembolsoAte = entrada ? dataLonga(locale, somarDias(entrada, -dados.reembolsoTotalDias)) : null;
  const total = simulacao?.ok ? formatarEuros(locale, simulacao.totalCent) : null;
  const linhas = simulacao?.ok ? simulacao.linhas : [];
  const erroSimulacao =
    simulacao && !simulacao.ok ? (simulacao.erro === "datas_ocupadas" ? t("datasOcupadas") : t("erroEstadia")) : null;
  const prontoParaContinuar = !!(entrada && saida && simulacao?.ok && !aCalcular);
  const erroCampo = (c: string) => estado.erro === "campos" && estado.campos?.includes(c as never);

  const cabecalho = (
    <div className="flex items-center justify-between gap-4 border-b border-areia px-5 py-2 md:px-[5%]">
      {passo === 2 ? (
        <button type="button" onClick={() => window.history.back()} className="inline-flex min-h-toque items-center font-semibold text-eucalipto">
          {t("voltar")}
        </button>
      ) : (
        <Link href="/" className="inline-flex min-h-toque items-center font-semibold">
          {t("voltar")}
        </Link>
      )}
      <nav aria-label={t("passos")}>
        <ol className="flex gap-3 text-sm text-texto-secundario">
          {[t("passoDatas"), t("passoDados"), t("passoConfirmacao")].map((nome, i) => (
            <li key={nome} aria-current={i + 1 === passo ? "step" : undefined} className={cn(i + 1 === passo && "font-bold text-carvao")}>
              <span className="md:hidden">{i + 1 === passo ? t("passo", { n: passo }) : null}</span>
              <span className="hidden md:inline">
                {i + 1}. {nome}
              </span>
            </li>
          ))}
        </ol>
      </nav>
    </div>
  );

  const resumoLinhas: ReactNode = (
    <dl className="flex flex-col gap-1.5">
      {linhas.map((l, i) =>
        l.tipo === "noites" ? (
          <div key={i} className="flex justify-between gap-4">
            <dt>{t("linhaNoites", { n: l.noites, preco: formatarEuros(locale, l.precoNoiteCent) })}</dt>
            <dd>{formatarEuros(locale, l.totalCent)}</dd>
          </div>
        ) : (
          <div key={i} className="flex justify-between gap-4">
            <dt>{l.tipo === "limpeza" ? t("limpeza") : l.tipo}</dt>
            <dd>{formatarEuros(locale, l.totalCent)}</dd>
          </div>
        ),
      )}
      {total && (
        <div className="mt-1 flex justify-between gap-4 border-t border-areia pt-2 text-lg font-bold">
          <dt>{t("total")}</dt>
          <dd data-total>{total}</dd>
        </div>
      )}
    </dl>
  );

  return (
    <div>
      {cabecalho}

      {/* Passo 1: datas e hóspedes */}
      <div hidden={passo !== 1} className="px-5 pt-6 pb-36 md:px-[5%] md:pb-20">
        <div className="mx-auto grid max-w-[1180px] gap-8 md:grid-cols-[minmax(0,1fr)_360px] md:items-start">
          <section aria-labelledby="titulo-datas" className="flex flex-col gap-4">
            <h1 id="titulo-datas" className="text-[34px] leading-tight md:text-[44px]">
              {t("quandoVem")}
            </h1>
            {aviso && (
              <p role="alert" className="rounded-md border border-poente-escuro bg-areia-clara px-4 py-3 font-semibold">
                {aviso}
              </p>
            )}
            <div className="rounded-xl bg-white p-4 md:p-5">
              <CalendarioEscolha locale={locale} regras={regras} entrada={entrada} saida={saida} aoEscolher={escolher} />
            </div>
            <p className="text-sm text-texto-secundario">{t("legenda", { n: dados.estadiaMinima })}</p>

            <div className="flex items-center justify-between gap-4 rounded-xl bg-white p-4 md:hidden">
              <div>
                <p className="font-semibold">{t("hospedes")}</p>
                <p className="text-sm text-texto-secundario">{t("maximo", { n: dados.lotacao })}</p>
              </div>
              <Contador valor={hospedes} max={dados.lotacao} aoMudar={mudarHospedes} rotulos={{ menos: t("menos"), mais: t("mais") }} />
            </div>
          </section>

          <aside aria-labelledby="titulo-estadia" className="flex flex-col gap-4 rounded-xl bg-white p-5 md:sticky md:top-6">
            <h2 id="titulo-estadia" className="font-heading text-2xl">
              {t("suaEstadia")}
            </h2>
            <dl className="grid grid-cols-2 gap-3">
              <div className="rounded-md border border-areia px-3 py-2">
                <dt className="text-[13px] text-texto-secundario">{t("entrada")}</dt>
                <dd className="font-semibold">{entrada ? dataCurta(locale, entrada) : t("porEscolher")}</dd>
              </div>
              <div className="rounded-md border border-areia px-3 py-2">
                <dt className="text-[13px] text-texto-secundario">{t("saida")}</dt>
                <dd className="font-semibold">{saida ? dataCurta(locale, saida) : t("porEscolher")}</dd>
              </div>
            </dl>
            <div className="hidden items-center justify-between md:flex">
              <span className="font-semibold">{t("hospedes")}</span>
              <Contador valor={hospedes} max={dados.lotacao} aoMudar={mudarHospedes} rotulos={{ menos: t("menos"), mais: t("mais") }} />
            </div>
            <div aria-live="polite" className="min-h-6">
              {aCalcular ? <p className="text-texto-secundario">{t("aCalcular")}</p> : erroSimulacao ? <p role="alert">{erroSimulacao}</p> : resumoLinhas}
            </div>
            <button
              type="button"
              onClick={continuar}
              disabled={!prontoParaContinuar}
              className="hidden min-h-13 rounded-full bg-poente px-8 font-bold text-white hover:bg-poente-escuro disabled:opacity-40 md:block"
            >
              {t("continuar")}
            </button>
            {reembolsoAte && <p className="text-sm text-texto-secundario">{t("reembolso", { data: reembolsoAte, n: dados.reembolsoTotalDias })}</p>}
          </aside>
        </div>

        {/* Telemóvel: resumo e Continuar sempre à mão */}
        <div className="fixed inset-x-0 bottom-0 z-40 flex items-center justify-between gap-4 border-t border-areia bg-white px-5 pt-3 pb-[max(16px,env(safe-area-inset-bottom))] md:hidden">
          <p className="text-sm leading-snug">
            {entrada && saida ? (
              <>
                <strong className="block">
                  {dataCurta(locale, entrada)} – {dataCurta(locale, saida)}
                </strong>
                {simulacao?.ok && t("resumoCurto", { n: simulacao.noites, total: total! })}
              </>
            ) : (
              <span className="text-texto-secundario">{entrada ? t("escolhaSaida") : t("escolhaEntrada")}</span>
            )}
          </p>
          <button
            type="button"
            onClick={continuar}
            disabled={!prontoParaContinuar}
            className="min-h-13 shrink-0 rounded-full bg-poente px-8 font-bold text-white hover:bg-poente-escuro disabled:opacity-40"
          >
            {t("continuar")}
          </button>
        </div>
      </div>

      {/* Passo 2: dados e confirmação */}
      <div hidden={passo !== 2} className="px-5 pt-6 pb-16 md:px-[5%]">
        <form action={accao} noValidate className="mx-auto flex max-w-[640px] flex-col gap-5">
          <h1 className="text-[34px] leading-tight md:text-[44px]">{t("osSeusDados")}</h1>

          {entrada && saida && (
            <div className="flex flex-col gap-2 rounded-xl bg-white p-5">
              <p className="font-semibold">
                {dataCurta(locale, entrada)} → {dataCurta(locale, saida)} · {hospedes} {t("hospedes").toLowerCase()}
              </p>
              {resumoLinhas}
            </div>
          )}

          {estado.erro && estado.erro !== "campos" && estado.erro !== "datas_ocupadas" && (
            <p role="alert" className="rounded-md border border-poente-escuro bg-areia-clara px-4 py-3 font-semibold">
              {estado.erro === "limite" ? t("limite") : estado.erro === "estadia" ? t("erroEstadia") : t("erroGeral")}
            </p>
          )}

          <input type="hidden" name="locale" value={locale} />
          <input type="hidden" name="entrada" value={entrada ?? ""} />
          <input type="hidden" name="saida" value={saida ?? ""} />
          <input type="hidden" name="hospedes" value={hospedes} />
          <input type="hidden" name="chave" value={chave} />
          {/* Campo armadilha: escondido de pessoas e de leitores de ecrã; os robôs preenchem-no. */}
          <div aria-hidden="true" className="absolute -left-[9999px] h-px w-px overflow-hidden">
            <label>
              {t("armadilha")}
              <input type="text" name="website" tabIndex={-1} autoComplete="off" defaultValue="" />
            </label>
          </div>

          <Campo id="nome" rotulo={t("nome")} erro={erroCampo("nome") ? t("nomeObrigatorio") : null}>
            <input id="nome" name="nome" required autoComplete="name" value={campos.nome} onChange={(e) => setCampos({ ...campos, nome: e.target.value })} />
          </Campo>
          <Campo id="email" rotulo={t("email")} erro={erroCampo("email") ? t("emailInvalido") : null}>
            <input id="email" name="email" type="email" required autoComplete="email" value={campos.email} onChange={(e) => setCampos({ ...campos, email: e.target.value })} />
          </Campo>
          <Campo id="telemovel" rotulo={t("telemovel")} erro={erroCampo("telemovel") ? t("telemovelInvalido") : null}>
            <input id="telemovel" name="telemovel" type="tel" required autoComplete="tel" value={campos.telemovel} onChange={(e) => setCampos({ ...campos, telemovel: e.target.value })} />
          </Campo>
          <Campo id="pais" rotulo={t("pais")} erro={erroCampo("pais") ? t("erroGeral") : null}>
            <select id="pais" name="pais" required autoComplete="country" value={campos.pais} onChange={(e) => setCampos({ ...campos, pais: e.target.value })}>
              <option value="" disabled>
                —
              </option>
              {paises.map((p) => (
                <option key={p.codigo} value={p.codigo}>
                  {p.nome}
                </option>
              ))}
            </select>
          </Campo>
          <Campo id="mensagem" rotulo={t("mensagem")} erro={null}>
            <textarea id="mensagem" name="mensagem" rows={3} maxLength={1000} value={campos.mensagem} onChange={(e) => setCampos({ ...campos, mensagem: e.target.value })} />
          </Campo>

          {reembolsoAte && (
            <div className="rounded-md bg-areia-clara px-4 py-3">
              <p className="font-semibold">{t("cancelamentoTitulo")}</p>
              <p className="text-texto-secundario">{t("reembolso", { data: reembolsoAte, n: dados.reembolsoTotalDias })}</p>
            </div>
          )}

          <div className="flex flex-col gap-1">
            <label className="flex min-h-toque items-start gap-3">
              <input
                type="checkbox"
                name="aceito"
                required
                checked={campos.aceito}
                onChange={(e) => setCampos({ ...campos, aceito: e.target.checked })}
                aria-invalid={erroCampo("aceito") || undefined}
                aria-describedby={erroCampo("aceito") ? "erro-aceito" : undefined}
                className="mt-1 size-5 shrink-0 accent-eucalipto"
              />
              <span>
                {t.rich("aceito", {
                  termos: (c) => (
                    <Link href="/termos" target="_blank" className="underline">
                      {c}
                    </Link>
                  ),
                  privacidade: (c) => (
                    <Link href="/privacidade" target="_blank" className="underline">
                      {c}
                    </Link>
                  ),
                })}
              </span>
            </label>
            {erroCampo("aceito") && (
              <p id="erro-aceito" className="text-sm font-semibold text-poente-escuro">
                {t("aceitarObrigatorio")}
              </p>
            )}
          </div>

          <button
            type="submit"
            disabled={aEnviar || !entrada || !saida}
            className="min-h-13 rounded-full bg-poente px-8 text-[17px] font-bold text-white hover:bg-poente-escuro disabled:opacity-60"
          >
            {aEnviar ? t("aEnviar") : dados.modalidade === "C" ? t("botaoC") : dados.modalidade === "B" ? t("botaoB") : t("botaoA")}
          </button>
          <p className="text-center text-sm text-texto-secundario">
            {dados.modalidade === "C"
              ? t("notaC", { horas: dados.prazoPagamentoHoras })
              : t("notaA", { horas: dados.prazoRespostaHoras })}
          </p>
        </form>
      </div>
    </div>
  );
}

function Contador({
  valor,
  max,
  aoMudar,
  rotulos,
}: {
  valor: number;
  max: number;
  aoMudar: (v: number) => void;
  rotulos: { menos: string; mais: string };
}) {
  const botao =
    "inline-flex size-toque items-center justify-center rounded-full border-2 border-eucalipto text-eucalipto hover:bg-areia-clara disabled:opacity-30";
  return (
    <div className="flex items-center gap-3">
      <button type="button" className={botao} disabled={valor <= 1} onClick={() => aoMudar(valor - 1)} aria-label={rotulos.menos}>
        <MinusIcon aria-hidden="true" className="size-5" />
      </button>
      <output aria-live="polite" className="w-6 text-center text-lg font-bold" data-hospedes>
        {valor}
      </output>
      <button type="button" className={botao} disabled={valor >= max} onClick={() => aoMudar(valor + 1)} aria-label={rotulos.mais}>
        <PlusIcon aria-hidden="true" className="size-5" />
      </button>
    </div>
  );
}
