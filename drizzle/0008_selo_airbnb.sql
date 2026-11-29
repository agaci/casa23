ALTER TABLE "definicoes" ALTER COLUMN "comodidades" SET DEFAULT '["entrada","cozinha","maquinas","cafe","boasVindas","wifi","ar","tv","estacionamento","carregamento","roupa"]'::jsonb;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "airbnb_nota" smallint;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "airbnb_avaliacoes" smallint;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "airbnb_favorito" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "airbnb_top5" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "definicoes" ADD COLUMN "airbnb_superhost" boolean DEFAULT false NOT NULL;--> statement-breakpoint
-- Manual: classificação no Airbnb confirmada pelo proprietário a 2026-11-29 (5,0 em 23 avaliações, Favorito
-- dos hóspedes, entre os 5% melhores, anfitriã Superhost). Muda-se no painel (Definições › Avaliações).
UPDATE "definicoes" SET "airbnb_nota" = 50, "airbnb_avaliacoes" = 23, "airbnb_favorito" = true, "airbnb_top5" = true, "airbnb_superhost" = true WHERE "airbnb_nota" IS NULL;--> statement-breakpoint
-- Manual: comodidades novas (entrada autónoma, boas-vindas) acrescentadas à linha existente.
UPDATE "definicoes" SET "comodidades" = '["entrada"]'::jsonb || "comodidades" WHERE NOT "comodidades" ? 'entrada';--> statement-breakpoint
UPDATE "definicoes" SET "comodidades" = "comodidades" || '["boasVindas"]'::jsonb WHERE NOT "comodidades" ? 'boasVindas';--> statement-breakpoint
ALTER TABLE "definicoes" ADD CONSTRAINT "definicoes_selo_airbnb" CHECK (("airbnb_nota" IS NULL OR "airbnb_nota" BETWEEN 10 AND 50) AND ("airbnb_avaliacoes" IS NULL OR "airbnb_avaliacoes" >= 0));
