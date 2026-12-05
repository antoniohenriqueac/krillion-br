/**
 * Metadados do modo "Top 5" (títulos e formato das estatísticas) e os tipos das rodadas.
 * As RODADAS em si (com a ordem certa) vivem só no servidor: server/data/top5.ts.
 *
 * Rodadas do modo "Top 5": os 5 primeiros de uma estatística em um evento do VCT,
 * para o jogador colocar em ordem.
 *
 * DADOS ATÉ: 05/12/2026. Fonte: estatísticas de evento do VLR.gg (evento inteiro,
 * todos os agentes). Nada foi preenchido de memória.
 *
 * Regras usadas na geração:
 * - Médias (ACS, Rating, K/D, ADR) só contam quem jogou pelo menos
 *   MIN_ROUNDS rounds no evento; totais (abates, assistências, first kills) contam todos.
 * - Uma rodada só entra se os 6 primeiros valores forem todos diferentes — assim
 *   não há empate nem dúvida sobre quem é o 5º.
 * - Eventos em que o VLR.gg não tem a coluna completa ficaram de fora.
 *
 * `itens` está SEMPRE na ordem certa (1º → 5º): [nick, sigla do time no evento, valor].
 */

export const MIN_ROUNDS = 200;

export type MetricaId = 'acs' | 'rating' | 'kd' | 'adr' | 'k' | 'a' | 'fk';

export const METRICAS: Record<MetricaId, { titulo: string; explica: string; media: boolean; formata: (v: number) => string }> = {
  acs: { titulo: 'Maior ACS', explica: 'pontuação média de combate por round', media: true, formata: (v) => String(Math.round(v)) },
  rating: { titulo: 'Maior Rating', explica: 'nota geral do VLR.gg', media: true, formata: (v) => v.toFixed(2) },
  kd: { titulo: 'Melhor K/D', explica: 'abates divididos por mortes', media: true, formata: (v) => v.toFixed(2) },
  adr: { titulo: 'Maior ADR', explica: 'dano médio por round', media: true, formata: (v) => v.toFixed(1) },
  k: { titulo: 'Mais abates', explica: 'total de abates no evento', media: false, formata: (v) => String(v) },
  a: { titulo: 'Mais assistências', explica: 'total de assistências no evento', media: false, formata: (v) => String(v) },
  fk: { titulo: 'Mais first kills', explica: 'total de primeiros abates do round', media: false, formata: (v) => String(v) },
};

export type Top5Item = [nome: string, time: string, valor: number];

export interface Top5Round {
  /** Identificador estável (fica salvo no localStorage — não renomeie). */
  id: string;
  /** Evento, ex.: "Champions 2026 (Xangai)". */
  evento: string;
  metrica: MetricaId;
  /** Exatamente 5 itens, do 1º ao 5º. */
  itens: Top5Item[];
}
