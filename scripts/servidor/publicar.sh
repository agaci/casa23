#!/usr/bin/env bash
# Publica (ou actualiza) a Casa 23 no servidor. Ver docs/07-publicacao.md.
#   ./scripts/servidor/publicar.sh            git pull, cópia da base de dados, build, arranque
#   ./scripts/servidor/publicar.sh --sem-pull usa o código que já está na pasta
#
# Só mexe nos contentores casa23-*. Não altera a rede yourbox-network, o cloudflared, o nginx
# nem os outros projectos.

set -euo pipefail
cd "$(dirname "$0")/../.."

ok()   { echo -e "\033[0;32m[casa23]\033[0m $*"; }
erro() { echo -e "\033[0;31m[casa23]\033[0m $*" >&2; exit 1; }

command -v docker >/dev/null || erro "Docker não encontrado."
[ -f .env ] || erro "Falta o .env (./scripts/servidor/gerar-env.sh; ver docs/07-publicacao.md)."
grep -q "DOMINIO" .env && erro "O .env ainda tem DOMINIO por preencher."
docker network inspect yourbox-network >/dev/null 2>&1 || erro "Não existe a rede Docker yourbox-network."
dir_copias=$(grep -E '^BACKUP_DIR=' .env | cut -d= -f2- || true)
if [ -z "$dir_copias" ]; then
  mkdir -p copias
  echo -e "\033[1;33m[casa23]\033[0m Sem BACKUP_DIR: as cópias ficam em $(pwd)/copias, no disco do servidor. Passar para o NAS quando possível."
else
  [ -d "$dir_copias" ] || erro "BACKUP_DIR ($dir_copias) não existe: montar o NAS primeiro (ou deixar BACKUP_DIR vazio)."
fi

docker compose config --quiet || erro "compose.yaml ou .env inválidos (ver a mensagem acima)."

if [ "${1:-}" != "--sem-pull" ]; then
  ok "A actualizar o código (git pull)…"
  git pull --ff-only
fi
ok "Versão: $(git log -1 --format='%h %s')"

# Cópia da base de dados antes das migrações (só se já estiver a correr).
if docker compose ps --status running --services 2>/dev/null | grep -qx db; then
  ok "Cópia da base de dados antes de actualizar…"
  docker compose run --rm --no-deps backup agora
fi

# Imagens base guardadas no servidor antes de compilar. Com o Docker Desktop, cada descarga pede as
# credenciais ao Windows e essa ligação falha às vezes ("error getting credentials"): tentar de novo.
for imagem in node:24-alpine postgres:18.7-alpine; do
  docker image inspect "$imagem" >/dev/null 2>&1 && continue
  for tentativa in 1 2 3 4 5 6; do
    ok "A descarregar $imagem (tentativa $tentativa)…"
    docker pull -q "$imagem" && break
    [ "$tentativa" = 6 ] && erro "Não foi possível descarregar $imagem. Ver docs/07-publicacao.md (Quando falha)."
    sleep $((tentativa * 5))
  done
done

ok "A compilar as imagens…"
docker compose build

ok "A arrancar (migrações primeiro)…"
docker compose up -d --remove-orphans

ok "À espera da app…"
for _ in $(seq 1 36); do
  estado=$(docker inspect -f '{{.State.Health.Status}}' casa23-app 2>/dev/null || echo "?")
  [ "$estado" = "healthy" ] && break
  sleep 5
done
[ "$estado" = "healthy" ] || { docker compose logs --tail=50 migrate app; erro "A app não ficou saudável ($estado)."; }

docker compose ps
ok "Saúde: $(docker compose exec -T app wget -qO- http://127.0.0.1:3000/api/health)"
ok "Publicado."
