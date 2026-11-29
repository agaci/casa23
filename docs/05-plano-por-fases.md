# Plano por fases

Cada fase termina com: tipos, lint e testes a passar; instruções para o Helder testar; confirmação.

## Versão 1

| Fase | Entrega | Aceitação |
|---|---|---|
| 0. Base | Repositório, projecto, Docker Compose de desenvolvimento, base de dados, tokens de design, três idiomas, testes, comandos no CLAUDE.md | Um comando arranca tudo numa máquina limpa; /api/health responde |
| 1. Site | Página principal, A Casa, Experiência, termos e privacidade (rascunho), rodapé legal | Fiel às maquetas em 390 px e 1280 px; PT, EN, ES; imagens optimizadas; sem recursos externos de fontes |
| 2. Motor | Modelo de dados, disponibilidade, preços, estados | Testes de preço, limites de datas, mudança de hora e dois pedidos simultâneos para as mesmas datas (só um passa) |
| 3. Reservas | Modalidades A e C, página da reserva, emails | Percurso completo testado com Playwright; prazos expiram e libertam datas; nenhum email real em desenvolvimento |
| 4. Dashboard | Autenticação, Hoje, Calendário, Reservas, Preços, Definições | Fiel às maquetas; todas as rotas recusam acesso sem sessão |
| 5. Airbnb | Importar, exportar, tarefas agendadas, conflitos | Testes com ficheiros iCal reais; leitura falhada não liberta datas; sem dados pessoais na exportação |
| 6. Check-in e legal | Check-in online, dados SIBA, textos legais finais | Campos confirmados na documentação oficial; dados cifrados; eliminação automática testada |
| 7. Publicação | Inspecção do servidor (só leitura), plano de alterações, deploy, cópias, vigilância | Reposição de uma cópia testada; iCal lido pelo Airbnb através do Cloudflare; email entregue com SPF e DKIM; lista de dados por preencher vazia |

Antes da fase 7, fazer uma revisão de segurança do código.

Arranque em produção (p): publicar o site com a modalidade A e acompanhar a sincronização com o Airbnb durante uns dias antes de usar a C.

## Versão 2
| Fase | Entrega |
|---|---|
| 8 | Pagamento online (modalidade B) |
| 9 | Limpezas e perfil de limpeza |
| 10 | Finanças |

Limpezas e Finanças não têm maquetas: propor os ecrãs antes de implementar.
