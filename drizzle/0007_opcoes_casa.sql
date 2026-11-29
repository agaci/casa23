ALTER TABLE "definicoes" ALTER COLUMN "litigios_nome" SET DEFAULT 'CNIACC – Centro Nacional de Informação e Arbitragem de Conflitos de Consumo';--> statement-breakpoint
ALTER TABLE "definicoes" ALTER COLUMN "litigios_url" SET DEFAULT 'https://www.cniacc.pt';--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "titular_nome" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "titular_nif" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "titular_morada" text;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "distancia_praia" text DEFAULT '900 m';--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "distancia_mertola" text DEFAULT '18 km';--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "comodidades" jsonb DEFAULT '["cozinha","maquinas","cafe","wifi","ar","tv","estacionamento","carregamento","roupa"]'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "comodidades_outras" jsonb;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "regras" jsonb DEFAULT '{"animais":"nao","fumar":"nao","festas":null}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "regras_outras" jsonb;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "fotos_tom" jsonb DEFAULT '{"brilho":100,"contraste":105,"saturacao":95,"calor":8}'::jsonb NOT NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "conservar_contactos_anos" smallint DEFAULT 2 NOT NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "conservar_facturacao_anos" smallint DEFAULT 10 NOT NULL;--> statement-breakpoint
-- Manual: a linha existente recebe a entidade de litígios confirmada (só se ainda estiver vazia).
UPDATE "definicoes" SET "litigios_nome" = 'CNIACC – Centro Nacional de Informação e Arbitragem de Conflitos de Consumo', "litigios_url" = 'https://www.cniacc.pt' WHERE "litigios_nome" IS NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD CONSTRAINT "definicoes_conservacao" CHECK ("conservar_contactos_anos" >= 1 AND "conservar_facturacao_anos" >= "conservar_contactos_anos");
