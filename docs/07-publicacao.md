# Publicação no servidor

Servidor de casa: Windows 11 com WSL (Linux) e Docker, onde já correm os outros projectos. Repositório: https://github.com/agaci/casa23 (público: nunca lá pôr segredos nem as fotografias originais, que estão fora do Git).

## Como fica

```
navegador → Cloudflare (HTTPS) → túnel (contentor cloudflared) → casa23-app:3000
                                   rede Docker "yourbox-network" (já existe, partilhada)

casa23-app ─┬─ casa23-db       (PostgreSQL 18, volume casa23_db-data)
            ├─ casa23-worker   (tarefas de 5 em 5 minutos)
            └─ casa23-backup   (cópia diária cifrada para o NAS)
               rede interna "casa23_interna" (sem internet)
```

- A app não publica nenhuma porta no servidor: só se chega a ela pela Cloudflare. Não ocupa a 3000 nem a 3100 do servidor.
- A app tem duas redes: a sua rede interna (base de dados, worker, cópias) e a `yourbox-network` (túnel e saída para a internet: Resend, Airbnb).
- O IP real do visitante vem no cabeçalho `cf-connecting-ip` (limite de tentativas de login e de reservas).
- A rota interna das tarefas (`/api/tarefas`) responde 404 a tudo o que venha pela Cloudflare.

## 0. Verificar o servidor (só leitura)

Antes de instalar, confirmar o que já existe. Estes comandos não alteram nada:

```bash
docker version && docker compose version
docker network ls                              # tem de existir yourbox-network
docker ps --format 'table {{.Names}}\t{{.Image}}\t{{.Ports}}\t{{.Networks}}'
docker inspect cloudflared --format '{{.Config.Cmd}}'   # "tunnel run --token …" = túnel gerido no painel da Cloudflare
ls /opt                                        # onde estão os outros projectos
df -h && free -h                               # espaço e memória
ls /mnt                                        # o NAS está montado? (para BACKUP_DIR)
```

Se o nome do contentor do túnel for outro, `docker ps` mostra-o. Nada daqui é alterado pela Casa 23.

## 1. Primeira instalação

```bash
sudo mkdir -p /opt/casa23 && sudo chown "$USER:$USER" /opt/casa23
git clone https://github.com/agaci/casa23.git /opt/casa23
cd /opt/casa23
bash scripts/servidor/gerar-env.sh             # cria o .env com chaves novas
nano .env                                      # SITE_URL, RESEND_API_KEY, EMAIL_REMETENTE, BACKUP_DIR
```

No `.env`:
- `SITE_URL=https://casa23al.com` (já vem no modelo; sem barra no fim). É gravado na compilação: se mudar, voltar a publicar.
- `BACKUP_DIR`: pasta do NAS montada no WSL (ex.: `/mnt/nas/casa23`). Tem de existir.
- Copiar **SIBA_CHAVE** e **BACKUP_CHAVE** para um gestor de palavras-passe, fora do servidor. Sem a primeira, os dados do check-in não se lêem; sem a segunda, as cópias não se repõem.

Publicar:

```bash
bash scripts/servidor/publicar.sh --sem-pull
```

O script valida o `compose.yaml` e o `.env`, compila as imagens, corre as migrações, arranca tudo e espera pela app saudável. Só mexe nos contentores `casa23-*`.

Criar o proprietário (pede a palavra-passe, mínimo 12 caracteres):

```bash
docker compose run --rm -it migrate pnpm admin:criar <email> "<nome>"
```

No primeiro login, o painel pede para activar o segundo factor (aplicação de autenticação no telemóvel) e mostra os códigos de recuperação: guardá-los.

## 2. Cloudflare

1. **Domínio** `casa23al.com` no Cloudflare (DNS gerido lá).
2. **Túnel** (Zero Trust › Networks › Tunnels › o túnel existente › Public hostname › Add):
   - Hostname: `casa23al.com` (e `www.casa23al.com`, se se quiser, com redireccionamento para o principal);
   - Service: `HTTP` · `casa23-app:3000`.
   Isto acrescenta uma rota ao túnel existente; não mexe nas rotas dos outros projectos.
3. **Regras**: nada de "cache everything" nem desafios (captcha) em `/api/ical/*`: o Airbnb tem de ler o calendário sem obstáculos.
4. **Resend**: acrescentar o domínio no Resend e criar no Cloudflare os registos SPF e DKIM que ele indicar.

## 3. Depois de publicar

No painel (Definições):
- Dados da casa: RNAL (169017/AL), titular, email, WhatsApp, IBAN, MB WAY, morada, indicações de chegada.
- Preços e épocas.
- Sincronização com o Airbnb: colar a ligação de exportação do Airbnb; criar a ligação do calendário da Casa 23 e colá-la no Airbnb (agora já é https).
- Check-in e SIBA: modo de envio e dados da unidade.

Confirmar que não falta nada:

```bash
docker compose run --rm migrate pnpm marcadores --estrito
```

Vigilância de fora de casa: `https://casa23al.com/api/health` (ex.: UptimeRobot, gratuito) — responde `{"status":"ok"}`.

## 4. Actualizar

No PC: commit e push para o GitHub. No servidor:

```bash
cd /opt/casa23 && bash scripts/servidor/publicar.sh
```

Faz `git pull`, uma cópia da base de dados antes das migrações, compila e reinicia.

### Voltar atrás

```bash
git log --oneline -5                     # escolher a versão anterior
git checkout <versão> && bash scripts/servidor/publicar.sh --sem-pull
```

Se a versão nova tiver mudado a base de dados (migração), repor também a cópia feita antes (secção 5) — com a app e o worker parados.

## 5. Cópias de segurança

- Todos os dias às `BACKUP_HORA` (04:15), em `BACKUP_DIR`: `casa23-AAAAMMDD-HHMMSS.dump.enc` (cifrado com `BACKUP_CHAVE`). Guarda `BACKUP_DIAS` (30) dias.
- Ver as últimas: `ls -lh "$BACKUP_DIR"` · registo: `docker compose logs backup`.
- Cópia agora: `docker compose run --rm --no-deps backup agora`.
- **Teste de reposição mensal** (numa base temporária, não toca na verdadeira):
  `docker compose run --rm --no-deps backup testar`
- Repor de verdade:
  ```bash
  docker compose stop app worker
  docker compose run --rm --no-deps backup repor /backups/casa23-….dump.enc
  docker compose start app worker
  ```
- Recomendado: uma segunda cópia fora de casa (ex.: sincronizar a pasta do NAS com um serviço na nuvem). As cópias já vão cifradas.

## 6. Comandos úteis

```bash
docker compose ps                         # estado
docker compose logs -f app                # registo da app (sem dados pessoais)
docker compose logs --tail=50 worker      # tarefas de 5 em 5 minutos
docker compose restart app                # reiniciar só a app
docker compose run --rm -it migrate pnpm admin:repor-2fa <email>   # telemóvel perdido, sem códigos
```

## 7. Quando falha

- **Servidor, electricidade ou internet em baixo**: o site fica indisponível e o Airbnb deixa de receber o calendário (continua a mostrar o último que leu). Quando volta, os contentores arrancam sozinhos (`restart: unless-stopped`); o WSL e o Docker têm de arrancar com o Windows. Entretanto, bloquear à mão no Airbnb as reservas feitas no site que ele ainda não tenha.
- **A app não arranca**: `docker compose logs --tail=100 migrate app`.
- **502 / erro da Cloudflare**: `docker compose ps` (casa23-app tem de estar `healthy`) e `docker network inspect yourbox-network` (o cloudflared e a casa23-app têm de lá estar).
