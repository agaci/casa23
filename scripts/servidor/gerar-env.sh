#!/usr/bin/env bash
# Cria o .env do servidor a partir de .env.producao.example, com as chaves geradas aqui.
# Não toca num .env que já exista (as chaves nunca devem mudar depois de publicar).
#   ./scripts/servidor/gerar-env.sh

set -euo pipefail
cd "$(dirname "$0")/../.."

if [ -f .env ]; then
  echo "Já existe um .env: não foi alterado (as chaves não podem mudar depois de publicar)."
  exit 1
fi
command -v openssl >/dev/null || { echo "Falta o openssl (sudo apt install openssl)."; exit 1; }

aleatorio() { openssl rand -base64 64 | tr -d '\n/+=' | cut -c1-"$1"; }
# 32 bytes em base64url (43 caracteres), o formato da SIBA_CHAVE.
chave32() { openssl rand -base64 32 | tr '+/' '-_' | tr -d '=\n'; }

umask 077
sed \
  -e "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(aleatorio 32)|" \
  -e "s|^SEGREDO_TOKENS=.*|SEGREDO_TOKENS=$(aleatorio 48)|" \
  -e "s|^BETTER_AUTH_SECRET=.*|BETTER_AUTH_SECRET=$(aleatorio 48)|" \
  -e "s|^TAREFAS_SEGREDO=.*|TAREFAS_SEGREDO=$(aleatorio 48)|" \
  -e "s|^SIBA_CHAVE=.*|SIBA_CHAVE=$(chave32)|" \
  -e "s|^BACKUP_CHAVE=.*|BACKUP_CHAVE=$(aleatorio 48)|" \
  .env.producao.example > .env

echo ".env criado (só o dono o pode ler). Falta preencher à mão:"
grep -nE "DOMINIO|^RESEND_API_KEY=$" .env || true
echo "(BACKUP_DIR vazio: as cópias ficam na pasta copias/ do projecto até o NAS estar montado.)"
echo
echo "IMPORTANTE: copiar SIBA_CHAVE e BACKUP_CHAVE para um gestor de palavras-passe, fora deste servidor."
