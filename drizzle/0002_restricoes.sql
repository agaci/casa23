-- Regras que vivem na base de dados (o Drizzle não gera restrições de exclusão).
-- Precisam da extensão btree_gist (migração 0000).

-- Duas ocupações activas nunca se sobrepõem. Períodos [entrada, saída): o dia de saída de uma
-- estadia pode ser o dia de entrada da seguinte.
ALTER TABLE "ocupacoes"
  ADD CONSTRAINT "ocupacoes_sem_sobreposicao"
  EXCLUDE USING gist ("periodo" WITH &&) WHERE ("activa");
--> statement-breakpoint

-- Épocas não se sobrepõem: cada noite tem no máximo uma época.
ALTER TABLE "epocas"
  ADD CONSTRAINT "epocas_sem_sobreposicao"
  EXCLUDE USING gist ("periodo" WITH &&);
--> statement-breakpoint

-- A linha única das definições, com os valores propostos (p). Preços vazios: sem preços, não há reservas.
INSERT INTO "definicoes" ("id") VALUES (1) ON CONFLICT DO NOTHING;
