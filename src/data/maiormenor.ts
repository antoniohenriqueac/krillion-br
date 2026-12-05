import { METRICAS, type MetricaId } from './top5';

/**
 * Metadados do modo "Maior ou menor" (rótulos, tipos e formatação). As ESTATÍSTICAS
 * em si vivem só no servidor (server/data/maiormenor.ts) e chegam uma de cada vez pela API.
 *
 * Dados do modo "Maior ou menor": estatísticas de jogadores por evento do VCT.
 *
 * DADOS ATÉ: 05/12/2026. Fonte: estatísticas de evento do VLR.gg (evento inteiro,
 * todos os agentes). Nada foi preenchido de memória.
 *
 * Em cada evento entram só jogadores com MIN_ROUNDS_MM rounds ou mais (no máximo
 * os 30 que mais jogaram), para as médias serem comparáveis. `metricas` diz quais
 * colunas o evento tem; cada jogador é [nick, sigla do time no evento, ...valores
 * na mesma ordem de `metricas`]. Colunas incompletas no VLR.gg ficaram de fora.
 */

export const MIN_ROUNDS_MM = 200;

export type MMJogador = [nome: string, time: string, ...valores: number[]];

export interface MMEvento {
  /** Identificador estável (fica salvo no localStorage — não renomeie). */
  id: string;
  evento: string;
  metricas: MetricaId[];
  jogadores: MMJogador[];
}

/** Como a estatística aparece na pergunta ("Quem teve mais …?" / "… maior ou menor?"). */
export const MM_ROTULO: Record<MetricaId, string> = {
  acs: 'ACS',
  rating: 'Rating',
  kd: 'K/D',
  adr: 'ADR',
  k: 'Abates',
  a: 'Assistências',
  fk: 'First kills',
};

/** Um tema = uma estatística de um evento (ex.: abates no Champions 2026). */
export interface MMTema {
  id: string;
  evento: string;
  metrica: MetricaId;
  /** [nick, time, valor] */
  jogadores: [string, string, number][];
}

export const mmFormata = (metrica: MetricaId, valor: number) => METRICAS[metrica].formata(valor);
