# Site e reservas

(p) = proposta a confirmar; implementar como configurável.

## 1. Páginas
PT por defeito, /en e /es.

| Endereço | Conteúdo |
|---|---|
| / | Página principal |
| /a-casa | Divisões, quartos, comodidades, regras, galeria completa |
| /experiencia | Praia fluvial, património mineiro, natureza, arredores |
| /reservar | Calendário, preço, dados, confirmação |
| /reserva/{token} | Estado, pagamento, check-in online, chegada |
| /termos, /privacidade | Condições, cancelamento, dados pessoais |
| /admin | Dashboard, com autenticação |

Rodapé em todas as páginas: número RNAL, acesso destacado a www.livroreclamacoes.pt, entidades de resolução alternativa de litígios (art. 18.º da Lei 144/2015), termos, privacidade, contactos.

## 2. Página principal
Por ordem: topo (frase, datas, hóspedes, "Ver disponibilidade"); A Casa; Galeria (6 a 8, abre em ecrã inteiro); Experiência (água, mina, natureza); Disponibilidade (calendário, preço desde, estadia mínima); Localização (aproximada, com distâncias confirmadas) e Perguntas; Avaliações (só reais, com origem; secção oculta enquanto não houver); Contactos (WhatsApp, email); rodapé. No telemóvel, "Reservar" fica sempre visível ao percorrer.

SEO: metadados por idioma, hreflang, sitemap, dados estruturados de alojamento sem morada exacta nem avaliações inventadas. /admin e /reserva sem indexação.

## 3. Reserva
1. Datas e hóspedes (máximo 4). Dias ocupados ou que não cumpram a estadia mínima não são seleccionáveis. O dia de entrada de outra reserva pode ser dia de saída.
2. Preço detalhado: noites, limpeza, outras taxas obrigatórias, total.
3. Nome, email, telemóvel, país, mensagem opcional; política de cancelamento visível; aceitação de condições e privacidade.
4. Nova leitura do iCal do Airbnb e verificação de sobreposição.
5. Segue a modalidade activa.

### Modalidades (uma activa de cada vez)
| | A. Pedido | B. Pagamento online (v2) | C. Pagamento posterior |
|---|---|---|---|
| Ao submeter | Pendente; datas retidas | Datas retidas durante o pagamento | Confirmada, por pagar |
| Prazo | 24 h (p) para responder | 30 min (p) | 48 h (p) para pagar |
| Sucesso | Aceite: confirmada, por pagar, com instruções e prazo de 48 h (p) | Prestador confirma: confirmada e paga | Proprietário marca como paga |
| Falha | Recusada ou expirada: datas libertadas | Expirada: datas libertadas | Alerta; cancelar ou prolongar (cancelamento automático opcional, desligado) |

O texto do botão muda: "Enviar pedido de reserva", "Continuar para pagamento", "Confirmar reserva". A mudança de modalidade só afecta novas reservas.

### Estados
- Reserva: pendente, em pagamento, confirmada, concluída, recusada, expirada, cancelada.
- Pagamento (separado): por pagar, pago, reembolso parcial, reembolsado.
- Retêm datas: pendente, em pagamento, confirmada.

| De | Para | Quando |
|---|---|---|
| (nova) | pendente | modalidade A |
| (nova) | em pagamento | modalidade B |
| (nova) | confirmada | modalidade C ou reserva manual |
| pendente | confirmada | aceite |
| pendente | recusada ou expirada | recusa ou fim do prazo |
| pendente, confirmada | cancelada | cancelamento |
| em pagamento | confirmada | pagamento confirmado pelo prestador |
| em pagamento | expirada | fim da retenção |
| confirmada | concluída | passada a data de saída |

### Casos de erro
- Datas ocupadas entretanto: mensagem clara ("Estas datas acabaram de ser reservadas"), voltar ao calendário e manter os dados escritos.
- Falha na leitura do Airbnb: B e C passam temporariamente a A.
- Antes de aceitar um pedido, verificar de novo o Airbnb.
- B: só meios imediatos (cartão, MB WAY). Pagamento recebido depois de expirar: se as datas estiverem livres, avisar o proprietário; se não, reembolsar e avisar.
- Duplo clique ou reenvio não cria duas reservas.
- Limite de pedidos por visitante e campo armadilha.

## 4. Preços
- Preço base por noite; preço de fim-de-semana (noites de sexta e sábado); épocas; preços especiais por dia; taxa de limpeza.
- Prioridade (p): dia especial, depois época, depois fim-de-semana, depois base.
- Estadia mínima: 2 noites (p); uma época pode ter outra, aplicada pela data de entrada (p).
- Antecedência mínima de 1 dia e reservas até 12 meses (p).
- Taxa turística: preparada e desligada até confirmação com a Câmara de Mértola.
- Preço e condições ficam gravados na reserva.
- Sem preços definidos, o site não aceita reservas.

## 5. Condições (p)
Entrada a partir das 16h, saída até às 11h. Reembolso total até 7 dias antes da entrada; depois, sem reembolso. Em regra, o direito de livre resolução não se aplica a alojamento com datas marcadas (art. 17.º do DL 24/2014): confirmar a redacção em vigor antes de escrever os termos.

## 6. Airbnb (iCal)
- Importar a cada 15 min (p) e no momento de cada reserva.
- Exportar um calendário com endereço secreto: pendentes e confirmadas (não as retenções de B), mais os bloqueios do proprietário.
- O Airbnb actualiza calendários externos a cada 3 horas: após reserva directa, avisar para actualizar manualmente.
- Um bloqueio devolvido pelo Airbnb com as datas de uma reserva directa não é conflito.
- O iCal só traz disponibilidade: nome e valor completam-se à mão.
- Evento removido no Airbnb liberta as datas; uma leitura falhada ou inválida nunca apaga eventos.
- Nas datas de dia inteiro, o fim é exclusivo. Testar com ficheiros reais exportados do Airbnb.

## 7. Emails
No idioma do hóspede. Hóspede: pedido recebido, aceite ou recusado, instruções de pagamento, confirmação, check-in online, chegada (com morada), agradecimento. Proprietário (PT): novo pedido ou reserva, pagamento, prazo a terminar, conflito, actualizar o Airbnb, prazo do SIBA. Registar cada envio; nunca repetir por reexecução de tarefas. Em desenvolvimento, não enviar para endereços reais.

## 8. Check-in online
Depois da confirmação, o hóspede preenche os dados exigidos para o boletim de alojamento (SIBA; estrangeiros: comunicação até 3 dias úteis após a entrada). Confirmar os campos obrigatórios e o prazo de conservação na documentação oficial antes de implementar. Envio ao SIBA manual na versão 1 (p). Dados cifrados, acesso restrito, eliminação no fim do prazo.

Este formulário e o aviso de datas ocupadas não têm maqueta: seguir o estilo dos restantes ecrãs.
