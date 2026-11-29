import { desc } from "drizzle-orm";
import Link from "next/link";
import { Suspense } from "react";
import { BotaoAccao } from "@/components/painel/botao-accao";
import { Copiar } from "@/components/painel/copiar";
import { BOTAO_SECUNDARIO, CAMPO, CARTAO, diaCurto, instante } from "@/components/painel/formato";
import { Campo, FormularioAccao } from "@/components/painel/formulario-accao";
import { db } from "@/db";
import { avaliacoes } from "@/db/schema";
import { diaEmLisboa } from "@/lib/datas";
import { fotoEm } from "@/content/fotos";
import { COMODIDADES, type Comodidade, type TextoIdiomas } from "@/content/opcoes-casa";
import { lerDefinicoes } from "@/motor/bd";
import { resumoAirbnb } from "@/painel/dados";
import { exigirProprietario } from "@/servidor/sessao";
import {
  alternarAvaliacao,
  apagarAvaliacao,
  gerarLigacaoExportacao,
  guardarAirbnb,
  guardarAvaliacao,
  guardarDadosCasa,
  guardarOpcoesCasa,
  guardarReservas,
  guardarSeloAirbnb,
  guardarSiba,
  guardarTomFotos,
  sincronizarAgora,
} from "../accoes";
import { Conta } from "./conta";
import { EditorTom } from "./tom-fotos";

export const metadata = { title: "Definições · Casa 23" };

const ORIGENS = { airbnb: "Airbnb", google: "Google", directa: "Reserva directa", outra: "Outra" } as const;

const NOMES_COMODIDADES: Record<Comodidade, string> = {
  entrada: "Entrada autónoma, sem chaves",
  cozinha: "Cozinha equipada",
  maquinas: "Máquinas de lavar roupa e loiça",
  cafe: "Máquina de café",
  boasVindas: "Café, chá e azeite de boas-vindas; produtos de cortesia",
  wifi: "Wi-Fi por fibra",
  ar: "Ar condicionado em todas as divisões",
  tv: "Televisão por cabo",
  estacionamento: "Estacionamento gratuito",
  carregamento: "Carregamento de carros eléctricos (tomada no exterior)",
  roupa: "Roupa de cama e toalhas incluídas",
};

/** Fotografias para pré-visualizar o tom (versão de 768 px, ou a maior que houver). */
function previsoes() {
  return (["topo", "casa", "mina"] as const).flatMap((lugar) => {
    const f = fotoEm(lugar);
    if (!f?.imagem) return [];
    const l = f.imagem.larguras.find((x) => x >= 768) ?? f.imagem.larguras.at(-1)!;
    return [{ src: `/fotos/${f.imagem.base}-${l}.webp`, alt: f.alt.pt }];
  });
}

/** Três campos (PT, EN, ES) para texto livre, um item por linha. */
function Outras({ nome, valor, rotulo }: { nome: string; valor: TextoIdiomas | null; rotulo: string }) {
  return (
    <fieldset className="flex flex-col gap-2 rounded-md border border-dashed border-contorno p-3">
      <legend className="px-1 font-bold">{rotulo}</legend>
      <p className="text-sm text-texto-secundario">Uma por linha, nos três idiomas (ou tudo vazio).</p>
      {(["pt", "en", "es"] as const).map((l) => (
        <Campo key={l} rotulo={{ pt: "Português", en: "English", es: "Español" }[l]}>
          <textarea name={`${nome}_${l}`} rows={2} lang={l} defaultValue={valor?.[l] ?? ""} className={CAMPO} />
        </Campo>
      ))}
    </fieldset>
  );
}

export default function Definicoes() {
  return (
    <Suspense fallback={<p aria-busy="true">…</p>}>
      <Conteudo />
    </Suspense>
  );
}

async function Conteudo() {
  const sessao = await exigirProprietario();
  const bd = db();
  const [d, lista, airbnb] = await Promise.all([
    lerDefinicoes(bd),
    bd.select().from(avaliacoes).orderBy(desc(avaliacoes.dia)),
    resumoAirbnb(bd, new Date()),
  ]);
  const horas = (min: number) => Math.round(min / 60);

  return (
    <div className="flex flex-col gap-4">
      <h1 className="text-[30px] leading-tight md:text-[38px]">Definições</h1>
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <section className={CARTAO} aria-labelledby="titulo-modalidade">
          <h2 id="titulo-modalidade" className="mb-3 font-heading text-xl">
            Como se reserva no site
          </h2>
          <FormularioAccao accao={guardarReservas} botao="Guardar">
            <fieldset className="flex flex-col gap-2">
              <legend className="sr-only">Modalidade</legend>
              {(
                [
                  ["A", "A · Pedido com confirmação", `Aceita ou recusa em ${horas(d.prazoRespostaMin)} horas.`],
                  ["B", "B · Imediata, pagamento online", "Versão 2. Requer pagamento online configurado."],
                  ["C", "C · Imediata, pagamento posterior", `Confirma logo. ${horas(d.prazoPagamentoMin)} horas para pagar.`],
                ] as const
              ).map(([valor, titulo, texto]) => (
                <label key={valor} className="flex items-start gap-3 rounded-lg border-2 border-areia bg-white p-3.5 has-[:checked]:border-eucalipto has-[:disabled]:opacity-60">
                  <input type="radio" name="modalidade" value={valor} defaultChecked={d.modalidade === valor} disabled={valor === "B"} className="mt-1 size-5 accent-eucalipto" />
                  <span>
                    <strong>{titulo}</strong>
                    <br />
                    <span className="text-texto-secundario">{texto}</span>
                  </span>
                </label>
              ))}
            </fieldset>
            <p className="text-sm text-texto-secundario">A mudança aplica-se só a novas reservas.</p>
            <div className="grid grid-cols-2 gap-3">
              <Campo rotulo="Resposta (horas)">
                <input name="prazoRespostaHoras" type="number" min={1} max={168} defaultValue={horas(d.prazoRespostaMin)} className={CAMPO} />
              </Campo>
              <Campo rotulo="Pagamento (horas)">
                <input name="prazoPagamentoHoras" type="number" min={1} max={336} defaultValue={horas(d.prazoPagamentoMin)} className={CAMPO} />
              </Campo>
              <Campo rotulo="Entrada a partir das">
                <input name="horaEntrada" type="time" defaultValue={d.horaEntrada} className={CAMPO} />
              </Campo>
              <Campo rotulo="Saída até às">
                <input name="horaSaida" type="time" defaultValue={d.horaSaida} className={CAMPO} />
              </Campo>
              <Campo rotulo="Reembolso total até (dias antes)">
                <input name="reembolsoTotalDias" type="number" min={0} max={90} defaultValue={d.reembolsoTotalDias} className={CAMPO} />
              </Campo>
              <Campo rotulo="Antecedência mínima (dias)">
                <input name="antecedenciaDias" type="number" min={0} max={30} defaultValue={d.antecedenciaDias} className={CAMPO} />
              </Campo>
              <Campo rotulo="Reservas até (meses)">
                <input name="horizonteMeses" type="number" min={1} max={24} defaultValue={d.horizonteMeses} className={CAMPO} />
              </Campo>
            </div>
            <label className="flex min-h-toque items-center gap-3">
              <input type="checkbox" name="cancelamentoAutomatico" defaultChecked={d.cancelamentoAutomatico} className="size-5 accent-eucalipto" />
              Modalidade C: cancelar automaticamente sem pagamento no prazo
            </label>
          </FormularioAccao>
        </section>

        <section className={`${CARTAO} flex flex-col gap-4`} aria-labelledby="titulo-airbnb" data-definicoes-airbnb>
          <h2 id="titulo-airbnb" className="font-heading text-xl">
            Sincronização com o Airbnb
          </h2>

          <FormularioAccao accao={guardarAirbnb} botao="Guardar ligação">
            <Campo
              rotulo="Calendário do Airbnb (importar)"
              ajuda="No Airbnb: Calendário › Disponibilidade › Sincronizar calendários › Exportar calendário. Cole aqui a ligação."
            >
              <input name="airbnbIcalUrl" type="url" defaultValue={d.airbnbIcalUrl ?? ""} placeholder="https://www.airbnb.pt/calendar/ical/….ics?s=…" className={CAMPO} />
            </Campo>
          </FormularioAccao>

          <div className="flex flex-col gap-2 border-t border-areia-clara pt-4">
            {d.icalSegredo ? (
              <>
                <Copiar rotulo="Calendário da Casa 23 (para colar no Airbnb)" valor={`${process.env.SITE_URL ?? ""}/api/ical/${d.icalSegredo}.ics`} />
                {!(process.env.SITE_URL ?? "").startsWith("https://") && (
                  <p className="text-sm font-semibold text-poente-escuro" data-aviso-local>
                    Este endereço só funciona neste computador: o Airbnb não o consegue ler. A ligação para colar no Airbnb
                    fica disponível quando o site estiver publicado (com o domínio, em https).
                  </p>
                )}
                <p className="text-sm text-texto-secundario">
                  No Airbnb: Sincronizar calendários › Importar calendário. Só leva datas (sem nomes nem contactos). Quem tiver esta
                  ligação vê as datas ocupadas: não a partilhe.
                </p>
                <BotaoAccao
                  accao={gerarLigacaoExportacao}
                  texto="Trocar a ligação"
                  confirmar={{
                    titulo: "Trocar a ligação do calendário?",
                    texto: "A ligação actual deixa de funcionar. Terá de colar a nova no Airbnb.",
                    botao: "Trocar",
                  }}
                />
              </>
            ) : (
              <>
                <p className="text-texto-secundario">Para o Airbnb ver as reservas e bloqueios do site, crie a ligação e cole-a lá.</p>
                <BotaoAccao accao={gerarLigacaoExportacao} texto="Criar ligação do calendário" />
              </>
            )}
          </div>

          <div className="flex flex-col gap-2 border-t border-areia-clara pt-4">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="font-bold">Últimas leituras</h3>
              {d.airbnbIcalUrl && <BotaoAccao accao={sincronizarAgora} texto="Sincronizar agora" />}
            </div>
            {airbnb.leituras.length === 0 ? (
              <p className="text-texto-secundario">Ainda nenhuma.</p>
            ) : (
              <ul className="flex flex-col text-sm" data-leituras>
                {airbnb.leituras.map((l) => (
                  <li key={l.id} className="flex justify-between gap-3 border-b border-areia-clara py-2 last:border-b-0">
                    <span>{instante(l.inicio)}</span>
                    <span className={l.sucesso === false ? "text-poente-escuro" : ""}>
                      {l.sucesso === null
                        ? "a ler…"
                        : l.sucesso
                          ? `${l.eventos} eventos${l.novos ? ` · ${l.novos} novos` : ""}${l.removidos ? ` · ${l.removidos} removidos` : ""}${l.conflitos ? ` · ${l.conflitos} conflitos` : ""}`
                          : `falhou: ${l.erro ?? "erro"}`}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </section>

        <section className={CARTAO} aria-labelledby="titulo-casa">
          <h2 id="titulo-casa" className="mb-3 font-heading text-xl">
            Dados da casa
          </h2>
          <FormularioAccao accao={guardarDadosCasa} botao="Guardar dados da casa">
            <Campo rotulo="N.º de registo (RNAL)">
              <input name="rnal" defaultValue={d.rnal ?? ""} className={CAMPO} />
            </Campo>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Email (avisos e respostas dos hóspedes)">
                <input name="emailProprietario" type="email" defaultValue={d.emailProprietario ?? ""} className={CAMPO} />
              </Campo>
              <Campo rotulo="WhatsApp" ajuda="Com o indicativo do país (351…).">
                <input name="whatsapp" inputMode="tel" defaultValue={d.whatsapp ?? ""} className={CAMPO} />
              </Campo>
              <Campo rotulo="IBAN">
                <input name="iban" defaultValue={d.iban ?? ""} className={CAMPO} />
              </Campo>
              <Campo rotulo="MB WAY">
                <input name="mbway" inputMode="tel" defaultValue={d.mbway ?? ""} className={CAMPO} />
              </Campo>
            </div>
            <Campo rotulo="Morada exacta" ajuda="Só é mostrada ao hóspede com a reserva confirmada e paga.">
              <textarea name="morada" rows={2} defaultValue={d.morada ?? ""} className={CAMPO} />
            </Campo>
            <Campo rotulo="Indicações de chegada">
              <textarea name="indicacoesChegada" rows={3} defaultValue={d.indicacoesChegada ?? ""} className={CAMPO} />
            </Campo>
            <Campo rotulo="Ligação do mapa para a morada" ajuda="Começa por https://">
              <input name="moradaMapaUrl" type="url" defaultValue={d.moradaMapaUrl ?? ""} className={CAMPO} />
            </Campo>
            <fieldset className="flex flex-col gap-3 rounded-md border border-dashed border-contorno p-3">
              <legend className="px-1 font-bold">Titular (termos e política de privacidade)</legend>
              <Campo rotulo="Nome ou denominação">
                <input name="titularNome" defaultValue={d.titularNome ?? ""} className={CAMPO} />
              </Campo>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo="NIF">
                  <input name="titularNif" inputMode="numeric" defaultValue={d.titularNif ?? ""} className={CAMPO} />
                </Campo>
                <Campo rotulo="Morada" ajuda="Aparece nos termos. Pode ser a morada fiscal.">
                  <input name="titularMorada" defaultValue={d.titularMorada ?? ""} className={CAMPO} />
                </Campo>
              </div>
            </fieldset>
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Resolução de litígios: entidade">
                <input name="litigiosNome" defaultValue={d.litigiosNome ?? ""} className={CAMPO} />
              </Campo>
              <Campo rotulo="Resolução de litígios: endereço">
                <input name="litigiosUrl" type="url" defaultValue={d.litigiosUrl ?? ""} className={CAMPO} />
              </Campo>
            </div>
          </FormularioAccao>
        </section>

        <section className={CARTAO} aria-labelledby="titulo-opcoes" data-definicoes-opcoes>
          <h2 id="titulo-opcoes" className="mb-3 font-heading text-xl">
            A casa no site
          </h2>
          <FormularioAccao accao={guardarOpcoesCasa} botao="Guardar">
            <fieldset className="flex flex-col">
              <legend className="mb-1 font-bold">Comodidades</legend>
              {COMODIDADES.map((c) => (
                <label key={c} className="flex min-h-toque items-center gap-3">
                  <input
                    type="checkbox"
                    name="comodidade"
                    value={c}
                    defaultChecked={d.comodidades.includes(c)}
                    className="size-5 accent-eucalipto"
                  />
                  {NOMES_COMODIDADES[c]}
                </label>
              ))}
            </fieldset>
            <Outras nome="comodidadesOutras" valor={d.comodidadesOutras} rotulo="Outras comodidades" />
            <div className="grid gap-3 sm:grid-cols-2">
              <Campo rotulo="Distância à praia fluvial" ajuda="Como aparece no site, ex.: 900 m.">
                <input name="distanciaPraia" defaultValue={d.distanciaPraia ?? ""} className={CAMPO} />
              </Campo>
              <Campo rotulo="Distância a Mértola">
                <input name="distanciaMertola" defaultValue={d.distanciaMertola ?? ""} className={CAMPO} />
              </Campo>
            </div>
            <fieldset className="flex flex-col gap-2">
              <legend className="mb-1 font-bold">Regras da casa</legend>
              <div className="grid gap-3 sm:grid-cols-3">
                <Campo rotulo="Animais">
                  <select name="animais" defaultValue={d.regras.animais} className={CAMPO}>
                    <option value="nao">Não permitidos</option>
                    <option value="sim">Permitidos</option>
                  </select>
                </Campo>
                <Campo rotulo="Fumar">
                  <select name="fumar" defaultValue={d.regras.fumar} className={CAMPO}>
                    <option value="nao">Não permitido</option>
                    <option value="sim">Permitido</option>
                  </select>
                </Campo>
                <Campo rotulo="Festas e eventos">
                  <select name="festas" defaultValue={d.regras.festas ?? ""} className={CAMPO}>
                    <option value="">Não mencionar</option>
                    <option value="nao">Não permitidos</option>
                    <option value="sim">Permitidos</option>
                  </select>
                </Campo>
              </div>
              <p className="text-sm text-texto-secundario">Os horários e a lotação vêm de «Como se reserva no site».</p>
            </fieldset>
            <Outras nome="regrasOutras" valor={d.regrasOutras} rotulo="Outras regras" />
          </FormularioAccao>
        </section>

        <section className={CARTAO} aria-labelledby="titulo-fotos" data-definicoes-fotos>
          <h2 id="titulo-fotos" className="mb-1 font-heading text-xl">
            Fotografias
          </h2>
          <p className="mb-3 text-sm text-texto-secundario">
            Tom comum a todas as fotografias do site. As barras mostram o efeito aqui; o site muda depois de guardar.
          </p>
          <FormularioAccao accao={guardarTomFotos} botao="Guardar tom">
            <EditorTom key={JSON.stringify(d.fotosTom)} inicial={d.fotosTom} fotos={previsoes()} />
            <button type="submit" name="repor" value="1" className={`${BOTAO_SECUNDARIO} self-start`}>
              Repor valores iniciais
            </button>
          </FormularioAccao>
        </section>

        <section className={`${CARTAO} flex flex-col gap-3`} aria-labelledby="titulo-siba" data-definicoes-siba>
          <h2 id="titulo-siba" className="font-heading text-xl">
            Check-in e SIBA
          </h2>
          <FormularioAccao accao={guardarSiba} botao="Guardar SIBA">
            <Campo rotulo="Modo de envio na inscrição do SIBA" ajuda="Vê-se no portal, em «Atualização dos dados de inscrição» (Método de envio).">
              <select name="sibaModo" defaultValue={d.sibaModo} className={CAMPO}>
                <option value="ambos">Ainda não sei (mostrar os dois)</option>
                <option value="portal">Página no portal</option>
                <option value="ficheiro">Upload de ficheiros (.DAT)</option>
              </select>
            </Campo>
            <Campo rotulo="Feriado municipal (mês-dia)" ajuda="Conta nos dias úteis do prazo. Mértola: por confirmar.">
              <input name="feriadoMunicipal" placeholder="MM-DD" defaultValue={d.feriadoMunicipal ?? ""} className={CAMPO} />
            </Campo>
            <details className="rounded-md border border-dashed border-contorno p-3" open={!!d.sibaUnidade}>
              <summary className="flex min-h-toque cursor-pointer items-center font-bold">Dados da unidade (para o ficheiro .DAT)</summary>
              <div className="grid gap-3 pt-3 sm:grid-cols-2">
                <Campo rotulo="NIF (Unidade Hoteleira)">
                  <input name="nif" inputMode="numeric" defaultValue={d.sibaUnidade?.nif ?? ""} className={CAMPO} />
                </Campo>
                <Campo rotulo="Estabelecimento">
                  <input name="estabelecimento" inputMode="numeric" defaultValue={d.sibaUnidade?.estabelecimento ?? 0} className={CAMPO} />
                </Campo>
                <Campo rotulo="Nome da unidade">
                  <input name="nome" maxLength={40} defaultValue={d.sibaUnidade?.nome ?? ""} className={CAMPO} />
                </Campo>
                <Campo rotulo="Morada">
                  <input name="morada" maxLength={40} defaultValue={d.sibaUnidade?.morada ?? ""} className={CAMPO} />
                </Campo>
                <Campo rotulo="Localidade">
                  <input name="localidade" maxLength={30} defaultValue={d.sibaUnidade?.localidade ?? ""} className={CAMPO} />
                </Campo>
                <Campo rotulo="Código postal">
                  <input name="codigoPostal" placeholder="0000-000" defaultValue={d.sibaUnidade?.codigoPostal ?? ""} className={CAMPO} />
                </Campo>
                <Campo rotulo="Telefone">
                  <input name="telefone" inputMode="tel" defaultValue={d.sibaUnidade?.telefone ?? ""} className={CAMPO} />
                </Campo>
                <Campo rotulo="Nome do contacto">
                  <input name="contacto" maxLength={40} defaultValue={d.sibaUnidade?.contacto ?? ""} className={CAMPO} />
                </Campo>
                <Campo rotulo="Email do contacto">
                  <input name="email" type="email" defaultValue={d.sibaUnidade?.email ?? ""} className={CAMPO} />
                </Campo>
              </div>
            </details>
          </FormularioAccao>
          <p className="text-sm text-texto-secundario">
            Os dados do check-in apagam-se {d.sibaApagarDias} dias depois de marcar a saída como comunicada (ou {d.sibaApagarSemComunicarDias}{" "}
            dias depois da saída, se não for marcada).
          </p>
        </section>

        <section className={`${CARTAO} flex flex-col gap-3`} aria-labelledby="titulo-avaliacoes">
          <h2 id="titulo-avaliacoes" className="font-heading text-xl">
            Avaliações
          </h2>
          <p className="text-sm text-texto-secundario">Só avaliações reais, com a origem. A secção do site só aparece com pelo menos uma visível.</p>
          <details className="rounded-md border border-dashed border-contorno p-3" data-definicoes-selo>
            <summary className="flex min-h-toque cursor-pointer items-center font-bold">Classificação no Airbnb (selo no site)</summary>
            <FormularioAccao accao={guardarSeloAirbnb} botao="Guardar classificação" className="pt-3">
              <p className="text-sm text-texto-secundario">
                Aparece no topo da página principal e nas Avaliações, sem ligação para o Airbnb. Actualizar quando os números mudarem;
                apagar a nota para esconder o selo.
              </p>
              <div className="grid grid-cols-2 gap-3">
                <Campo rotulo="Nota (de 1 a 5)">
                  <input
                    name="nota"
                    type="number"
                    step="0.1"
                    min={1}
                    max={5}
                    inputMode="decimal"
                    defaultValue={d.airbnbNota === null ? "" : (d.airbnbNota / 10).toFixed(1)}
                    className={CAMPO}
                  />
                </Campo>
                <Campo rotulo="N.º de avaliações">
                  <input name="avaliacoes" type="number" min={0} defaultValue={d.airbnbAvaliacoes ?? ""} className={CAMPO} />
                </Campo>
              </div>
              {(
                [
                  ["favorito", "Favorito dos hóspedes", d.airbnbFavorito],
                  ["top5", "Entre os 5% melhores", d.airbnbTop5],
                  ["superhost", "Anfitriã Superhost", d.airbnbSuperhost],
                ] as const
              ).map(([nome, rotulo, ligado]) => (
                <label key={nome} className="flex min-h-toque items-center gap-3">
                  <input type="checkbox" name={nome} defaultChecked={ligado} className="size-5 accent-eucalipto" />
                  {rotulo}
                </label>
              ))}
            </FormularioAccao>
          </details>
          <ul className="flex flex-col gap-2">
            {lista.length === 0 && <li className="text-texto-secundario">Nenhuma.</li>}
            {lista.map((a) => (
              <li key={a.id} className="flex flex-col gap-2 rounded-md border border-areia p-3">
                <p>“{a.texto}”</p>
                <p className="text-sm text-texto-secundario">
                  {a.autor} · {ORIGENS[a.origem as keyof typeof ORIGENS] ?? a.origem} · {diaCurto(a.dia)} · {a.idioma.toUpperCase()}
                  {a.visivel ? "" : " · escondida"}
                </p>
                <div className="flex flex-wrap gap-3">
                  <BotaoAccao accao={alternarAvaliacao.bind(null, a.id, !a.visivel)} texto={a.visivel ? "Esconder" : "Mostrar"} />
                  <BotaoAccao
                    accao={apagarAvaliacao.bind(null, a.id)}
                    texto="Apagar"
                    variante="perigo"
                    confirmar={{ titulo: "Apagar esta avaliação?", texto: "Deixa de aparecer no site.", botao: "Apagar" }}
                  />
                </div>
              </li>
            ))}
          </ul>
          <details className="rounded-md border border-dashed border-contorno p-3">
            <summary className="flex min-h-toque cursor-pointer items-center font-bold">Adicionar avaliação</summary>
            <FormularioAccao accao={guardarAvaliacao} botao="Guardar avaliação" className="pt-3">
              <Campo rotulo="Texto">
                <textarea name="texto" rows={3} required className={CAMPO} />
              </Campo>
              <div className="grid gap-3 sm:grid-cols-2">
                <Campo rotulo="Autor">
                  <input name="autor" required className={CAMPO} />
                </Campo>
                <Campo rotulo="Origem">
                  <select name="origem" className={CAMPO}>
                    {Object.entries(ORIGENS).map(([v, n]) => (
                      <option key={v} value={v}>
                        {n}
                      </option>
                    ))}
                  </select>
                </Campo>
                <Campo rotulo="Data">
                  <input name="dia" type="date" required defaultValue={diaEmLisboa()} className={CAMPO} />
                </Campo>
                <Campo rotulo="Idioma do texto">
                  <select name="idioma" className={CAMPO}>
                    <option value="pt">Português</option>
                    <option value="en">English</option>
                    <option value="es">Español</option>
                  </select>
                </Campo>
              </div>
            </FormularioAccao>
          </details>
        </section>

        <section className={`${CARTAO} flex flex-col gap-2`} aria-labelledby="titulo-emails">
          <h2 id="titulo-emails" className="font-heading text-xl">
            Emails
          </h2>
          <p className="text-texto-secundario">Ver como ficam os emails aos hóspedes (PT · EN · ES) e os avisos.</p>
          <Link href="/admin/definicoes/emails" className={`${BOTAO_SECUNDARIO} self-start`}>
            Pré-visualizar emails
          </Link>
        </section>

        <Conta email={sessao.user.email} />
      </div>
    </div>
  );
}
