import { mmFormata, type MMTema } from '../data/maiormenor';
import { addDays, hashString, itemDoDia, seededShuffle } from './daily';

/**
 * Regras do modo "Maior ou menor": aparece um jogador com o valor de uma
 * estatística e o próximo com o valor escondido; o jogador diz se o próximo é
 * MAIOR ou MENOR. Errou, acabou. Na diária a sequência tem RODADAS_DIARIA
 * comparações e é igual para todo mundo; no modo livre vai até errar.
 */

export const RODADAS_DIARIA = 10;

export type Palpite = 'maior' | 'menor';
export type MMItem = [nome: string, time: string, valor: number];

/**
 * Sequência de jogadores de uma partida: o tema embaralhado pela semente,
 * pulando quem empataria (no valor formatado) com o anterior — assim toda
 * comparação tem resposta clara.
 */
export function sequencia(tema: MMTema, semente: string, tamanho = Infinity): MMItem[] {
  const ordem = seededShuffle(tema.jogadores, hashString(`maior-ou-menor|${tema.id}|${semente}`));
  const seq: MMItem[] = [];
  for (const j of ordem) {
    if (seq.length >= tamanho) break;
    const ant = seq[seq.length - 1];
    if (ant && mmFormata(tema.metrica, ant[2]) === mmFormata(tema.metrica, j[2])) continue;
    seq.push(j);
  }
  return seq;
}

/** Resposta certa da comparação i (entre seq[i] e seq[i + 1]). */
export function respostaCerta(seq: MMItem[], i: number): Palpite {
  return seq[i + 1][2] > seq[i][2] ? 'maior' : 'menor';
}

/** Quantos palpites estão certos, em ordem, até o primeiro erro. */
export function acertos(seq: MMItem[], palpites: Palpite[]): number {
  let n = 0;
  while (n < palpites.length && n < seq.length - 1 && palpites[n] === respostaCerta(seq, n)) n++;
  return n;
}

/** A partida acabou? (errou, ou respondeu todas as comparações) */
export function terminou(seq: MMItem[], palpites: Palpite[]): boolean {
  return acertos(seq, palpites) < palpites.length || palpites.length >= seq.length - 1;
}

export function temaDoDia(dateKey: string, temas: MMTema[], sal = 'maior-ou-menor', inicio?: string): MMTema {
  return itemDoDia(dateKey, temas, sal, inicio);
}

export function temaAleatorio(temas: MMTema[], evitarId?: string, rand: () => number = Math.random): MMTema {
  const pool = temas.length > 1 ? temas.filter((t) => t.id !== evitarId) : temas;
  return pool[Math.floor(rand() * pool.length)];
}

/** 🟩 por acerto e 🟥 no erro (sem spoiler). */
export function gradeMM(certos: number, errou: boolean): string {
  return '🟩'.repeat(certos) + (errou ? '🟥' : '');
}

// ---------------------------------------------------------------- estado / estatísticas

export interface MMRecord {
  /** Data da diária (AAAA-MM-DD). */
  key: string;
  temaId: string;
  palpites: Palpite[];
  /** Acertos seguidos (0 a RODADAS_DIARIA). */
  score: number;
  finishedAt: number;
}

export interface MMAndamento {
  /** Data (diária) ou semente da partida (livre). */
  key: string;
  temaId: string;
  palpites: Palpite[];
}

export interface MMState {
  dailies: Record<string, MMRecord>;
  daily: MMAndamento | null;
  livre: MMAndamento | null;
  livrePlayed: number;
  /** Maior sequência de acertos no modo livre. */
  livreBest: number;
}

export function emptyMM(): MMState {
  return { dailies: {}, daily: null, livre: null, livrePlayed: 0, livreBest: 0 };
}

export interface MMStats {
  played: number;
  avg: number;
  best: number;
  /** Dias com todas as comparações certas. */
  perfect: number;
  /** Dias seguidos jogando (termina hoje, ou ontem se hoje ainda não jogou). */
  currentStreak: number;
  /** distribution[n] = dias com n acertos (0 a RODADAS_DIARIA). */
  distribution: number[];
}

export function computeMMStats(state: MMState, todayKey: string): MMStats {
  const recs = Object.values(state.dailies);
  const distribution = new Array(RODADAS_DIARIA + 1).fill(0);
  for (const r of recs) distribution[Math.max(0, Math.min(RODADAS_DIARIA, r.score))]++;
  let currentStreak = 0;
  let cursor = state.dailies[todayKey] ? todayKey : addDays(todayKey, -1);
  while (state.dailies[cursor]) {
    currentStreak++;
    cursor = addDays(cursor, -1);
  }
  const soma = recs.reduce((s, r) => s + r.score, 0);
  return {
    played: recs.length,
    avg: recs.length ? Math.round((soma / recs.length) * 10) / 10 : 0,
    best: recs.length ? Math.max(...recs.map((r) => r.score)) : 0,
    perfect: recs.filter((r) => r.score >= RODADAS_DIARIA).length,
    currentStreak,
    distribution,
  };
}
