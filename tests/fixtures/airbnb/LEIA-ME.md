# Calendários do Airbnb para os testes

- `construido.ics` — **construído** a partir do formato que o Airbnb publica (não é um ficheiro real):
  reservas ("Reserved", com DESCRIPTION de exemplo e linhas dobradas) e bloqueios ("Airbnb (Not available)").
- `real-anonimizado.ics` — o ficheiro real do anúncio, **anonimizado** (sem DESCRIPTION, UIDs trocados).
  Gera-se com `pnpm airbnb:anonimizar` a partir de `.data/ical/airbnb.ics` (fora do Git). Os testes usam-no
  quando existe; a fase 5 só fica fechada com ele.

Nunca pôr aqui o ficheiro real sem anonimizar: a DESCRIPTION do Airbnb traz a ligação da reserva e
os últimos dígitos do telefone do hóspede.
