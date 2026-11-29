#!/bin/sh
# Cópias de segurança da Casa 23 (corre no contentor casa23-backup; ver docker/backup.Dockerfile).
#
#   casa23-backup agendar           uma cópia por dia à hora BACKUP_HORA (e logo ao arrancar, se não houver
#                                   nenhuma das últimas 24 horas); apaga as com mais de BACKUP_DIAS dias
#   casa23-backup agora             uma cópia já (o publicar.sh faz uma antes de cada actualização)
#   casa23-backup testar [ficheiro] repõe numa base temporária, confirma que se lê, e apaga-a (teste mensal)
#   casa23-backup repor <ficheiro>  repõe por cima da base de dados (parar a app e o worker antes!)
#
# Ficheiros: /backups/casa23-AAAAMMDD-HHMMSS.dump.enc = pg_dump (formato custom) cifrado com
# openssl AES-256-CBC + PBKDF2, chave BACKUP_CHAVE. Sem a chave, as cópias não se lêem: guardá-la à parte.
# Os dados do check-in já vão cifrados com a SIBA_CHAVE, que não está nas cópias.

set -eu
set -o pipefail

DIR=/backups
: "${BACKUP_CHAVE:?falta BACKUP_CHAVE}"
BACKUP_DIAS="${BACKUP_DIAS:-30}"
BACKUP_HORA="${BACKUP_HORA:-04:15}"

registo() { echo "[casa23-backup] $(date '+%Y-%m-%d %H:%M:%S') $*"; }

cifrar() { openssl enc -aes-256-cbc -pbkdf2 -iter 200000 -salt -pass env:BACKUP_CHAVE; }
decifrar() { openssl enc -d -aes-256-cbc -pbkdf2 -iter 200000 -pass env:BACKUP_CHAVE -in "$1"; }

copia() {
  nome="casa23-$(date +%Y%m%d-%H%M%S).dump.enc"
  parcial="$DIR/.$nome.parcial"
  pg_dump -Fc --no-owner --no-privileges | cifrar > "$parcial"
  mv "$parcial" "$DIR/$nome"
  find "$DIR" -maxdepth 1 -name 'casa23-*.dump.enc' -mtime +"$BACKUP_DIAS" -delete
  registo "cópia $nome ($(du -h "$DIR/$nome" | cut -f1))"
}

mais_recente() { ls -1t "$DIR"/casa23-*.dump.enc 2>/dev/null | head -n 1; }

case "${1:-agendar}" in
  agora)
    copia
    ;;
  agendar)
    registo "agendado para as $BACKUP_HORA (Europe/Lisbon); guarda $BACKUP_DIAS dias em $DIR"
    if ! find "$DIR" -maxdepth 1 -name 'casa23-*.dump.enc' -mmin -1440 | grep -q .; then
      copia || registo "ERRO na cópia inicial"
    fi
    while true; do
      agora=$(date +%s)
      alvo=$(date -d "$(date +%Y-%m-%d) $BACKUP_HORA" +%s)
      [ "$alvo" -gt "$agora" ] || alvo=$((alvo + 86400))
      sleep $((alvo - agora))
      copia || registo "ERRO na cópia (tenta de novo amanhã)"
    done
    ;;
  testar)
    ficheiro="${2:-$(mais_recente)}"
    [ -n "$ficheiro" ] || { registo "não há cópias em $DIR"; exit 1; }
    teste="casa23_teste_$(date +%s)"
    registo "a testar $ficheiro na base temporária $teste"
    createdb "$teste"
    trap 'dropdb --if-exists "$teste"' EXIT
    decifrar "$ficheiro" | pg_restore --no-owner --no-privileges -d "$teste"
    reservas=$(psql -d "$teste" -tAc "select count(*) from reservas")
    registo "reposição OK: $reservas reservas"
    ;;
  repor)
    ficheiro="${2:?Uso: casa23-backup repor /backups/casa23-….dump.enc}"
    registo "a repor $ficheiro por cima da base $PGDATABASE"
    decifrar "$ficheiro" | pg_restore --clean --if-exists --no-owner --no-privileges -d "$PGDATABASE"
    registo "reposto. Arrancar de novo a app e o worker."
    ;;
  *)
    echo "Uso: casa23-backup agendar | agora | testar [ficheiro] | repor <ficheiro>" >&2
    exit 2
    ;;
esac
