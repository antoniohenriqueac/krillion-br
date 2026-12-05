import { describe, expect, it } from 'vitest';
import { guessPayload, triviaPayload } from '../src/online/payload';
import type { GameRecord } from '../src/game/storage';

const rec = (over: Partial<GameRecord> = {}): GameRecord => ({
  mode: 'diaria',
  key: '2026-12-05',
  promptIds: ['a', 'b'],
  score: 900,
  finishedAt: 0,
  results: [
    { promptId: 'a', answerId: 'x', rarity: 5, points: 800, usedHint: false, wrongGuesses: 0, input: 'Xis', startedAt: 10, answeredAt: 4010 },
    { promptId: 'b', answerId: null, rarity: null, points: 0, usedHint: true, wrongGuesses: 2, guesses: ['q'], input: null, startedAt: 5000, answeredAt: 35000 },
  ],
  ...over,
});

describe('envio ao ranking (payload)', () => {
  it('a Trivia manda só texto cru e tempos — nunca pontos nem ids de resposta', () => {
    const p = triviaPayload(rec())!;
    expect(p).toEqual({
      mode: 'trivia_daily',
      rounds: [
        { promptId: 'a', input: 'Xis', usedHint: false, startedAt: 10, answeredAt: 4010 },
        { promptId: 'b', input: null, usedHint: true, startedAt: 5000, answeredAt: 35000 },
      ],
    });
    expect(JSON.stringify(p)).not.toMatch(/points|answerId|rarity|score/);
  });

  it('modos que não são a diária, e partidas antigas sem texto/tempo, não vão para o ranking', () => {
    for (const mode of ['ilimitado', 'categoria', 'arquivo', 'desafio'] as const) expect(triviaPayload(rec({ mode }))).toBeNull();
    const old = rec();
    delete old.results[0].input;
    delete old.results[0].startedAt;
    expect(triviaPayload(old)).toBeNull();
  });

  it('Jogador do dia e Top 5 mandam só os palpites', () => {
    const r = { key: '2026-12-05', secretId: 'segredo', guesses: ['a', 'b'], won: true, finishedAt: 1 };
    expect(guessPayload('jogador_do_dia', r)).toEqual({ mode: 'jogador_do_dia', guesses: ['a', 'b'] });
    expect(guessPayload('top5', r)).toEqual({ mode: 'top5', guesses: ['a', 'b'] });
  });
});
