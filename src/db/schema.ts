// Esquema da base de dados (Drizzle). Ver docs/04-arquitectura.md.
// Regras que vivem na base de dados (e não só no código):
//  - duas ocupações activas nunca se sobrepõem (EXCLUDE em `ocupacoes`, migração 0002);
//  - épocas não se sobrepõem (EXCLUDE em `epocas`, migração 0002);
//  - dinheiro em cêntimos inteiros e não negativos; estadias com saída depois da entrada.
// Estadias e períodos são datas sem hora, [início, fim) com o fim exclusivo. Instantes em UTC (timestamptz).

import { sql } from "drizzle-orm";
import {
  bigserial,
  boolean,
  check,
  customType,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgSequence,
  pgTable,
  serial,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core";
import {
  COMODIDADES_INICIAIS,
  REGRAS_INICIAIS,
  TOM_FOTOS_INICIAL,
  type Comodidade,
  type RegrasCasa,
  type TextoIdiomas,
  type TomFotos,
} from "../content/opcoes-casa";

/** Período de datas [inicio, fim) — `fim` é exclusivo (dia de saída). */
export type Periodo = { inicio: string; fim: string };

/** Dados da unidade de alojamento no SIBA (cabeçalho do ficheiro .DAT, "Registo de Cabeçalho"). */
export type UnidadeSiba = {
  nif: string;
  estabelecimento: number;
  nome: string;
  morada: string;
  localidade: string;
  /** NNNN-NNN */
  codigoPostal: string;
  telefone: string;
  contacto: string;
  email: string;
};

const daterange = customType<{ data: Periodo; driverData: string }>({
  dataType: () => "daterange",
  toDriver: ({ inicio, fim }) => `[${inicio},${fim})`,
  fromDriver: (valor) => {
    // O PostgreSQL devolve sempre a forma canónica "[AAAA-MM-DD,AAAA-MM-DD)".
    const m = /^\[(\d{4}-\d{2}-\d{2}),(\d{4}-\d{2}-\d{2})\)$/.exec(valor);
    if (!m) throw new Error(`daterange inesperado: ${valor}`);
    return { inicio: m[1]!, fim: m[2]! };
  },
});

const instante = (nome: string) => timestamp(nome, { withTimezone: true, mode: "date" });
const dia = (nome: string) => date(nome, { mode: "string" });

// --- Enumerações -------------------------------------------------------------

/** A: pedido que o proprietário confirma; B: pagamento online (v2); C: imediata, pagamento posterior. */
export const modalidade = pgEnum("modalidade", ["A", "B", "C"]);
export const estadoReserva = pgEnum("estado_reserva", [
  "pendente",
  "em_pagamento",
  "confirmada",
  "concluida",
  "recusada",
  "expirada",
  "cancelada",
]);
export const estadoPagamento = pgEnum("estado_pagamento", ["por_pagar", "pago", "reembolso_parcial", "reembolsado"]);
export const origemReserva = pgEnum("origem_reserva", ["site", "manual", "airbnb"]);
export const tipoOcupacao = pgEnum("tipo_ocupacao", ["reserva", "bloqueio", "airbnb"]);
export const idioma = pgEnum("idioma", ["pt", "en", "es"]);

// --- Configuração ------------------------------------------------------------

/** Uma só linha (id = 1). Valores (p) são propostas, alteráveis no painel (fase 4). */
export const definicoes = pgTable(
  "definicoes",
  {
    id: smallint("id").primaryKey().default(1),
    modalidade: modalidade("modalidade").notNull().default("A"),
    /** Prazos em minutos: resposta ao pedido (A), pagamento online (B), pagamento posterior (A aceite e C). */
    prazoRespostaMin: integer("prazo_resposta_min").notNull().default(24 * 60),
    prazoPagamentoOnlineMin: integer("prazo_pagamento_online_min").notNull().default(30),
    prazoPagamentoMin: integer("prazo_pagamento_min").notNull().default(48 * 60),
    cancelamentoAutomatico: boolean("cancelamento_automatico").notNull().default(false),
    horaEntrada: text("hora_entrada").notNull().default("16:00"),
    horaSaida: text("hora_saida").notNull().default("11:00"),
    estadiaMinima: smallint("estadia_minima").notNull().default(2),
    antecedenciaDias: smallint("antecedencia_dias").notNull().default(1),
    horizonteMeses: smallint("horizonte_meses").notNull().default(12),
    reembolsoTotalDias: smallint("reembolso_total_dias").notNull().default(7),
    /** Preços em cêntimos. Sem preço base, o site não aceita reservas. */
    precoBaseCent: integer("preco_base_cent"),
    /** Noites de sexta e de sábado. Sem valor, usa o preço base. */
    precoFimDeSemanaCent: integer("preco_fim_de_semana_cent"),
    limpezaCent: integer("limpeza_cent"),
    /** Preparada e desligada até confirmação com a Câmara de Mértola. */
    taxaTuristicaActiva: boolean("taxa_turistica_activa").notNull().default(false),
    /** Contactos e dados de pagamento e chegada (painel, fase 4). Vazios = marcadores por preencher. */
    emailProprietario: text("email_proprietario"),
    /** WhatsApp em formato internacional, só algarismos (ex.: 351…). */
    whatsapp: text("whatsapp"),
    iban: text("iban"),
    mbway: text("mbway"),
    /** Morada exacta: só mostrada ao hóspede com a reserva confirmada e paga. */
    morada: text("morada"),
    indicacoesChegada: text("indicacoes_chegada"),
    /** Ligação "Abrir no mapa" para a morada exacta (mesma regra da morada). */
    moradaMapaUrl: text("morada_mapa_url"),
    /** Registo nacional de alojamento local. Obrigatório antes de publicar. */
    rnal: text("rnal"),
    /** Entidade de resolução alternativa de litígios (art. 18.º da Lei 144/2015). */
    // Confirmado pelo proprietário a 2026-11-28 (Beja: zona sem centro regional; a confirmar na simulação do gov.pt).
    litigiosNome: text("litigios_nome").default("CNIACC – Centro Nacional de Informação e Arbitragem de Conflitos de Consumo"),
    litigiosUrl: text("litigios_url").default("https://www.cniacc.pt"),
    /** Titular do alojamento (termos e política de privacidade). Vazios = marcadores por preencher. */
    titularNome: text("titular_nome"),
    titularNif: text("titular_nif"),
    titularMorada: text("titular_morada"),
    /** Distâncias a partir da casa, já escritas (iguais nos três idiomas). Confirmadas a 2026-11-28. */
    distanciaPraia: text("distancia_praia").default("900 m"),
    distanciaMertola: text("distancia_mertola").default("18 km"),
    /** Comodidades mostradas no site (textos em messages/*.json) e outras escritas à mão. */
    comodidades: jsonb("comodidades").$type<Comodidade[]>().notNull().default(COMODIDADES_INICIAIS),
    comodidadesOutras: jsonb("comodidades_outras").$type<TextoIdiomas>(),
    /** Regras da casa (animais, fumar, festas) e outras escritas à mão. */
    regras: jsonb("regras").$type<RegrasCasa>().notNull().default(REGRAS_INICIAIS),
    regrasOutras: jsonb("regras_outras").$type<TextoIdiomas>(),
    /** Classificação no Airbnb mostrada no site (selo): nota em décimas (50 = 5,0), n.º de avaliações e distinções. */
    airbnbNota: smallint("airbnb_nota"),
    airbnbAvaliacoes: smallint("airbnb_avaliacoes"),
    airbnbFavorito: boolean("airbnb_favorito").notNull().default(false),
    airbnbTop5: boolean("airbnb_top5").notNull().default(false),
    airbnbSuperhost: boolean("airbnb_superhost").notNull().default(false),
    /** Tom de todas as fotografias do site (filtro CSS), editável no painel. */
    fotosTom: jsonb("fotos_tom").$type<TomFotos>().notNull().default(TOM_FOTOS_INICIAL),
    /** Conservação (p): contactos dos hóspedes apagados N anos depois da saída; dados de facturação N anos. */
    conservarContactosAnos: smallint("conservar_contactos_anos").notNull().default(2),
    conservarFacturacaoAnos: smallint("conservar_facturacao_anos").notNull().default(10),
    /** Há ocupações novas ou libertadas que o Airbnb ainda não leu (aviso no Hoje até "Já actualizei"). */
    airbnbPorActualizar: boolean("airbnb_por_actualizar").notNull().default(false),
    /** Ligação iCal de exportação do anúncio no Airbnb (importar). Segredo: nunca no Git. */
    airbnbIcalUrl: text("airbnb_ical_url"),
    /** Segredo da ligação de exportação da Casa 23 (/api/ical/{segredo}.ics), regenerável. */
    icalSegredo: text("ical_segredo"),
    /** Último instante em que o Airbnb foi lido com sucesso. */
    airbnbLidoEm: instante("airbnb_lido_em"),
    /** Intervalo entre leituras do Airbnb (p: 15 min). */
    airbnbIntervaloMin: smallint("airbnb_intervalo_min").notNull().default(15),
    /** Sem leitura com sucesso há mais do que isto, o painel alerta e o site passa a pedido (p: 60 min). */
    airbnbAtrasoMin: smallint("airbnb_atraso_min").notNull().default(60),
    /** Lembretes (p): aviso ao proprietário antes do fim do prazo de resposta e de pagamento. */
    avisoPrazoPedidoMin: integer("aviso_prazo_pedido_min").notNull().default(120),
    avisoPrazoPagamentoMin: integer("aviso_prazo_pagamento_min").notNull().default(360),
    /** Email de chegada (com morada) N dias antes da entrada, só com a reserva paga (p: 2). */
    lembreteChegadaDias: smallint("lembrete_chegada_dias").notNull().default(2),
    /** Email de agradecimento N dias depois da saída (p: 1). */
    agradecimentoDias: smallint("agradecimento_dias").notNull().default(1),
    /** Dados da unidade no SIBA (cabeçalho do ficheiro .DAT). Ver docs/06 (inscrição por confirmar). */
    sibaUnidade: jsonb("siba_unidade").$type<UnidadeSiba>(),
    /** Como o proprietário comunica os boletins: página do portal, ficheiro .DAT, ou os dois (até saber o modo da inscrição). */
    sibaModo: text("siba_modo").notNull().default("ambos"),
    /** Número de série do último ficheiro .DAT gerado. */
    sibaNumeroFicheiro: integer("siba_numero_ficheiro").notNull().default(0),
    /** Feriado municipal (MM-DD) para os dias úteis do prazo do SIBA. Mértola: por confirmar. */
    feriadoMunicipal: text("feriado_municipal"),
    /** Dados do check-in apagados N dias depois de comunicada a saída (p: 7). */
    sibaApagarDias: smallint("siba_apagar_dias").notNull().default(7),
    /** Sem a saída comunicada, apagados N dias depois da saída (p: 30). */
    sibaApagarSemComunicarDias: smallint("siba_apagar_sem_comunicar_dias").notNull().default(30),
    /** Preços carregados por `pnpm db:exemplo` (para retirar com --limpar). */
    exemplo: boolean("exemplo").notNull().default(false),
    actualizadoEm: instante("actualizado_em").notNull().defaultNow(),
  },
  (t) => [
    check("definicoes_uma_linha", sql`${t.id} = 1`),
    check(
      "definicoes_precos_validos",
      sql`coalesce(${t.precoBaseCent}, 0) >= 0 and coalesce(${t.precoFimDeSemanaCent}, 0) >= 0 and coalesce(${t.limpezaCent}, 0) >= 0`,
    ),
    check("definicoes_horas", sql`${t.horaEntrada} ~ '^[0-2][0-9]:[0-5][0-9]$' and ${t.horaSaida} ~ '^[0-2][0-9]:[0-5][0-9]$'`),
    check(
      "definicoes_limites",
      sql`${t.estadiaMinima} >= 1 and ${t.antecedenciaDias} >= 0 and ${t.horizonteMeses} between 1 and 24 and ${t.reembolsoTotalDias} >= 0`,
    ),
  ],
);

/** Épocas: preço por noite e, opcionalmente, estadia mínima própria (aplicada pela data de entrada). */
export const epocas = pgTable(
  "epocas",
  {
    id: serial("id").primaryKey(),
    nome: text("nome").notNull(),
    /** Noites abrangidas, [primeira noite, dia a seguir à última noite). */
    periodo: daterange("periodo").notNull(),
    precoNoiteCent: integer("preco_noite_cent").notNull(),
    estadiaMinima: smallint("estadia_minima"),
    exemplo: boolean("exemplo").notNull().default(false),
  },
  (t) => [
    check("epocas_preco", sql`${t.precoNoiteCent} >= 0`),
    check("epocas_minimo", sql`${t.estadiaMinima} is null or ${t.estadiaMinima} >= 1`),
    check("epocas_periodo", sql`not isempty(${t.periodo})`),
  ],
);

/** Preço especial de uma noite (a de dia `dia`). Prevalece sobre época, fim-de-semana e base. */
export const precosDia = pgTable(
  "precos_dia",
  {
    dia: dia("dia").primaryKey(),
    precoCent: integer("preco_cent").notNull(),
    exemplo: boolean("exemplo").notNull().default(false),
  },
  (t) => [check("precos_dia_preco", sql`${t.precoCent} >= 0`)],
);

// --- Hóspedes e reservas -----------------------------------------------------

export const hospedes = pgTable("hospedes", {
  id: uuid("id").primaryKey().defaultRandom(),
  nome: text("nome").notNull(),
  email: text("email"),
  telemovel: text("telemovel"),
  pais: text("pais"),
  criadoEm: instante("criado_em").notNull().defaultNow(),
});

export const codigoReservaSeq = pgSequence("reservas_codigo_seq", { startWith: 1 });

/** Linha da discriminação do preço, gravada na reserva. */
export type LinhaPreco =
  | { tipo: "noites"; noites: number; precoNoiteCent: number; totalCent: number }
  | { tipo: "limpeza"; totalCent: number }
  | { tipo: "taxa_turistica"; totalCent: number };

/** Condições em vigor no momento da reserva (não mudam se as definições mudarem). */
export type CondicoesGravadas = {
  horaEntrada: string;
  horaSaida: string;
  reembolsoTotalDias: number;
  /** Instante (ISO, UTC) até ao qual o cancelamento tem reembolso total. */
  reembolsoTotalAte: string;
};

export const reservas = pgTable(
  "reservas",
  {
    id: uuid("id").primaryKey().defaultRandom(),
    codigo: text("codigo")
      .notNull()
      .unique()
      .default(sql`'C23-' || lpad(nextval('reservas_codigo_seq')::text, 4, '0')`),
    /** SHA-256 do token secreto da página da reserva (o token nunca é guardado). */
    tokenHash: text("token_hash").notNull().unique(),
    hospedeId: uuid("hospede_id").references(() => hospedes.id),
    entrada: dia("entrada").notNull(),
    saida: dia("saida").notNull(),
    hospedes: smallint("hospedes").notNull(),
    estado: estadoReserva("estado").notNull(),
    estadoPagamento: estadoPagamento("estado_pagamento").notNull().default("por_pagar"),
    /** Modalidade com que foi feita (null em reservas manuais e do Airbnb). */
    modalidade: modalidade("modalidade"),
    origem: origemReserva("origem").notNull(),
    idioma: idioma("idioma").notNull().default("pt"),
    /** Prazo em curso: resposta (pendente), pagamento online (em pagamento) ou pagamento (confirmada, por pagar). */
    prazo: instante("prazo"),
    totalCent: integer("total_cent"),
    linhasPreco: jsonb("linhas_preco").$type<LinhaPreco[]>(),
    condicoes: jsonb("condicoes").$type<CondicoesGravadas>(),
    mensagem: text("mensagem"),
    notas: text("notas"),
    numeroFactura: text("numero_factura"),
    /** Evita reservas em duplicado por duplo clique ou reenvio do formulário. */
    chaveIdempotencia: text("chave_idempotencia").unique(),
    criadaEm: instante("criada_em").notNull().defaultNow(),
    actualizadaEm: instante("actualizada_em").notNull().defaultNow(),
  },
  (t) => [
    check("reservas_datas", sql`${t.saida} > ${t.entrada}`),
    check("reservas_hospedes", sql`${t.hospedes} between 1 and 6`),
    check("reservas_total", sql`${t.totalCent} is null or ${t.totalCent} >= 0`),
    index("reservas_estado_prazo").on(t.estado, t.prazo),
    index("reservas_entrada").on(t.entrada),
  ],
);

/**
 * Eventos lidos do calendário do Airbnb (o iCal só traz disponibilidade: nome e valor completam-se à mão,
 * numa reserva de origem airbnb ligada a este evento). Uma leitura falhada nunca apaga eventos.
 */
export const eventosAirbnb = pgTable(
  "eventos_airbnb",
  {
    id: serial("id").primaryKey(),
    uid: text("uid").notNull().unique(),
    periodo: daterange("periodo").notNull(),
    /** reserva ("Reserved") ou bloqueio ("Not available") no Airbnb. */
    tipo: text("tipo").notNull(),
    /** activo; eco (reflexo do nosso calendário); conflito (choca com uma ocupação nossa); removido. */
    estado: text("estado").notNull().default("activo"),
    /** Reserva de origem airbnb com os dados completados à mão (nome, hóspedes, valor). */
    reservaId: uuid("reserva_id").references(() => reservas.id),
    /** O proprietário indicou que não é uma reserva (fica só como bloqueio). */
    marcadoBloqueio: boolean("marcado_bloqueio").notNull().default(false),
    vistoPrimeiro: instante("visto_primeiro").notNull().defaultNow(),
    vistoUltimo: instante("visto_ultimo").notNull().defaultNow(),
  },
  (t) => [check("eventos_airbnb_periodo", sql`not isempty(${t.periodo})`), index("eventos_airbnb_estado").on(t.estado)],
);

/** Registo de cada leitura do Airbnb (sucesso ou motivo da falha, sem dados pessoais). */
export const sincronizacoes = pgTable("sincronizacoes", {
  id: serial("id").primaryKey(),
  inicio: instante("inicio").notNull().defaultNow(),
  fim: instante("fim"),
  sucesso: boolean("sucesso").notNull().default(false),
  erro: text("erro"),
  eventos: integer("eventos"),
  novos: integer("novos"),
  removidos: integer("removidos"),
  conflitos: integer("conflitos"),
});

/** Bloqueios do proprietário (datas indisponíveis sem reserva). */
export const bloqueios = pgTable(
  "bloqueios",
  {
    id: serial("id").primaryKey(),
    entrada: dia("entrada").notNull(),
    saida: dia("saida").notNull(),
    motivo: text("motivo"),
    exemplo: boolean("exemplo").notNull().default(false),
    criadoEm: instante("criado_em").notNull().defaultNow(),
  },
  (t) => [check("bloqueios_datas", sql`${t.saida} > ${t.entrada}`)],
);

/**
 * Ocupações: tudo o que tira datas do calendário. A restrição de exclusão (migração 0002)
 * impede duas ocupações activas sobrepostas. Reservas recusadas, expiradas e canceladas
 * ficam com a ocupação inactiva (histórico), libertando as datas.
 */
export const ocupacoes = pgTable(
  "ocupacoes",
  {
    id: serial("id").primaryKey(),
    periodo: daterange("periodo").notNull(),
    tipo: tipoOcupacao("tipo").notNull(),
    reservaId: uuid("reserva_id").references(() => reservas.id),
    bloqueioId: integer("bloqueio_id").references(() => bloqueios.id, { onDelete: "cascade" }),
    eventoAirbnbId: integer("evento_airbnb_id").references(() => eventosAirbnb.id, { onDelete: "cascade" }),
    activa: boolean("activa").notNull().default(true),
    criadaEm: instante("criada_em").notNull().defaultNow(),
  },
  (t) => [
    check("ocupacoes_periodo", sql`not isempty(${t.periodo})`),
    check(
      "ocupacoes_origem",
      sql`(${t.tipo} = 'reserva' and ${t.reservaId} is not null) or (${t.tipo} = 'bloqueio' and ${t.bloqueioId} is not null) or (${t.tipo} = 'airbnb' and ${t.eventoAirbnbId} is not null)`,
    ),
    index("ocupacoes_reserva").on(t.reservaId),
  ],
);

/** Pagamentos registados (v1: marcados à mão; v2: também confirmados pelo prestador). */
export const pagamentos = pgTable(
  "pagamentos",
  {
    id: serial("id").primaryKey(),
    reservaId: uuid("reserva_id")
      .notNull()
      .references(() => reservas.id),
    /** Negativo num reembolso. */
    valorCent: integer("valor_cent").notNull(),
    meio: text("meio").notNull(),
    referencia: text("referencia"),
    recebidoEm: instante("recebido_em").notNull().defaultNow(),
    criadoEm: instante("criado_em").notNull().defaultNow(),
  },
  (t) => [index("pagamentos_reserva").on(t.reservaId)],
);

export const estadoEmail = pgEnum("estado_email", ["pendente", "enviado", "falhado"]);

/**
 * Emails a enviar e enviados. Gravados na mesma transacção que os provoca e enviados a seguir.
 * (reserva, tipo) é único: o mesmo email nunca sai duas vezes para a mesma reserva.
 */
export const emails = pgTable(
  "emails",
  {
    id: serial("id").primaryKey(),
    reservaId: uuid("reserva_id").references(() => reservas.id),
    tipo: text("tipo").notNull(),
    destinatario: text("destinatario").notNull(),
    idioma: idioma("idioma").notNull(),
    estado: estadoEmail("estado").notNull().default("pendente"),
    tentativas: smallint("tentativas").notNull().default(0),
    /** Motivo da última falha (sem dados pessoais). */
    erro: text("erro"),
    /** Identificador no prestador (Resend) ou nome do ficheiro em desenvolvimento. */
    referencia: text("referencia"),
    criadoEm: instante("criado_em").notNull().defaultNow(),
    enviadoEm: instante("enviado_em"),
  },
  (t) => [uniqueIndex("emails_reserva_tipo").on(t.reservaId, t.tipo), index("emails_estado").on(t.estado)],
);

/**
 * Check-in online (boletins de alojamento para o SIBA). Os dados dos hóspedes ficam cifrados na aplicação
 * (AES-256-GCM, chave SIBA_CHAVE fora da base de dados e das cópias) e são apagados automaticamente:
 * `dados` passa a null e fica `apagadoEm`. Hóspedes portugueses não fazem boletim (só se conta quantos são).
 */
export const checkins = pgTable("checkins", {
  reservaId: uuid("reserva_id")
    .primaryKey()
    .references(() => reservas.id, { onDelete: "cascade" }),
  /** JSON cifrado com os hóspedes; null depois de apagado. */
  dados: text("dados"),
  estrangeiros: smallint("estrangeiros").notNull().default(0),
  portugueses: smallint("portugueses").notNull().default(0),
  preenchidoEm: instante("preenchido_em").notNull(),
  entradaComunicadaEm: instante("entrada_comunicada_em"),
  saidaComunicadaEm: instante("saida_comunicada_em"),
  apagadoEm: instante("apagado_em"),
});

/** Histórico de cada reserva (e de acções gerais), mostrado na ficha. Sem dados pessoais no detalhe. */
export const historico = pgTable(
  "historico",
  {
    id: bigserial("id", { mode: "number" }).primaryKey(),
    reservaId: uuid("reserva_id").references(() => reservas.id),
    quando: instante("quando").notNull().defaultNow(),
    evento: text("evento").notNull(),
    detalhe: jsonb("detalhe").$type<Record<string, unknown>>(),
  },
  (t) => [index("historico_reserva").on(t.reservaId, t.quando)],
);

// --- Acesso ao painel (Better Auth; nomes dos campos exigidos pela biblioteca) ------------------

export const utilizadores = pgTable("utilizadores", {
  id: text("id").primaryKey(),
  name: text("nome").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verificado").notNull().default(false),
  image: text("imagem"),
  twoFactorEnabled: boolean("dois_factores_activo").default(false),
  /** proprietario: tudo; limpeza (v2): só tarefas de limpeza, sem valores nem dados pessoais. */
  perfil: text("perfil").default("proprietario"),
  createdAt: instante("criado_em").notNull().defaultNow(),
  updatedAt: instante("actualizado_em").notNull().defaultNow(),
});

export const sessoes = pgTable(
  "sessoes",
  {
    id: text("id").primaryKey(),
    token: text("token").notNull().unique(),
    userId: text("utilizador_id")
      .notNull()
      .references(() => utilizadores.id, { onDelete: "cascade" }),
    expiresAt: instante("expira_em").notNull(),
    ipAddress: text("ip"),
    userAgent: text("navegador"),
    createdAt: instante("criada_em").notNull().defaultNow(),
    updatedAt: instante("actualizada_em").notNull().defaultNow(),
  },
  (t) => [index("sessoes_utilizador").on(t.userId)],
);

/** Credenciais (palavra-passe com hash). */
export const contas = pgTable(
  "contas",
  {
    id: text("id").primaryKey(),
    accountId: text("conta_id").notNull(),
    providerId: text("fornecedor").notNull(),
    userId: text("utilizador_id")
      .notNull()
      .references(() => utilizadores.id, { onDelete: "cascade" }),
    accessToken: text("access_token"),
    refreshToken: text("refresh_token"),
    idToken: text("id_token"),
    accessTokenExpiresAt: instante("access_token_expira_em"),
    refreshTokenExpiresAt: instante("refresh_token_expira_em"),
    scope: text("ambito"),
    password: text("palavra_passe"),
    createdAt: instante("criada_em").notNull().defaultNow(),
    updatedAt: instante("actualizada_em").notNull().defaultNow(),
  },
  (t) => [index("contas_utilizador").on(t.userId)],
);

export const verificacoes = pgTable(
  "verificacoes",
  {
    id: text("id").primaryKey(),
    identifier: text("identificador").notNull(),
    value: text("valor").notNull(),
    expiresAt: instante("expira_em").notNull(),
    createdAt: instante("criada_em").notNull().defaultNow(),
    updatedAt: instante("actualizada_em").notNull().defaultNow(),
  },
  (t) => [index("verificacoes_identificador").on(t.identifier)],
);

/** Segundo factor (TOTP) e códigos de recuperação, cifrados pela biblioteca. */
export const doisFactores = pgTable(
  "dois_factores",
  {
    id: text("id").primaryKey(),
    secret: text("segredo").notNull(),
    backupCodes: text("codigos_recuperacao").notNull(),
    userId: text("utilizador_id")
      .notNull()
      .references(() => utilizadores.id, { onDelete: "cascade" }),
    verified: boolean("verificado").default(true),
    failedVerificationCount: integer("tentativas_falhadas").default(0),
    lockedUntil: instante("bloqueado_ate"),
  },
  (t) => [index("dois_factores_utilizador").on(t.userId), index("dois_factores_segredo").on(t.secret)],
);

// --- Avaliações reais (com origem). A secção do site só aparece quando há pelo menos uma visível. ---

export const avaliacoes = pgTable("avaliacoes", {
  id: serial("id").primaryKey(),
  autor: text("autor").notNull(),
  texto: text("texto").notNull(),
  /** airbnb, google, directa, outra */
  origem: text("origem").notNull(),
  dia: dia("dia").notNull(),
  idioma: idioma("idioma").notNull().default("pt"),
  visivel: boolean("visivel").notNull().default(true),
  criadaEm: instante("criada_em").notNull().defaultNow(),
});
