CREATE TYPE "public"."estado_email" AS ENUM('pendente', 'enviado', 'falhado');--> statement-breakpoint
CREATE TABLE "emails" (
	"id" serial PRIMARY KEY NOT NULL,
	"reserva_id" uuid,
	"tipo" text NOT NULL,
	"destinatario" text NOT NULL,
	"idioma" "idioma" NOT NULL,
	"estado" "estado_email" DEFAULT 'pendente' NOT NULL,
	"tentativas" smallint DEFAULT 0 NOT NULL,
	"erro" text,
	"referencia" text,
	"criado_em" timestamp with time zone DEFAULT now() NOT NULL,
	"enviado_em" timestamp with time zone
);
--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "email_proprietario" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "whatsapp" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "iban" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "mbway" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "morada" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "indicacoes_chegada" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "morada_mapa_url" text;--> statement-breakpoint
ALTER TABLE "emails" ADD CONSTRAINT "emails_reserva_id_reservas_id_fk" FOREIGN KEY ("reserva_id") REFERENCES "public"."reservas"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
CREATE UNIQUE INDEX "emails_reserva_tipo" ON "emails" USING btree ("reserva_id","tipo");--> statement-breakpoint
CREATE INDEX "emails_estado" ON "emails" USING btree ("estado");