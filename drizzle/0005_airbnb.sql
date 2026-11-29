CREATE TABLE "eventos_airbnb" (
	"id" serial PRIMARY KEY NOT NULL,
	"uid" text NOT NULL,
	"periodo" daterange NOT NULL,
	"tipo" text NOT NULL,
	"estado" text DEFAULT 'activo' NOT NULL,
	"reserva_id" uuid,
	"marcado_bloqueio" boolean DEFAULT false NOT NULL,
	"visto_primeiro" timestamp with time zone DEFAULT now() NOT NULL,
	"visto_ultimo" timestamp with time zone DEFAULT now() NOT NULL,
	CONSTRAINT "eventos_airbnb_uid_unique" UNIQUE("uid"),
	CONSTRAINT "eventos_airbnb_periodo" CHECK (not isempty("eventos_airbnb"."periodo"))
);
--> statement-breakpoint
CREATE TABLE "sincronizacoes" (
	"id" serial PRIMARY KEY NOT NULL,
	"inicio" timestamp with time zone DEFAULT now() NOT NULL,
	"fim" timestamp with time zone,
	"sucesso" boolean DEFAULT false NOT NULL,
	"erro" text,
	"eventos" integer,
	"novos" integer,
	"removidos" integer,
	"conflitos" integer
);
--> statement-breakpoint
ALTER TABLE "ocupacoes" DROP CONSTRAINT "ocupacoes_origem";--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "airbnb_ical_url" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "ical_segredo" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "airbnb_lido_em" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "airbnb_intervalo_min" smallint DEFAULT 15 NOT NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "airbnb_atraso_min" smallint DEFAULT 60 NOT NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "aviso_prazo_pedido_min" integer DEFAULT 120 NOT NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "aviso_prazo_pagamento_min" integer DEFAULT 360 NOT NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "lembrete_chegada_dias" smallint DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "agradecimento_dias" smallint DEFAULT 1 NOT NULL;--> statement-breakpoint
ALTER TABLE "ocupacoes" ADD COLUMN "evento_airbnb_id" integer;--> statement-breakpoint
ALTER TABLE "eventos_airbnb" ADD CONSTRAINT "eventos_airbnb_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "eventos_airbnb_estado" ON "eventos_airbnb" USING btree ("estado");--> statement-breakpoint
ALTER TABLE "ocupacoes" ADD CONSTRAINT "ocupacoes_evento_airbnb_id_eventos_airbnb_id_fk" FOREIGN KEY ("evento_airbnb_id") REFERENCES "public"."eventos_airbnb"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "ocupacoes" ADD CONSTRAINT "ocupacoes_origem" CHECK (("ocupacoes"."tipo" = 'reserva' and "ocupacoes"."reserva_id" is not null) or ("ocupacoes"."tipo" = 'bloqueio' and "ocupacoes"."bloqueio_id" is not null) or ("ocupacoes"."tipo" = 'airbnb' and "ocupacoes"."evento_airbnb_id" is not null));