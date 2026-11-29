"use client";

import { useLocale, useTranslations } from "next-intl";
import { useMemo, useState, useTransition } from "react";
import { enviarCheckin, type ResultadoCheckin } from "@/app/[locale]/reserva/[token]/accoes";
import { SoNoNavegador } from "@/components/painel/so-no-navegador";
import { PAISES_SIBA } from "@/content/siba-paises";
import type { CampoErrado } from "@/checkin/dados";
import { LINGUA, type Locale } from "@/i18n/routing";
import { Campo } from "./campo";

type Estado = { feito: boolean; fechado: boolean; estrangeiros: number; portugueses: number };

/** Países do SIBA com o nome no idioma da página; Portugal primeiro. */
function paisesNoIdioma(locale: Locale) {
  const nomes = new Intl.DisplayNames([LINGUA[locale]], { type: "region" });
  const todos = PAISES_SIBA.map(([codigo, alfa2, pt]) => ({ codigo, nome: (locale === "pt" ? pt : nomes.of(alfa2)) ?? pt }));
  const portugal = todos.filter((p) => p.codigo === "PRT");
  const resto = todos.filter((p) => p.codigo !== "PRT").sort((a, b) => a.nome.localeCompare(b.nome, LINGUA[locale]));
  return [...portugal, ...resto];
}

export function CheckinOnline(props: { token: string; hospedes: number; estado: Estado }) {
  return (
    <SoNoNavegador reserva={<div className="min-h-40" aria-busy="true" />}>
      <Conteudo {...props} />
    </SoNoNavegador>
  );
}

function Conteudo({ token, hospedes, estado }: { token: string; hospedes: number; estado: Estado }) {
  const t = useTranslations("Checkin");
  const [corrigir, setCorrigir] = useState(false);

  if (estado.fechado) {
    return (
      <section className="flex flex-col gap-2 rounded-xl bg-white p-5" data-checkin="fechado">
        <h2 className="font-heading text-2xl">{t("feitoTitulo")}</h2>
        <p className="text-texto-secundario">{t("fechadoTexto")}</p>
      </section>
    );
  }
  if (estado.feito && !corrigir) {
    return (
      <section className="flex flex-col gap-3 rounded-xl bg-white p-5" data-checkin="feito">
        <h2 className="font-heading text-2xl">{t("feitoTitulo")}</h2>
        <p>{t("feitoTexto", { n: estado.estrangeiros + estado.portugueses })}</p>
        <button
          type="button"
          onClick={() => setCorrigir(true)}
          className="inline-flex min-h-toque items-center self-start rounded-full border-2 border-carvao px-5 font-bold"
        >
          {t("corrigir")}
        </button>
      </section>
    );
  }
  return <Formulario token={token} hospedes={hospedes} corrigir={corrigir} />;
}

type Pais = { nacionalidade: string; emissor: string; residencia: string };

function Formulario({ token, hospedes, corrigir }: { token: string; hospedes: number; corrigir: boolean }) {
  const t = useTranslations("Checkin");
  const locale = useLocale() as Locale;
  const paises = useMemo(() => paisesNoIdioma(locale), [locale]);
  const hoje = new Date().toISOString().slice(0, 10);
  const [estadoPaises, setEstadoPaises] = useState<Pais[]>(() => Array.from({ length: hospedes }, () => ({ nacionalidade: "", emissor: "", residencia: "" })));
  const [resultado, setResultado] = useState<ResultadoCheckin | null>(null);
  const [aEnviar, iniciar] = useTransition();

  const errosDe = (i: number): CampoErrado[] =>
    resultado && !resultado.ok && resultado.erro === "campos" ? (resultado.campos.find((c) => c.indice === i)?.campos ?? []) : [];

  const mudarNacionalidade = (i: number, codigo: string) =>
    setEstadoPaises((lista) =>
      lista.map((p, j) =>
        j === i
          ? // Emissor e residência acompanham a nacionalidade enquanto não forem mudados à mão.
            { nacionalidade: codigo, emissor: !p.emissor || p.emissor === p.nacionalidade ? codigo : p.emissor, residencia: !p.residencia || p.residencia === p.nacionalidade ? codigo : p.residencia }
          : p,
      ),
    );

  function enviar(form: FormData) {
    const valor = (i: number, campo: string) => String(form.get(`h${i}-${campo}`) ?? "");
    const lista = estadoPaises.map((p, i) =>
      p.nacionalidade === "PRT"
        ? { portugues: true }
        : {
            portugues: false,
            nacionalidade: p.nacionalidade,
            apelido: valor(i, "apelido"),
            nome: valor(i, "nome"),
            dataNascimento: valor(i, "dataNascimento"),
            localNascimento: valor(i, "localNascimento"),
            tipoDocumento: valor(i, "tipoDocumento"),
            numeroDocumento: valor(i, "numeroDocumento"),
            paisEmissor: p.emissor,
            paisResidencia: p.residencia,
            localResidencia: valor(i, "localResidencia"),
          },
    );
    iniciar(async () => setResultado(await enviarCheckin(token, { hospedes: lista, declaracao: form.get("declaracao") === "on" })));
  }

  const opcoesPaises = (
    <>
      <option value="" disabled>
        —
      </option>
      {paises.map((p) => (
        <option key={p.codigo} value={p.codigo}>
          {p.nome}
        </option>
      ))}
    </>
  );
  const mensagemErro =
    resultado && !resultado.ok
      ? { campos: t("erroCampos"), geral: t("erroGeral"), fechado: t("fechadoTexto"), limite: t("erroLimite"), declaracao: t("erroDeclaracao") }[resultado.erro]
      : null;

  return (
    <section aria-labelledby="titulo-checkin" className="flex flex-col gap-4 rounded-xl border-2 border-eucalipto bg-white p-5" data-checkin="formulario">
      <h2 id="titulo-checkin" className="font-heading text-2xl">
        {t("titulo")}
      </h2>
      <p>{t("intro")}</p>
      <p className="text-sm text-texto-secundario">{t("privacidade")}</p>
      {corrigir && <p className="text-sm font-semibold">{t("corrigirAviso")}</p>}
      {/* onSubmit (e não `action`): com `action`, o React limpa o formulário e o hóspede perdia o que escreveu. */}
      <form
        className="flex flex-col gap-5"
        onSubmit={(e) => {
          e.preventDefault();
          enviar(new FormData(e.currentTarget));
        }}
      >
        {estadoPaises.map((p, i) => {
          const erros = errosDe(i);
          const id = (c: string) => `h${i}-${c}`;
          const estrangeiro = p.nacionalidade !== "" && p.nacionalidade !== "PRT";
          return (
            <fieldset key={i} className="flex flex-col gap-3 border-t border-areia pt-4" data-hospede={i}>
              <legend className="pb-1 font-heading text-xl">{t("hospede", { n: i + 1 })}</legend>
              <Campo id={id("nacionalidade")} rotulo={t("nacionalidade")} erro={null}>
                <select id={id("nacionalidade")} required value={p.nacionalidade} onChange={(e) => mudarNacionalidade(i, e.target.value)}>
                  {opcoesPaises}
                </select>
              </Campo>
              {p.nacionalidade === "PRT" && <p className="text-sm text-texto-secundario">{t("portuguesTexto")}</p>}
              {estrangeiro && (
                <>
                  <p className="text-sm text-texto-secundario">{t("ajudaNome")}</p>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <Campo id={id("apelido")} rotulo={t("apelido")} erro={erros.includes("apelido") ? t("erroApelido") : null}>
                      <input id={id("apelido")} name={id("apelido")} required maxLength={120} autoComplete="off" />
                    </Campo>
                    <Campo id={id("nome")} rotulo={t("nome")} erro={null}>
                      <input id={id("nome")} name={id("nome")} maxLength={120} autoComplete="off" />
                    </Campo>
                    <Campo id={id("dataNascimento")} rotulo={t("dataNascimento")} erro={erros.includes("dataNascimento") ? t("erroData") : null}>
                      <input id={id("dataNascimento")} name={id("dataNascimento")} type="date" required min="1900-01-01" max={hoje} />
                    </Campo>
                    <Campo id={id("localNascimento")} rotulo={t("localNascimento")} erro={null}>
                      <input id={id("localNascimento")} name={id("localNascimento")} maxLength={120} autoComplete="off" />
                    </Campo>
                    <Campo id={id("tipoDocumento")} rotulo={t("tipoDocumento")} erro={null}>
                      <select id={id("tipoDocumento")} name={id("tipoDocumento")} defaultValue="P" required>
                        <option value="P">{t("passaporte")}</option>
                        <option value="B">{t("bilhete")}</option>
                        <option value="O">{t("outro")}</option>
                      </select>
                    </Campo>
                    <Campo id={id("numeroDocumento")} rotulo={t("numeroDocumento")} erro={erros.includes("numeroDocumento") ? t("erroDocumento") : null}>
                      <input id={id("numeroDocumento")} name={id("numeroDocumento")} required maxLength={40} autoComplete="off" autoCapitalize="characters" />
                    </Campo>
                    <Campo id={id("paisEmissor")} rotulo={t("paisEmissor")} erro={null}>
                      <select id={id("paisEmissor")} required value={p.emissor} onChange={(e) => setEstadoPaises((l) => l.map((x, j) => (j === i ? { ...x, emissor: e.target.value } : x)))}>
                        {opcoesPaises}
                      </select>
                    </Campo>
                    <Campo id={id("paisResidencia")} rotulo={t("paisResidencia")} erro={null}>
                      <select id={id("paisResidencia")} required value={p.residencia} onChange={(e) => setEstadoPaises((l) => l.map((x, j) => (j === i ? { ...x, residencia: e.target.value } : x)))}>
                        {opcoesPaises}
                      </select>
                    </Campo>
                    <Campo id={id("localResidencia")} rotulo={t("localResidencia")} erro={null}>
                      <input id={id("localResidencia")} name={id("localResidencia")} maxLength={120} autoComplete="off" />
                    </Campo>
                  </div>
                </>
              )}
            </fieldset>
          );
        })}
        <label className="flex min-h-toque items-start gap-3">
          <input type="checkbox" name="declaracao" required className="mt-1 size-5 shrink-0 accent-eucalipto" />
          <span>{t("declaracao")}</span>
        </label>
        {mensagemErro && (
          <p role="alert" className="font-semibold text-poente-escuro">
            {mensagemErro}
          </p>
        )}
        <button
          type="submit"
          disabled={aEnviar}
          className="inline-flex min-h-13 items-center justify-center self-start rounded-full bg-poente px-8 font-bold text-white disabled:opacity-60"
        >
          {aEnviar ? t("aEnviar") : t("enviar")}
        </button>
      </form>
    </section>
  );
}
