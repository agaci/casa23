CREATE TYPE "public"."estado_pagamento" AS ENUM('por_pagar', 'pago', 'reembolso_parcial', 'reembolsado');--> statement-breakpoint
CREATE TYPE "public"."estado_reserva" AS ENUM('pendente', 'em_pagamento', 'confirmada', 'concluida', 'recusada', 'expirada', 'cancelada');--> statement-breakpoint
CREATE TYPE "public"."idioma" AS ENUM('pt', 'en', 'es');--> statement-breakpoint
CREATE TYPE "public"."modalidade" AS ENUM('A', 'B', 'C');--> statement-breakpoint
CREATE TYPE "public"."origem_reserva" AS ENUM('site', 'manual', 'airbnb');--> statement-breakpoint
CREATE TYPE "public"."tipo_ocupacao" AS ENUM('reserva', 'bloqueio', 'airbnb');--> statement-breakpoint
CREATE SEQUENCE "public"."reservas_codigo_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 9223372036854775807 START WITH 1 CACHE 1;--> statement-breakpoint
CREATE TABLE "bloqueios" (
	"id" serial PRIMARY KEY NOT NULL,
	"entrada" date NOT NULL,
	"saida" date NOT NULL,
	"motivo" text,
	"exemplo" boolean DEFAULT false NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "bloqueios_datas" CHECK ("bloqueios"."saida" > "bloqueios"."entrada")
);
--> statement-breakpoint
CREATE TABLE "definicoes" (
	"id" smallint PRIMARY KEY DEFAULT 1 NOT NULL,
	"modalidade" "modalidade" DEFAULT 'A' NOT NULL,
	"prazo_resposta_min" integer DEFAULT 1440 NOT NULL,
	"prazo_pagamento_online_min" integer DEFAULT 30 NOT NULL,
	"prazo_pagamento_min" integer DEFAULT 2880 NOT NULL,
	"cancelamento_automatico" boolean DEFAULT false NOT NULL,
	"hora_entrada" text DEFAULT '16:00' NOT NULL,
	"hora_saida" text DEFAULT '11:00' NOT NULL,
	"estadia_minima" smallint DEFAULT 2 NOT NULL,
	"antecedencia_dias" smallint DEFAULT 1 NOT NULL,
	"horizonte_meses" smallint DEFAULT 12 NOT NULL,
	"reembolso_total_dias" smallint DEFAULT 7 NOT NULL,
	"preco_base_cent" integer,
	"preco_fim_de_semana_cent" integer,
	"limpeza_cent" integer,
	"taxa_turistica_activa" boolean DEFAULT false NOT NULL,
	"exemplo" boolean DEFAULT false NOT NULL,
	"actualizado_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "definicoes_uma_linha" CHECK ("definicoes"."id" = 1),
	CONSTRAINT "definicoes_precos_validos" CHECK (coalesce("definicoes"."preco_base_cent", 0) >= 0 and coalesce("definicoes"."preco_fim_de_semana_cent", 0) >= 0 and coalesce("definicoes"."limpeza_cent", 0) >= 0),
	CONSTRAINT "definicoes_horas" CHECK ("definicoes"."hora_entrada" ~ '^[0-2][0-9]:[0-5][0-9]$' and "definicoes"."hora_saida" ~ '^[0-2][0-9]:[0-5][0-9]$'),
	CONSTRAINT "definicoes_limites" CHECK ("definicoes"."estadia_minima" >= 1 and "definicoes"."antecedencia_dias" >= 0 and "definicoes"."horizonte_meses" between 1 and 24 and "definicoes"."reembolso_total_dias" >= 0)
);
--> statement-breakpoint
CREATE TABLE "epocas" (
	"id" serial PRIMARY KEY NOT NULL,
	"nome" text NOT NULL,
	"periodo" daterange NOT NULL,
	"preco_noite_cent" integer NOT NULL,
	"estadia_minima" smallint,
	"exemplo" boolean DEFAULT false NOT NULL,
	CONSTRAINT "epocas_preco" CHECK ("epocas"."preco_noite_cent" >= 0),
	CONSTRAINT "epocas_minimo" CHECK ("epocas"."estadia_minima" is null or "epocas"."estadia_minima" >= 1),
	CONSTRAINT "epocas_periodo" CHECK (not isempty("epocas"."periodo"))
);
--> statement-breakpoint
CREATE TABLE "historico" (
	"id" bigserial PRIMARY KEY NOT NULL,
	"reserva_id" uuid,
	"quando" timestamp with time zone DEFAULT now() NOT NULL,
	"evento" text NOT NULL,
	"detalhe" jsonb
);
--> statement-breakpoint
CREATE TABLE "hospedes" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"nome" text NOT NULL,
	"email" text,
	"telemovel" text,
	"pais" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "ocupacoes" (
	"id" serial PRIMARY KEY NOT NULL,
	"periodo" daterange NOT NULL,
	"tipo" "tipo_ocupacao" NOT NULL,
	"reserva_id" uuid,
	"bloqueio_id" integer,
	"activa" boolean DEFAULT true NOT NULL,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "ocupacoes_periodo" CHECK (not isempty("ocupacoes"."periodo")),
	CONSTRAINT "ocupacoes_origem" CHECK (("ocupacoes"."tipo" = 'reserva' and "ocupacoes"."reserva_id" is not null) or ("ocupacoes"."tipo" = 'bloqueio' and "ocupacoes"."bloqueio_id" is not null) or "ocupacoes"."tipo" = 'airbnb')
);
--> statement-breakpoint
CREATE TABLE "pagamentos" (
	"id" serial PRIMARY KEY NOT NULL,
	"reserva_id" uuid NOT NULL,
	"valor_cent" integer NOT NULL,
	"meio" text NOT NULL,
	"referencia" text,
	"recebido_em" timestamp with time zone DEFAULT now() NOT NULL,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL
);
--> statement-breakpoint
CREATE TABLE "precos_dia" (
	"dia" date PRIMARY KEY NOT NULL,
	"preco_cent" integer NOT NULL,
	"exemplo" boolean DEFAULT false NOT NULL,
	CONSTRAINT "precos_dia_preco" CHECK ("precos_dia"."preco_cent" >= 0)
);
--> statement-breakpoint
CREATE TABLE "reservas" (
	"id" uuid PRIMARY KEY DEFAULT gen_random_uuid() NOT NULL,
	"codigo" text DEFAULT 'C23-' || lpad(nextval('reservas_codigo_seq')::text, 4, '0') NOT NULL,
	"token_hash" text NOT NULL,
	"hospede_id" uuid,
	"entrada" date NOT NULL,
	"saida" date NOT NULL,
	"hospedes" smallint NOT NULL,
	"estado" "estado_reserva" NOT NULL,
	"estado_pagamento" "estado_pagamento" DEFAULT 'por_pagar' NOT NULL,
	"modalidade" "modalidade",
	"origem" "origem_reserva" NOT NULL,
	"idioma" "idioma" DEFAULT 'pt' NOT NULL,
	"prazo" timestamp with time zone,
	"total_cent" integer,
	"linhas_preco" jsonb,
	"condicoes" jsonb,
	"mensagem" text,
	"notas" text,
	"numero_factura" text,
	"chave_idempotencia" text,
	"criada_em" timestamp with time zone DEFAULT now() NOT NULL,
	"actualizada_em" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "reservas_codigo_unique" UNIQUE("codigo"),
	CONSTRAINT "reservas_token_hash_unique" UNIQUE("token_hash"),
	CONSTRAINT "reservas_chave_idempotencia_unique" UNIQUE("chave_idempotencia"),
	CONSTRAINT "reservas_datas" CHECK ("reservas"."saida" > "reservas"."entrada"),
	CONSTRAINT "reservas_hospedes" CHECK ("reservas"."hospedes" between 1 and 6),
	CONSTRAINT "reservas_total" CHECK ("reservas"."total_cent" is null or "reservas"."total_cent" >= 0)
);
--> statement-breakpoint
ALTER TABLE "historico" ADD CONSTRAINT "historico_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ocupacoes" ADD CONSTRAINT "ocupacoes_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ocupacoes" ADD CONSTRAINT "ocupacoes_bloqueio_id_bloqueios_id_fk" FOREIGN KEY ("bloqueio_id") REFERENCES "public"."bloqueios"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "pagamentos" ADD CONSTRAINT "pagamentos_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "reservas" ADD CONSTRAINT "reservas_hospede_id_hospedes_id_fk" FOREIGN KEY ("hospede_id") REFERENCES "public"."hospedes"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "historico_reserva" ON "historico" USING btree ("reserva_id","quando");--> statement-breakpoint
CREATE INDEX "ocupacoes_reserva" ON "ocupacoes" USING btree ("reserva_id");--> statement-breakpoint
CREATE INDEX "pagamentos_reserva" ON "pagamentos" USING btree ("reserva_id");--> statement-breakpoint
CREATE INDEX "reservas_estado_prazo" ON "reservas" USING btree ("estado","prazo");--> statement-breakpoint
CREATE INDEX "reservas_entrada" ON "reservas" USING btree ("entrada");