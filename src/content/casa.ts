// Dados da casa usados no site.
// `null` = por preencher: aparece no site como marcador [ ... ] e é listado por `pnpm marcadores`.
// (p) = proposta a confirmar (docs/02-site-e-reservas.md).
// Condições (horas, estadia mínima, reembolso) e preços estão na base de dados (tabela definicoes, fase 2).
// Contactos, pagamento, morada, RNAL, litígios, titular, distâncias, comodidades, regras e tom das fotografias
// estão em definicoes (painel, Definições).

export type Casa = {
  nome: string;
  /** Lotação publicada. O sofá-cama nunca aparece no site. */
  lotacao: number;
  quartos: number;
  /** Termos e privacidade em rascunho: não indexados e com aviso. Passa a false na fase 6. */
  legalEmRascunho: boolean;
};

export const casa: Casa = {
  nome: "Casa 23",
  lotacao: 4,
  quartos: 2,
  legalEmRascunho: true,
};

/** Pesquisa da aldeia no OpenStreetMap: localização aproximada, nunca a morada. */
export const MAPA_URL = "https://www.openstreetmap.org/search?query=Mina%20de%20S%C3%A3o%20Domingos%2C%20M%C3%A9rtola";
export const LIVRO_RECLAMACOES_URL = "https://www.livroreclamacoes.pt";
