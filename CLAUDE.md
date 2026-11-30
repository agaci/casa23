# Casa 23

Site público (PT, EN, ES) e dashboard de gestão (PT) para um único alojamento local na Mina de São Domingos. Dono do projecto: Helder.

## Documentos
- `docs/01-produto-e-identidade.md`: a casa, identidade, textos, fotografias
- `docs/02-site-e-reservas.md`: páginas, reservas, preços, Airbnb, emails
- `docs/03-dashboard.md`: ecrãs de gestão
- `docs/04-arquitectura.md`: tecnologia, dados, segurança, servidor
- `docs/05-plano-por-fases.md`: ordem de trabalho e critérios de aceitação
- `docs/06-por-preencher.md`: dados e decisões em falta
- `docs/07-publicacao.md`: servidor (WSL e Docker), Cloudflare, cópias, actualizar e voltar atrás
- `design/`: maquetas aprovadas (referência visual)

Se os documentos e as maquetas se contradisserem, mandam os documentos. Assinala a contradição.

## Como trabalhar
- Responder em português europeu.
- Uma fase de cada vez. Antes de cada fase, apresentar o plano; no fim, mostrar o que foi feito e como testar, e esperar confirmação.
- Antes de instalar, confirmar na documentação oficial a versão estável actual de cada biblioteca. Não confiar na memória para APIs.
- Não inventar dados: preços, comodidades, distâncias, contactos, avaliações, texto legal. O que falta fica como marcador e é registado em `docs/06-por-preencher.md`.
- Os valores marcados com (p) são propostas: implementar como configuráveis e confirmar.
- Fazer commit apenas quando o Helder pedir.
- Uma fase só está concluída com tipos, lint e testes a passar. Mostrar o resultado real dos comandos.

## Servidor de produção (em casa, com outros serviços)
- Começar só por leitura.
- Não alterar nem reiniciar outros contentores, redes, o nginx ou o Cloudflare Tunnel sem aprovação explícita para essa alteração.
- Nunca apagar volumes, bases de dados ou cópias.
- Servidor: Windows 11, WSL2 (Ubuntu 24.04) com Docker Desktop; 7,6 GB de memória (pouca folga); rede Docker partilhada `yourbox-network` (cloudflared gerido no painel da Cloudflare, nginx-proxy-manager). A Casa 23 não publica portas e só cria contentores `casa23-*` (ver `compose.yaml` e `docs/07-publicacao.md`).
- Repositório público (github.com/agaci/casa23): nada de segredos nem das fotografias originais (têm GPS); commit e push só quando o Helder pedir.

## Tecnologia
Next.js (App Router, standalone) + TypeScript, Tailwind, shadcn/ui, next-intl, PostgreSQL + Drizzle, Better Auth, Resend, Docker Compose, Vitest, Playwright.

## Regras que não se quebram
- Duas ocupações activas nunca se sobrepõem: restrição na base de dados, não só no código.
- Estadia = [entrada, saída). Datas sem hora; fuso Europe/Lisbon.
- Dinheiro em cêntimos inteiros. Preço e disponibilidade calculados no servidor.
- Lotação pública: 4. O sofá-cama nunca aparece no site; 5 ou 6 pessoas só por reserva manual.
- Morada exacta só depois da confirmação. Fotografias publicadas sem metadados.
- iCal exportado sem dados pessoais.
- Segredos só em `.env`, fora do Git. Nunca guardar dados de cartão.
- Dados de hóspedes: recolher o mínimo; dados do SIBA cifrados.
- Sem registo público de utilizadores. Sem cookies de seguimento sem aprovação.
- Não publicar com marcadores por preencher (em especial o RNAL).

## Interface
- Telemóvel primeiro. Alvos de toque com 44 px ou mais. Contraste WCAG AA.
- Cores e tipos de letra em `docs/01-produto-e-identidade.md`, definidos como tokens num só sítio.
- Fontes alojadas localmente.

## Comandos
Requisitos: Node 22.12 ou mais recente e pnpm 10. Não é preciso Docker nem PostgreSQL instalado.

| Comando | O que faz |
|---|---|
| `pnpm install` | Instala dependências (inclui os binários do PostgreSQL de desenvolvimento) |
| `pnpm dev` | Arranca PostgreSQL local, aplica migrações e abre o site em http://localhost:3000 |
| `pnpm db` | Só PostgreSQL local + migrações (fica a correr) |
| `pnpm db:generate` | Gera uma migração a partir de `src/db/schema.ts` |
| `pnpm db:migrate` | Aplica as migrações pendentes (`drizzle/`) |
| `pnpm db:exemplo` | Carrega preços e ocupações de exemplo (valores das maquetas) na base local; `--limpar` retira-os |
| `pnpm reservas` | Até ao painel (fase 4), na base local: listar, `aceitar`/`recusar`/`pago`/`cancelar C23-0001`, `emails`, `definir campo valor` (IBAN, MB WAY, morada…) |
| `pnpm tarefas` | Uma ronda das tarefas agendadas na base local (prazos, Airbnb, lembretes, emails); `--airbnb` força a leitura do Airbnb. O `pnpm dev` já corre uma ronda de 5 em 5 minutos; em produção é o serviço `worker` |
| `pnpm airbnb:anonimizar` | Anonimiza `.data/ical/airbnb.ics` (calendário real exportado do Airbnb) para `tests/fixtures/airbnb/real-anonimizado.ics` |
| `pnpm admin:criar <email> "<nome>"` | Cria o proprietário do painel (pede a palavra-passe, mínimo 12 caracteres); não há registo público |
| `pnpm admin:repor-2fa <email>` | Desliga o segundo factor e termina as sessões (telemóvel perdido sem códigos de recuperação) |
| `pnpm db:studio` | Explorador da base de dados (Drizzle Studio) |
| `pnpm fotos` | Gera as fotografias publicadas (AVIF e WebP, sem metadados) a partir de `fotos/fotos.json` |
| `pnpm mapa` | Desenha o mapa da secção "Onde fica" (`public/mapa/`) a partir do OpenStreetMap; dados guardados em `.data/mapa/osm.json` (`--descarregar` para os renovar) |
| `pnpm marcadores` | Lista o que está por preencher no site; `--estrito` falha se houver algum (antes de publicar) |
| `pnpm build` | Compilação de produção (`.next/standalone`) |
| `pnpm start:local` | Servidor de produção local (depois de `pnpm build`), como no Docker |
| `pnpm typecheck` | Tipos (gera os tipos das rotas e corre `tsc`) |
| `pnpm lint` | ESLint, sem avisos tolerados |
| `pnpm test` | Testes unitários e de integração (Vitest); a integração usa a base `casa23_test`, recriada em cada execução |
| `pnpm test:e2e` | Testes Playwright (390 px e 1280 px): o servidor de testes compila e arranca na porta 3923, com a base `casa23_e2e` e `SITE_URL=http://127.0.0.1:3923`; se o PC estiver sem memória, `pnpm exec playwright test --workers=1` |
| `pnpm check` | Tudo o que uma fase exige: tipos, lint, unitários e ponta a ponta |
| `docker compose up --build` | Pilha completa em Docker (db, migrações, app); para o servidor |

## Notas técnicas
- Next.js 16: ler `node_modules/next/dist/docs/` antes de escrever código (ver `AGENTS.md`). O middleware chama-se `src/proxy.ts`. Cache Components está ligado: dados por pedido exigem `connection()`, `Suspense` ou `use cache`.
- Idiomas: `src/i18n/routing.ts` (endereços traduzidos em `pathnames`), textos em `messages/{pt,en,es}.json` (mesmas chaves, verificado por teste). O idioma lê-se com `next/root-params`. O `/admin` fica fora do encaminhamento de idiomas e só existe em PT.
- Base de dados de desenvolvimento: `embedded-postgres` (PostgreSQL 18, como em produção), dados em `.data/postgres`, porta 5433, só em 127.0.0.1. Para recomeçar do zero: parar o `pnpm dev` e apagar `.data/postgres`.
- Tokens de desenho: só em `src/app/globals.css`. Ver em http://localhost:3000/tokens (só em desenvolvimento).
- Servidor standalone: `HOSTNAME` tem de ser `0.0.0.0`; com outro valor, os redireccionamentos de idioma entram em ciclo.
- Fotografias: `fotos/fotos.json` diz onde aparece cada fotografia, o enquadramento e o texto alternativo (pt, en, es); `pnpm fotos` gera `public/fotos/` e `src/content/fotos.gerado.json` (um teste falha se ficar desactualizado). Espaço sem ficheiro = espaço reservado no site. Os originais em `fotos/` nunca são servidos. O tom comum a todas as fotografias (brilho, contraste, saturação, calor) é um filtro CSS escolhido no painel (Definições › Fotografias), não gravado nos ficheiros; `ajuste` no manifesto grava um efeito só numa fotografia.
- Dados da casa e marcadores: `src/content/casa.ts` (`null` = por preencher, aparece como [ ... ]). Textos com "[A CONFIRMAR]" nas traduções também contam como marcadores.
- 404: endereços sem página recebem `src/app/global-not-found.tsx` (HTML completo, estado 404, nos três idiomas). O `not-found.tsx` em [locale] só serve para `notFound()` dentro de páginas e, com o layout raiz em [locale], chega desenhado no navegador.
- `experimental.optimisticRouting` está desligado: o router do navegador não conhece as reescritas de idioma (/a-casa → /pt/a-casa) e pedia o segmento errado. `partialPrefetching` também está desligado.
- Dados da casa que mudam (titular, contactos, distâncias, comodidades, regras, tom das fotografias, prazos de conservação) estão em `definicoes` e editam-se no painel; o site lê-os com `ComDados` (dentro de `<Suspense>`). Os textos fixos de cada opção estão em messages/*.json.
- App instalável (PWA): site com `public/pwa/manifest.webmanifest`, painel com `public/painel/manifest.webmanifest` (convite «Instalar» em `src/components/painel/instalar-app.tsx`); um só service worker, `public/sw.js`, registado só em produção: páginas sempre do servidor (sem rede ou servidor em baixo: `/pwa/sem-ligacao.html`), guarda só ficheiros fixos. Nunca guardar páginas, API, painel ou página da reserva; ao mudar as regras, mudar `VERSAO`.
- O proxy (`src/proxy.ts`) apanha tudo menos /api, /admin, /_next, /fotos/, /mapa/, /pwa/, /sw.js e os ficheiros de metadados: uma nova pasta em `public/` tem de ser acrescentada ao `matcher`.
- `SITE_URL` é lido também na compilação (canónicos, hreflang, sitemap); no Docker passa como argumento de compilação.
- Motor (fase 2) em `src/motor/`: funções puras (preços, regras, disponibilidade, estados, prazos) e operações na base de dados que recebem a ligação por parâmetro (`criarReserva`, `transitarReserva`, `criarBloqueio`). Toda a operação que mexe no calendário toma `bloquearCalendario(tx)` (bloqueio consultivo) no início da transacção: sem ele, inserções sobrepostas em simultâneo acabam em impasse (40P01). A garantia contra sobreposições é a restrição EXCLUDE (migração 0002).
- Erros do Drizzle (`DrizzleQueryError`) trazem os parâmetros da consulta na mensagem, ou seja, dados pessoais: nunca os registar tal como vêm; usar `codigoErroPg()`.
- Dados da base de dados no site (`src/servidor/publico.ts`, `src/components/site/dinamico.tsx`): lidos a cada pedido, sempre dentro de `<Suspense>`. As páginas continuam estáticas e a compilação não precisa da base de dados.
- Reservas (fase 3): percurso em `/reservar` (cliente: `src/components/reserva/`; desenhado só no navegador, porque formata datas, países e identificadores com Intl/crypto), acções em `src/app/[locale]/reservar/accoes.ts`, página privada em `/reserva/[token]` (lê `params` só dentro de `<Suspense>`). A morada só sai de `reservaPorToken` com a reserva confirmada e paga.
- Token da reserva: HMAC-SHA-256 do id com `SEGREDO_TOKENS` (gerado no `.env` pelo `pnpm dev`); a base de dados só guarda a impressão SHA-256. Mudar o segredo invalida todas as ligações enviadas.
- Emails (`src/emails/`): fila na tabela `emails`, gravada na transacção que os provoca, (reserva, tipo) único; enviados com `after()` a seguir à resposta. Por omissão `EMAIL_TRANSPORTE=ficheiro`: nenhum email sai, ficam em `.data/emails` e vêem-se em `/admin/emails` (só em desenvolvimento). Envio real só com `EMAIL_TRANSPORTE=resend`.
- O servidor standalone muda a pasta de trabalho para `.next/standalone`: caminhos de ficheiros têm de ser absolutos (o `start:local` resolve `EMAIL_DIR`).
- Componentes do layout que leem o endereço (`usePathname`: selector de idioma, barra Reservar) ficam dentro de `<Suspense>`, por causa das páginas com parâmetros.
- Playwright: os testes de reserva (`tests/e2e/reservas.spec.ts`) correm em projectos próprios, primeiro no telemóvel e depois no computador, porque partilham a base `casa23_e2e` e a modalidade activa.
- Painel (fase 4) em `src/app/admin/(painel)/`: cada página verifica a sessão com `exigirProprietario()` dentro de `<Suspense>`; todas as acções (`accoes.ts`) começam por `await exigirProprietario();` (um teste unitário verifica). Login em `/admin/entrar`, activação obrigatória do segundo factor em `/admin/seguranca`.
- Autenticação: Better Auth (`src/auth/`), instância criada no primeiro uso (`auth()`), tabelas com nomes PT (utilizadores, sessoes, contas, verificacoes, dois_factores). Login e segundo factor passam pela API (`/api/auth`, cliente `authCliente`) para o limite de tentativas contar. Telemetria desligada. Em produção só aceita pedidos do `SITE_URL`; em desenvolvimento também a origem do próprio pedido (telemóvel na rede local). `BETTER_AUTH_SECRET` gerado no `.env` pelo `pnpm dev`.
- Instalável no ecrã inicial: `public/painel/manifest.webmanifest` e ícones (a pasta `painel/` está fora do proxy de idiomas).
- Testes Playwright do painel: `painel.setup.ts` entra (com TOTP gerado pelo `otpauth`) e guarda a sessão; `painel.spec.ts` corre depois de todos os outros, porque muda preços, modalidade e definições.
- Neste PC: a porta 3100 é de outra aplicação (não usar). O %TEMP% do Windows impede o Chromium de apagar perfis; o Playwright usa `.data/tmp`.
- Airbnb (fase 5) em `src/airbnb/`: `ical.ts` (ler e escrever iCal), `sincronizar.ts` (importar), `exportar.ts`, `completar.ts`. Uma leitura falhada ou inválida nunca muda nada. As ocupações do tipo `airbnb` são derivadas da leitura e refazem-se em cada leitura com sucesso (na mesma transacção). Noites de um evento que já são nossas não se ocupam: num bloqueio do Airbnb é eco do nosso calendário; numa reserva do Airbnb é conflito (assinalado em Hoje e por email). Reservas do Airbnb completadas à mão são reservas `origem=airbnb` ligadas ao evento (as datas seguem o Airbnb; o evento removido cancela-as).
- Sem leitura do Airbnb com sucesso há mais de `airbnbAtrasoMin` (60 min), `modalidadeEfectiva()` passa C a A: o site recebe só pedidos.
- Tarefas agendadas: `src/tarefas/correr.ts`, chamadas por POST `/api/tarefas` com `Authorization: Bearer TAREFAS_SEGREDO` (gerado no `.env` pelo `pnpm dev`). Um bloqueio consultivo impede duas rondas em simultâneo; os lembretes não se repetem porque (reserva, tipo) é único na fila de emails. Em produção, o nginx não deve expor `/api/tarefas`.
- Calendário exportado: `/api/ical/{segredo}.ics` (segredo em `definicoes.ical_segredo`, criado e trocado nas Definições). Só datas e "Reservado"/"Indisponível".
- Check-in e SIBA (fase 6) em `src/checkin/`: `dados.ts` (validação e normalização no formato do SIBA, ficheiro .DAT), `bd.ts` (guardar, ler com registo no histórico, marcar comunicado, prazos, eliminação). Tabela de países oficial do SIBA em `src/content/siba-paises.ts` (códigos ICAO: a Alemanha é "D"). Feriados e dias úteis em `src/lib/feriados.ts`.
- Dados do check-in cifrados na aplicação (`src/lib/cifra.ts`, AES-256-GCM, chave `SIBA_CHAVE` gerada no `.env` pelo `pnpm dev`; em produção guardada à parte das cópias, sem ela os dados não se recuperam). O hóspede nunca recebe de volta os dados enviados; no painel, ver os dados regista "checkin_consultado" no histórico.
- Módulos com `import "server-only"`: nos testes Vitest o pacote é substituído por um módulo vazio (`tests/server-only-vazio.ts`); os testes Playwright não os podem importar.
