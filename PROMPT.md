# Prompt inicial (colar no Claude Code)

Vais construir comigo o site e o dashboard de gestão da **Casa 23**, o meu alojamento local na Mina de São Domingos. O projecto foi estudado e desenhado antes: não é para redesenhar, é para implementar bem.

## O que quero
1. **Site público** em português, inglês e espanhol, bonito, moderno e rápido, fiel às maquetas em `design/`.
2. **Reservas directas** com três modalidades, escolhidas no dashboard (uma activa de cada vez):
   - A. Pedido que eu confirmo
   - B. Reserva imediata com pagamento online
   - C. Reserva imediata com pagamento posterior
3. **Dashboard** em português, pensado para o telemóvel.
4. **Sincronização com o Airbnb** por iCal, nos dois sentidos, sem reservas sobrepostas.
5. **Publicação** no meu servidor em casa, com Docker, nginx, Cloudflare Tunnel e cópias para o NAS. Serviços externos: Resend e um domínio.

## Âmbito
- **Versão 1:** site, modalidades A e C, check-in online, Hoje, Calendário, Reservas, Preços, Definições, Airbnb, publicação.
- **Versão 2:** modalidade B (pagamento online), Limpezas, Finanças.

O modelo de dados da versão 1 não pode obrigar a refazer trabalho na versão 2.

## Como começar
Antes de escrever qualquer código:
1. Lê o `CLAUDE.md`, todos os ficheiros em `docs/` e `design/LEIA-ME.md`, e vê as fotografias em `fotos/`.
2. Resume em poucas linhas o que entendeste.
3. Aponta contradições, lacunas e riscos que encontres, incluindo nas decisões já tomadas.
4. Faz-me só as perguntas que bloqueiam a fase 0.
5. Apresenta o plano da fase 0 (`docs/05-plano-por-fases.md`).

Não avances sem a minha aprovação. No fim de cada fase, pára, diz-me como testar e espera pela confirmação.
