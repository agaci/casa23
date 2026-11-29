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

### Encontrado em 2026-11-29
- Ubuntu 24.04 no WSL2, 8 núcleos, 7,6 GB de memória (2,9 GB livres; já usa 1 GB de swap). Docker 29.2 (Docker Desktop) e Compose v5.0.2. git, openssl e curl instalados.
- Rede `yourbox-network` existe (cloudflared, nginx-proxy-manager, sos-yourbox, …). Nenhum contentor `casa23-*` nem rede `casa23_*`: sem conflitos de nomes. A Casa 23 não usa portas do servidor (ocupadas: 80, 81, 443, 3000–3010, 8080, 9000).
- Túnel `cloudflared` gerido no painel da Cloudflare (corre `tunnel run` sem ficheiro de configuração): as rotas acrescentam-se em Zero Trust › Networks › Tunnels. Há também o nginx-proxy-manager na mesma rede (portas 80/81/443).
- `/opt` está vazio: os outros projectos vivem noutra pasta. Instalar a Casa 23 ao lado deles.
- O NAS não está montado no WSL: só os discos do Windows (`/mnt/c`, `/mnt/e`, `/mnt/f`). Ver secção 5 para o `BACKUP_DIR`.
- Memória: a compilação (`docker compose build`) chega a usar 1,5–2,5 GB durante alguns minutos. Publicar numa hora calma; se falhar por falta de memória, aumentar a memória do WSL no `.wslconfig` do Windows (alteração ao servidor: combinar antes).

## 1. Primeira instalação

Na pasta onde estão os outros projectos (no WSL, não em `/mnt/c`: o disco do Windows é muito mais lento para o Docker):

```bash
cd <pasta dos projectos>
git clone https://github.com/agaci/casa23.git
cd casa23
bash scripts/servidor/gerar-env.sh             # cria o .env com chaves novas
nano .env                                      # SITE_URL, RESEND_API_KEY, EMAIL_REMETENTE, BACKUP_DIR
```

No `.env`:
- `SITE_URL=https://casa23al.com` (já vem no modelo; sem barra no fim). É gravado na compilação: se mudar, voltar a publicar.
- `BACKUP_DIR`: pasta do NAS montada no WSL (ex.: `/mnt/nas/casa23`). Vazio, as cópias ficam na pasta `copias/` do projecto (no disco do servidor) até o NAS estar montado (secção 5).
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

1. **Domínio** `casa23al.com` (registado no dominios.pt): basta passar a **gestão do DNS** para a Cloudflare; não é preciso transferir o registo.
   - Cloudflare › Add a domain › `casa23al.com` › plano Free. A Cloudflare copia os registos DNS que já existam: confirmar a lista (sobretudo email, se houver: registos MX).
   - A Cloudflare indica dois nameservers (`…ns.cloudflare.com`). No painel do dominios.pt, em Servidores DNS do domínio, trocar os actuais por esses dois.
   - A mudança demora de minutos a 48 horas; a Cloudflare avisa por email quando o domínio fica activo.
   - Até lá a Casa 23 pode ser instalada e ficar a correr no servidor (`publicar.sh` confirma a saúde por dentro); só não é visível de fora.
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
cd <pasta dos projectos>/casa23 && bash scripts/servidor/publicar.sh
```

Faz `git pull`, uma cópia da base de dados antes das migrações, compila e reinicia.

### Voltar atrás

```bash
git log --oneline -5                     # escolher a versão anterior
git checkout <versão> && bash scripts/servidor/publicar.sh --sem-pull
```

Se a versão nova tiver mudado a base de dados (migração), repor também a cópia feita antes (secção 5) — com a app e o worker parados.

## 5. Cópias de segurança

### Onde ficam (`BACKUP_DIR`)
O NAS ainda não está visível no WSL. Opções:
- **NAS como unidade de rede no Windows** (ex.: `Z:`): o WSL não a monta sozinho. Montar com
  `sudo mkdir -p /mnt/nas && sudo mount -t drvfs 'Z:' /mnt/nas` e, para ficar após reinícios, uma linha no `/etc/fstab`:
  `Z: /mnt/nas drvfs defaults,uid=1000,gid=1000 0 0`. Depois `BACKUP_DIR=/mnt/nas/casa23`.
- **Pasta partilhada do NAS** (`\\NAS\pasta`): o mesmo com `sudo mount -t drvfs '\\\\NAS\\pasta' /mnt/nas`.
- **Disco `E:` ou `F:`** (se um deles for o NAS ou um disco externo): `BACKUP_DIR=/mnt/e/casa23-copias`.

Montar o NAS é uma alteração ao servidor: fazer só depois de combinado. A pasta tem de existir antes do `publicar.sh`.

### Como funcionam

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
- **`error getting credentials` ao descarregar imagens** (com `UtilAcceptVsock … accept4 failed 110`): o Docker do WSL pede as credenciais ao Docker Desktop no Windows e essa ligação falha às vezes. O `publicar.sh` descarrega as imagens base com várias tentativas. Se mesmo assim falhar, descarregar sem o gestor de credenciais, com uma configuração à parte (a do Docker, partilhada com os outros projectos, não muda):
  ```bash
  mkdir -p ~/.docker-sem-credenciais
  python3 -c "import json,os; c=json.load(open(os.path.expanduser('~/.docker/config.json'))); c.pop('credsStore',None); c.pop('credHelpers',None); json.dump(c,open(os.path.expanduser('~/.docker-sem-credenciais/config.json'),'w'))"
  ln -sfn ~/.docker/cli-plugins ~/.docker-sem-credenciais/cli-plugins 2>/dev/null; ln -sfn ~/.docker/contexts ~/.docker-sem-credenciais/contexts 2>/dev/null
  DOCKER_CONFIG=~/.docker-sem-credenciais docker pull postgres:18.7-alpine
  ```
  Depois correr de novo o `publicar.sh`.
- **A app não arranca**: `docker compose logs --tail=100 migrate app`.
- **502 / erro da Cloudflare**: `docker compose ps` (casa23-app tem de estar `healthy`) e `docker network inspect yourbox-network` (o cloudflared e a casa23-app têm de lá estar).
