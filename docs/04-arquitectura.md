# Arquitectura

Alojamento com Docker no servidor do Helder, em casa, exposto por Cloudflare Tunnel, com nginx como proxy inverso e cópias para um NAS. Serviços externos: Resend e domínio.

## Contentores (Docker Compose)
| Serviço | Função |
|---|---|
| app | Next.js standalone: site, dashboard e API |
| worker | mesma imagem; tarefas agendadas de 5 em 5 minutos |
| db | PostgreSQL, versão estável fixada, volume próprio, sem porta exposta |
| backup | pg_dump diário, cifrado, copiado para o NAS |

Já existentes, a reutilizar: Cloudflare Tunnel e nginx. Caminho: Cloudflare (HTTPS), túnel, nginx, app. Sem portas abertas no router. Volumes para base de dados, ficheiros e cópias. Reinício automático e verificação de saúde.

## Tecnologia
| Camada | Escolha |
|---|---|
| Aplicação | Next.js (App Router), TypeScript, um único projecto |
| Interface | Tailwind, shadcn/ui |
| Idiomas | next-intl (pt, en, es) |
| Dados | PostgreSQL, Drizzle ORM, migrações versionadas |
| Autenticação | Better Auth: palavra-passe e segundo factor (TOTP) com códigos de recuperação |
| Email | Resend; Reply-To para o email do proprietário |
| Testes | Vitest e Playwright |

O primeiro utilizador é criado por comando no servidor (`pnpm admin:criar`). Registo público desactivado. Segundo factor obrigatório antes de qualquer ecrã do painel; telemetria do Better Auth desligada.

Desenvolvimento (decidido na fase 0): no PC de desenvolvimento não há Docker. O PostgreSQL corre a partir do pacote `embedded-postgres`, com a mesma versão principal de produção (18), arrancado pelo `pnpm dev`. Produção continua em Docker Compose (imagem `postgres:18`).

## Dados
| Tabela | Conteúdo |
|---|---|
| reservas | código, token secreto, datas, hóspedes, estado, estado do pagamento, modalidade, prazo, preço e condições gravados, origem, idioma, n.º de factura |
| ocupacoes | período (daterange), reserva ou bloqueio, activa |
| hospedes | contactos |
| checkins (dados SIBA) | cifrados na aplicação (AES-256-GCM, chave SIBA_CHAVE fora da base de dados e das cópias), datas de comunicação e de eliminação |
| pagamentos | valor, meio, referência |
| bloqueios | datas, motivo |
| eventos_airbnb | UID, datas, tipo, dados completados à mão, última leitura |
| epocas, precos_dia | preços e mínimos |
| tarefas_limpeza, fotos_limpeza | v2 |
| despesas | v2 |
| definicoes, avaliacoes, utilizadores, sessoes | configuração e acesso (definicoes inclui titular, distâncias, comodidades, regras, tom das fotografias e prazos de conservação, editáveis no painel) |
| emails, sincronizacoes, historico | registos |

Dinheiro em cêntimos inteiros; estadias em datas sem hora; instantes em UTC, apresentados em Europe/Lisbon.

Implementado na fase 2: definicoes (uma linha, valores propostos), epocas, precos_dia, hospedes, reservas, ocupacoes, bloqueios, pagamentos, historico. As restantes tabelas entram nas fases em que são usadas. O token da reserva só é guardado como impressão SHA-256.

## Regras críticas
- Em ocupacoes: `EXCLUDE USING gist (periodo WITH &&) WHERE (activa)`, período [entrada, saída). Reserva e ocupação na mesma transacção.
- Pendente, em pagamento e confirmada mantêm a ocupação activa; recusada, expirada e cancelada desactivam-na.
- Retenções expiradas libertadas na própria operação de reserva, além da tarefa agendada.
- Operações que mexem no calendário (reservas, bloqueios, importação do Airbnb) serializadas com um bloqueio consultivo da base de dados, para evitar impasses entre inserções simultâneas.
- Disponibilidade = ocupações activas + eventos do Airbnb. Conflitos assinalados, nunca escondidos.

## Tarefas (worker)
Libertar expirados; ler o iCal a cada 15 min; detectar conflitos; enviar lembretes sem repetições; apagar dados do check-in e, passados os prazos de conservação, contactos e nomes de estadias antigas. Bloqueio na base de dados contra execuções em paralelo. Com a última leitura do Airbnb há mais de 60 min (p), o dashboard alerta e o site passa à modalidade de pedido.
O worker (`scripts/worker.mjs`) só faz POST a `http://app:3000/api/tarefas` com `Authorization: Bearer TAREFAS_SEGREDO`; o trabalho corre na app (`src/tarefas/correr.ts`). Na fase 6, o nginx deve recusar `/api/tarefas` vindo de fora (a chave já protege, mas não há razão para o expor).

## Segurança
- Perfil verificado no servidor em todas as rotas e acções de administração; cookies seguros; limite de tentativas.
- IP real em CF-Connecting-IP, aceite pelo nginx apenas quando o pedido vem do túnel.
- Token da reserva com pelo menos 128 bits.
- Segredos em `.env` fora do repositório; chave de cifra guardada à parte das cópias.
- Contentores sem root; app e base de dados sem portas expostas para fora.
- Sem dados pessoais nem tokens nos registos.

## Operação
- Cópias diárias para o NAS, retenção de 30 dias (p), teste de reposição mensal.
- Recomendada (p) uma segunda cópia fora de casa.
- /api/health e vigilância a partir de fora de casa.
- As regras do Cloudflare não podem bloquear nem desafiar o endereço do iCal exportado.
- Falha de servidor, electricidade ou internet: o site fica indisponível e o Airbnb deixa de receber o calendário. Documentar o que fazer.
- Cópia da base de dados antes de cada migração e forma de voltar à versão anterior.

## Custos (consultados em 27/11/2026, confirmar)
Resend gratuito até 3000 emails por mês e 100 por dia. Domínio .pt entre 14,63 e 32,90 € por ano + IVA em dois agentes. DNS gerido no Cloudflare, com os registos do Resend (SPF, DKIM).
