# Por preencher e confirmar

## Dados (antes de publicar)
- [ ] Preço base, fim-de-semana, épocas e taxa de limpeza
- [x] Número RNAL: 169017/AL (placa da casa; confirmado a 2026-11-28). Já na base de dados de desenvolvimento; preencher também no painel de produção (Definições › Dados da casa)
- [x] Domínio: casa23al.com (2026-11-29)
- [ ] WhatsApp e email de contacto
- [ ] IBAN e número MB WAY (modalidade C)
- [ ] Morada e indicações de chegada
- [x] Animais e fumar: não (2026-11-28). Carregamento de carros eléctricos com tomada própria no exterior
- [x] Wi-Fi por fibra, ar condicionado, estacionamento gratuito, roupa de cama e toalhas incluídas, máquinas de lavar roupa e loiça, máquina de café, televisão por cabo (2026-11-28)
- [x] Distâncias: praia fluvial 900 m (a pé ou de carro), Mértola 18 km (2026-11-28)
- [x] Fotografias: quartos, casas de banho, cozinha, sala, entrada e mina (2026-11-28; todas do Helder). Sem fotografia do exterior: o espaço foi retirado
- [ ] Titular (nome, NIF, morada) para termos e privacidade: preencher no painel (Definições › Dados da casa)
- [x] Entidade de resolução alternativa de litígios: CNIACC (2026-11-29; Beja sem centro regional). Confirmar na simulação do gov.pt; editável no painel
- [x] Dois quartos, ambos em mezanine, cada um com cama de casal 140 × 200; duas casas de banho, uma com duche (2026-11-28)
- [x] Roupa de cama e toalhas incluídas (2026-11-28)

Os valores em falta estão em `src/content/casa.ts` (`null`) e nos textos com "[A CONFIRMAR]". `pnpm marcadores` lista tudo; antes de publicar, `pnpm marcadores --estrito` tem de passar.

## Decisões em aberto (levantadas na fase 0)
- [x] Modalidade C: morada e check-in online só depois do pagamento (decidido na fase 3); o mesmo vale para a A depois de aceite
- [x] "Preço desde": o preço por noite mais baixo que é possível reservar nos próximos 12 meses, com épocas e dias especiais, sem limpeza (decidido na fase 2)
- [x] Fim do prazo de reembolso: até às 23:59:59 (hora de Lisboa) do dia limite (decidido na fase 2)
- [x] Hóspedes: guarda-se só o total (decidido na fase 2); separar adultos e crianças se a taxa turística o exigir
- [ ] Bebés contam para o máximo de 4? Por agora contam
- [x] Discriminação do preço: uma linha por grupo de noites com o mesmo preço (decidido na fase 2)
- [x] Eventos do Airbnb também em `ocupacoes`: uma só restrição de exclusão para tudo; conflitos guardados e assinalados, sem ocupar as datas (decidido na fase 2)
- [ ] Eco do Airbnb: considerar eco qualquer bloqueio inteiramente coberto pelas nossas ocupações (e não só datas iguais)
- [ ] Dados completados à mão das reservas Airbnb: guardar numa reserva com origem `airbnb` ligada ao UID, para não se perderem se o evento for recriado
- [ ] Traduções EN e ES dos textos (propostas na fase 0 e na fase 1, a aprovar)
- [ ] Endereços traduzidos: /en/the-house, /es/la-casa, /en/experience, /en/terms, /es/terminos, /en/privacy, /es/privacidad (proposta)
- [x] Detecção de idioma: mantida (decidido na fase 1). Quem tem o navegador em inglês ou espanhol e abre / vai para /en ou /es; cookie de sessão NEXT_LOCALE, funcional
- [ ] Node: produção em Node 24 LTS (imagem Docker); neste PC está o Node 22. Actualizar para 24 quando for conveniente
- [ ] Logótipo e ícone do site: há um ícone provisório ("23" em Cal sobre Eucalipto) em `src/app/icon.svg` e `src/app/favicon.ico`. Substituir quando houver logótipo
- [x] Fotografias a enviar pelo Helder (ver acima)
- [ ] Mais tarde: na página Experiência, galeria dos arredores (torres.jpg, património mineiro.jpg, rua.jpeg, natureza.jpg), restaurantes e oferta turística; filme antigo dos mineiros (o Helder está a preparar)
- [ ] Textos alternativos das fotografias novas (fotos/fotos.json), nos três idiomas

## Decididas na fase 1
- [x] Menu: "A Casa" e "Experiência" levam às páginas próprias (/a-casa, /experiencia); "Disponibilidade" e "Contactos" às secções da página principal
- [x] Mapa: bloco Albufeira com ligação para a aldeia no OpenStreetMap (sem mapa embutido nem servidores externos dentro do site)

## Decididas na fase 3
- [x] País: lista completa, com Portugal e Espanha primeiro
- [x] Limite contra abusos: 5 pedidos de reserva por hora por endereço IP (p)
- [x] Emails pelo Resend (biblioteca oficial 6.41.0); em desenvolvimento nenhum sai

## Fase 3: por preencher e aprovar
- [ ] Email do proprietário (avisos e Reply-To), IBAN, número MB WAY, morada exacta, indicações de chegada e ligação do mapa para a morada: entram pelo painel (fase 4); até lá `pnpm reservas definir …`
- [ ] Textos dos emails ao hóspede (PT, EN, ES), em messages/*.json, namespace "Emails": pedido recebido, aceite, recusado, expirado, reserva confirmada, pagamento recebido
- [ ] Emails ao proprietário (PT): novo pedido, nova reserva, actualizar o Airbnb
- [ ] Textos do percurso de reserva e da página da reserva (namespaces "Reservar" e "Reserva")
- [ ] Remetente dos emails (ex.: "Casa 23 <reservas@dominio>"), depende do domínio (fase 7)
- [ ] Reserva manual com email do hóspede: enviar-lhe a confirmação automaticamente? (por agora não: só o aviso de actualizar o Airbnb)

## Decididas na fase 4
- [x] Sessão do painel: 30 dias, renovada com o uso
- [x] Receita do mês: cada reserva conta pelas noites desse mês (proporcional)
- [x] Modelos de email: só pré-visualização no painel; mudar os textos fica para o editor de textos (mais tarde)
- [x] Reserva manual: opção "Enviar confirmação ao hóspede", desligada por omissão
- [x] Prolongar prazo: +24 h por clique (p)

## Fase 4: por preencher
- [ ] Criar o utilizador do proprietário no servidor (`pnpm admin:criar`) e activar o segundo factor no primeiro login
- [ ] RNAL e entidade de resolução de litígios: preencher no painel (Definições › Dados da casa)
- [ ] Avaliações reais (com origem) a mostrar no site: no painel (Definições › Avaliações)

## Decididas na fase 5
- [x] Eco: noites de um bloqueio do Airbnb que já são nossas (reservas, pedidos, bloqueios) não contam; o resto do bloqueio ocupa as datas
- [x] Reserva do Airbnb nas nossas datas = conflito: assinalado em Hoje e por email; as noites que não chocam ficam ocupadas
- [x] Reservas do Airbnb completadas à mão: reserva de origem airbnb, confirmada e paga, ligada ao evento (as datas seguem o Airbnb)
- [x] Tarefas de 5 em 5 minutos (serviço `worker`); Airbnb lido de 15 em 15 (p); alerta e site em modo pedido sem leitura há 60 min (p)
- [x] Lembretes (p): prazo do pedido 2 h antes, prazo de pagamento 6 h antes, chegada (com morada) 2 dias antes, agradecimento 1 dia depois

## Fase 5: por preencher
- [x] Ligação de exportação do calendário do anúncio no Airbnb (Calendário › Disponibilidade › Sincronizar calendários › Exportar), para colar no painel (Definições › Sincronização com o Airbnb)
- [x] Um ficheiro .ics real descarregado dessa ligação, em `.data/ical/airbnb.ics`; depois `pnpm airbnb:anonimizar` e conferir `tests/fixtures/airbnb/real-anonimizado.ics`
- [ ] Colar no Airbnb a ligação do calendário da Casa 23 (Definições › Criar ligação do calendário): **só depois da publicação** (fases 6–7). O Airbnb exige um endereço público em https; `localhost` não serve. Não é preciso para fechar a fase 5
- [ ] Textos novos dos emails de chegada e agradecimento (namespace "Emails": chegada*, agradecimento*)
- [ ] Cancelamento automático na modalidade C sem pagamento: fica desligado por omissão; ligar?

## Decididas na fase 6
- [x] Check-in online na página da reserva, com a reserva confirmada e paga; o hóspede pode corrigir até a entrada ser comunicada
- [x] Hóspedes portugueses: só a nacionalidade. Crianças estrangeiras: também fazem boletim
- [x] Dados cifrados (AES-256-GCM, chave fora da base de dados); apagados 7 dias (p) depois de comunicada a saída, logo se a reserva cair, ou 30 dias (p) depois da saída sem comunicar
- [x] Envio ao SIBA manual (v1): dados prontos a copiar pela ordem do portal e ficheiro .DAT; envio automático (web service) na v2
- [x] Em vez da assinatura no boletim: declaração de que os dados estão correctos (a confirmar, ver abaixo)

## Decididas antes da fase 7 (ronda de 2026-11-28/29)
- [x] Tudo o que varia passa a editar-se no painel: titular, contactos, distâncias, comodidades (com "outras" em PT/EN/ES), regras da casa (animais, fumar, festas, "outras") e tom das fotografias
- [x] Tom das fotografias: filtro CSS comum (brilho 100 %, contraste 105 %, saturação 95 %, calor 8 % (p)); os ficheiros ficam com as cores originais
- [x] Mapa ilustrado em "Onde fica", gerado do OpenStreetMap (`pnpm mapa`), sem marcar a casa; nota "© colaboradores do OpenStreetMap"
- [x] Pagamento: transferência ou MB WAY, no prazo de pagamento das Definições
- [x] Conservação (p): contactos e mensagens apagados 2 anos depois da saída; nome e país 10 anos depois (facturação); tarefa automática
- [x] Lei aplicável: portuguesa. O contabilista e a Cloudflare constam na política de privacidade

- [x] Selo do Airbnb (2026-11-29): 5,0 · 23 avaliações · Favorito dos hóspedes · entre os 5% melhores · Anfitriã Superhost; sem ligação para o Airbnb. Actualizar os números no painel (Definições › Avaliações)
- [x] Do anúncio e das avaliações (confirmado a 2026-11-29): piso térreo e mezanine, Bandeira Azul (2026), Faixa Piritosa Ibérica, Corte do Pinto, entrada autónoma sem chaves, ar condicionado em todas as divisões, boas-vindas e cortesia, serviços a pé e trilhos. Não usar "em frente à Tapada Pequena" (privacidade)
- [x] Bandeira Azul todos os anos (confirmado a 2026-11-30); eleita a melhor praia interior da Europa nos World Travel Awards (categoria "Inland Beaches", 2025). Na "Praia Fluvial do Ano" 2026 ficou em 3.º (já foi 1.º): não citado, muda todos os anos
- [x] Cookies: só técnicos (idioma ao mudar; sessão do painel), sem aviso de consentimento (Lei 41/2004, art. 5.º); política de privacidade actualizada; um teste falha se aparecer outro cookie
- [ ] Qual das casas de banho tem duche (piso térreo ou mezanine)
- [ ] Fotografias do anúncio que faltam no site: sala ampla com escadas e mezanine; placa "23"

## Fase 6: por preencher e confirmar
- [ ] Inscrição no SIBA: confirmar se existe (email de noreply.SIBA@ssi.gov.pt ou siba@ssi.gov.pt) e o modo de envio; preencher em Definições › Check-in e SIBA
- [ ] Feriado municipal de Mértola (conta nos três dias úteis)
- [ ] Prazo de três dias úteis (entrada e saída): confirmar no texto consolidado do art. 16.º da Lei 23/2007 (as fontes oficiais lidas não o dizem; o manual pede a saída no próprio dia)
- [ ] Ficheiro .DAT, no primeiro envio real: codificação (Latin-1), fim de linha (CRLF), nome do ficheiro (NIF + estabelecimento + n.º) e algarismos na morada da unidade (a tabela publicada diz "Alfabético Limitado")
- [ ] Boletim "preenchido e assinado pessoalmente" (art. 15.º): a declaração no check-in online chega? (jurista)
- [ ] Textos novos: namespace "Checkin", emails (checkinTitulo, checkinTexto, aviso prop_siba), privacidade (dados, finalidades, conservação, partilha) e termos (check-in)
- [ ] Guardar uma cópia da SIBA_CHAVE do servidor à parte das cópias de segurança (fase 7)

## Textos propostos na fase 1 (por aprovar, PT; EN e ES acompanham)
- [ ] A Casa, divisões: "Sofás claros, luz embutida no tecto e o chão em tom de madeira." / "Cozinha moderna e branca, aberta para a mesa de jantar." / "Envidraçada, por cima da cozinha e da zona de jantar."
- [ ] Experiência, entrada: "A casa fica na aldeia da Mina de São Domingos, no concelho de Mértola. À volta: água, a história da mina e o campo alentejano."
- [ ] Experiência, arredores: "Mértola, sede do concelho." (com distância por confirmar)
- [ ] Página principal, ligação "Mais sobre a região" na secção Lá fora (não está na maqueta)
- [ ] Textos alternativos das fotografias (fotos/fotos.json), nos três idiomas
- [ ] Termos e privacidade: textos propostos em 2026-11-29 (titular, pagamento, livre resolução, regras, litígios, lei, finalidades e fundamento, conservação, partilha), a rever pelo jurista
- [ ] Página 404 nos três idiomas

## Padrões da fase 2 (configuráveis, a confirmar)
- [ ] Épocas contam por noites, com as duas datas incluídas ("1 Jun – 15 Set" inclui a noite de 15 de Setembro)
- [ ] O limite dos 12 meses aplica-se à data de entrada
- [ ] Reservas manuais (painel) não estão sujeitas à antecedência, aos 12 meses nem à estadia mínima
- [ ] Preço de sexta e sábado: se não for definido, usa o preço base

## Propostas a confirmar
- [ ] Estadia mínima 2 noites; entrada 16h; saída 11h
- [ ] Reembolso total até 7 dias antes
- [ ] Prazos: 24 h, 30 min, 48 h
- [ ] Uma modalidade activa de cada vez
- [ ] Idiomas PT, EN, ES
- [ ] Prioridade dos preços e mínimo por época
- [ ] Antecedência de 1 dia e reservas até 12 meses

## Legal e administrativo
- [ ] Taxa turística em Mértola (não foi encontrada informação)
- [ ] Registo e seguro cobrem o sofá-cama (camas convertíveis ou suplementares: no conjunto até 50% das camas fixas)
- [ ] Livre resolução: proposto "não se aplica" (art. 17.º, n.º 1, alínea l), do DL 24/2014: alojamento com datas determinadas); confirmar a redacção em vigor com o jurista
- [x] Campos e prazo de conservação dos dados do SIBA (manual SIBA v1.5, «Modos de envio» e nota RGPD da UCFE, lidos a 2026-11-28)
- [ ] Facturação das reservas directas, com o contabilista
- [ ] Revisão dos termos e da política de privacidade por quem tenha competência jurídica

## Servidor
- [ ] Sistema operativo e recursos
- [ ] Como correm o nginx e o túnel (contentor ou sistema) e a rede Docker
- [ ] Acesso ao NAS (pasta partilhada, SFTP ou outro)
- [ ] Segunda cópia fora de casa

## App instalável (2026-11-30)
- [x] Site e painel instaláveis a partir do navegador (Android, computador; iPhone: Partilhar › Adicionar ao ecrã principal). Botão «Instalar» só no painel; ícone "23" provisório; sem lojas por agora
- [ ] Mais tarde, se se quiser: Google Play (conta de programador, 25 USD; app que embrulha o site). App Store não recomendada
- [ ] Trocar os ícones (`public/pwa/`, `public/painel/`) quando houver logótipo
