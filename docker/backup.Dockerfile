# Cópias de segurança da Casa 23: pg_dump diário, cifrado (AES-256, chave BACKUP_CHAVE), para /backups.
# Mesma versão do PostgreSQL da base de dados. Ver scripts/servidor/backup.sh e docs/07-publicacao.md.
FROM postgres:18.7-alpine
RUN apk add --no-cache openssl tzdata
COPY scripts/servidor/backup.sh /usr/local/bin/casa23-backup
RUN chmod 755 /usr/local/bin/casa23-backup
# Há uma cópia com menos de 26 horas.
HEALTHCHECK --interval=1h --timeout=10s --start-period=10m \
  CMD find /backups -maxdepth 1 -name 'casa23-*.dump.enc' -mmin -1560 | grep -q .
ENTRYPOINT ["/usr/local/bin/casa23-backup"]
CMD ["agendar"]
