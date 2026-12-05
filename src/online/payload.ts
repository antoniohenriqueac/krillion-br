import type { GameRecord, JogadorRecord } from '../game/storage';

/**
 * O que cada modo diário manda para o servidor. Só dados crus da partida —
 * nunca pontos, acerto ou "ganhei": o servidor recalcula tudo.
 */
export type RankedMode = 'trivia_daily' | 'jogador_do_dia' | 'top5';

export const RANKED_MODES: RankedMode[] = ['trivia_daily', 'jogador_do_dia', 'top5'];

export const MODE_LABEL: Record<RankedMode, string> = {
  trivia_daily: 'Trivia',
  jogador_do_dia: 'Jogador do dia',
  top5: 'Top 5',
};

export interface TriviaPayload {
  mode: 'trivia_daily';
  rounds: { promptId: string; input: string | null; usedHint: boolean; startedAt: number | null; answeredAt: number | null }[];
}
export interface GuessPayload {
  mode: 'jogador_do_dia' | 'top5';
  guesses: string[];
}
export type Payload = TriviaPayload | GuessPayload;

/** Partidas da diária da Trivia que dá para enviar (precisam do texto e dos tempos de cada round). */
export function triviaPayload(rec: GameRecord): TriviaPayload | null {
  if (rec.mode !== 'diaria') return null;
  if (rec.results.some((r) => r.answerId && (r.input == null || r.startedAt == null))) return null;
  return {
    mode: 'trivia_daily',
    rounds: rec.results.map((r) => ({
      promptId: r.promptId,
      input: r.answerId ? r.input ?? null : null,
      usedHint: r.usedHint,
      startedAt: r.startedAt ?? null,
      answeredAt: r.answeredAt ?? null,
    })),
  };
}

export function guessPayload(mode: 'jogador_do_dia' | 'top5', rec: JogadorRecord): GuessPayload {
  return { mode, guesses: [...rec.guesses] };
}
