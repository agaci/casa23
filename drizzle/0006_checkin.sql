CREATE TABLE "checkins" (
	"reserva_id" uuid PRIMARY KEY NOT NULL,
	"dados" text,
	"estrangeiros" smallint DEFAULT 0 NOT NULL,
	"portugueses" smallint DEFAULT 0 NOT NULL,
	"preenchido_em" timestamp with time zone NOT NULL,
	"entrada_comunicada_em" timestamp with time zone,
	"saida_comunicada_em" timestamp with time zone,
	"apagado_em" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "siba_unidade" jsonb;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "siba_modo" text DEFAULT 'ambos' NOT NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "siba_numero_ficheiro" integer DEFAULT 0 NOT NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "feriado_municipal" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "siba_apagar_dias" smallint DEFAULT 7 NOT NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "siba_apagar_sem_comunicar_dias" smallint DEFAULT 30 NOT NULL;--> statement-breakpoint
ALTER TABLE "checkins" ADD CONSTRAINT "checkins_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "definicoes" ADD CONSTRAINT "definicoes_siba_modo" CHECK (siba_modo in ('portal', 'ficheiro', 'ambos'));--> statement-breakpoint
ALTER TABLE "definicoes" ADD CONSTRAINT "definicoes_feriado_municipal" CHECK (feriado_municipal is null or feriado_municipal ~ '^(0[1-9]|1[0-2])-(0[1-9]|[12][0-9]|3[01])$');--> statement-breakpoint
ALTER TABLE "checkins" ADD CONSTRAINT "checkins_contagens" CHECK (estrangeiros >= 0 and portugueses >= 0 and estrangeiros + portugueses between 1 and 6);
