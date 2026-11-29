-- Extensão necessária para a restrição de exclusão em `ocupacoes` (fase 2):
--   EXCLUDE USING gist (periodo WITH &&) WHERE (activa)
CREATE EXTENSION IF NOT EXISTS btree_gist;
