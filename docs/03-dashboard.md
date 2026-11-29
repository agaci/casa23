# Dashboard

Web, em português, pensado para o telemóvel e instalável no ecrã inicial. O ecrã inicial mostra o que exige acção. No telemóvel, menu em baixo; no computador, menu lateral.

## Perfis
| Perfil | Acesso |
|---|---|
| Proprietário | Tudo |
| Limpeza (v2) | Só tarefas de limpeza: datas, número de hóspedes, lista, fotos, avarias. Sem valores nem dados pessoais. |

## Versão 1

### Hoje
- Por resolver, por urgência: conflito de datas; pedidos a responder (tempo restante); pagamentos recebidos após expirar; pagamentos em atraso; boletins SIBA; actualizar o Airbnb; reservas Airbnb por completar; falha de sincronização.
- Próximas entradas e saídas, com a data da limpeza.
- Mês: noites ocupadas e receita, com aviso se faltarem valores do Airbnb.
- Última leitura do Airbnb e "Sincronizar agora".

### Calendário
- Vista mensal. Cada estado com cor e etiqueta: directa, Airbnb, pendente, bloqueio (e em pagamento, na v2).
- Marcadores de limpeza nos dias de saída.
- Seleccionar datas: nova reserva, bloquear, preço especial.

### Reservas
- Lista com filtros por estado, origem e datas.
- Ficha: hóspede, datas, preço, estado, pagamento, check-in e SIBA, notas, n.º da factura, histórico.
- Acções conforme o estado: aceitar, recusar, marcar como paga, prolongar prazo, cancelar, registar reembolso, reenviar email, abrir WhatsApp. Acções irreversíveis pedem confirmação.
- Reserva manual (nome, contactos, datas, hóspedes, preço ajustável, estado do pagamento): única via para 5 ou 6 pessoas, com aviso de excepção.
- Reserva Airbnb: completar nome, hóspedes e valor, ou marcar como bloqueio.
- SIBA: prazo calculado com dias úteis e feriados, dados recolhidos, data de envio.

### Preços
Preço base, fim-de-semana, épocas (nome, datas, preço, mínimo), dias especiais, limpeza, estadia mínima, taxa turística desligada, simulador com o total que o hóspede vê. Alterações não mudam reservas já feitas. Impedir épocas sobrepostas (p).

### Definições
- Modalidade activa (A ou C; B desactivada até haver pagamento online) e prazos; cancelamento automático em C.
- Ligações iCal e registo das sincronizações; regenerar a ligação exportada.
- Horas de entrada e saída, cancelamento.
- Dados da casa, contactos, dados de pagamento, RNAL.
- Modelos de email em três idiomas.
- Avaliações reais, com origem.

Os formulários de nova reserva e de nova época não têm maqueta.

## Versão 2
### Limpezas
Tarefa em cada saída, com prazo até à entrada seguinte; acompanha alterações e cancelamentos; lista de verificação, fotos antes e depois, avarias; partilha por ligação privada ou WhatsApp.

### Finanças
Receitas por origem; despesas por categoria (limpeza, lavandaria, água, luz, internet, manutenção, consumíveis, comissões, outras); ocupação = noites reservadas / noites disponíveis (sem bloqueios do proprietário); preço médio = receita de alojamento sem limpeza / noites reservadas; resultado = receitas - comissões - despesas; reservas sem valor assinaladas; exportação CSV. Não emite facturas: regista o número emitido em software certificado ou no Portal das Finanças.

### Pagamento online (modalidade B)
Prestador a decidir (Stripe ou português), comparando preços actuais. Confirmação só por notificação verificada do prestador (webhook), processada uma única vez.

## Mais tarde
Editor de textos e fotografias, envio automático ao SIBA, outros canais.
