import { METRICAS, top5ById, top5Rounds } from '../../../../src/data/top5';
import { addDays, hashString } from '../../../../src/game/daily';
import { MAX_TENTATIVAS, TAMANHO, avaliarOrdem, codificar, ordemCerta, ordemInicial, top5DoDia, type Ordem } from '../../../../src/game/top5';
import { todayBRT } from '../../core/dates';
import type { LiveRules } from '../engine';

/**
 * Top 5 1x1: a mesma lista embaralhada para os dois (sorteada pelo servidor,
 * fora das rodadas diárias de ontem/hoje/amanhã). Ganha quem acerta a ordem com
 * MENOS tentativas; empate desempata no tempo. Se ninguém acerta, vence quem
 * chegou mais perto (mais posições certas na melhor tentativa), depois o tempo.
 *
 * O cliente não recebe a colocação real: os 5 itens chegam na ordem inicial,
 * cada um com uma letra (a–e), e o jogador manda a ordem como letras. O
 * servidor traduz para a colocação real e avalia com `avaliarOrdem`.
 */

export const MAX_MS = 4 * 60_000;
export const LETRAS = 'abcde';

export interface Top5Game {
  roundId: string;
  /** initial[posição inicial] = colocação real do item que começou ali. */
  initial: number[];
  startsAt: number;
  /** Tentativas codificadas pela colocação real (ex.: "30142"), por assento. */
  guesses: string[][];
  doneAt: (number | null)[];
}

export function liveTop5Round(seed: string, now: number, horizonDays = 1): string {
  const today = todayBRT(new Date(now));
  const days = Array.from({ length: horizonDays + 2 }, (_, i) => i - 1);
  const blocked = new Set(days.map((d) => top5DoDia(addDays(today, d)).id));
  const pool = top5Rounds.filter((r) => !blocked.has(r.id)).sort((a, b) => a.id.localeCompare(b.id));
  return pool[hashString(`1x1-top5|${seed}`) % pool.length].id;
}

/** "cabde" (letras na ordem escolhida) → ordem pela colocação real; null se não for permutação de a–e. */
export function lettersToOrder(letters: unknown, initial: number[]): Ordem | null {
  if (typeof letters !== 'string' || letters.length !== TAMANHO) return null;
  const idx = [...letters].map((c) => LETRAS.indexOf(c));
  if (idx.some((i) => i < 0) || new Set(idx).size !== TAMANHO) return null;
  return idx.map((i) => initial[i]);
}

const toLetters = (ordem: Ordem, initial: number[]) => ordem.map((real) => LETRAS[initial.indexOf(real)]).join('');
const decode = (code: string) => [...code].map(Number);
const bestGreens = (guesses: string[]) =>
  Math.max(0, ...guesses.map((c) => avaliarOrdem(decode(c)).filter((x) => x === 'certo').length));
const solved = (guesses: string[]) => guesses.some((c) => ordemCerta(decode(c)));

export const top5Rules: LiveRules<Top5Game> = {
  mode: 'top5',
  maxMs: MAX_MS,

  create({ seed, startsAt, seats, pickAt, horizonDays }) {
    const roundId = liveTop5Round(seed, pickAt ?? startsAt, horizonDays);
    return {
      roundId,
      initial: ordemInicial(roundId, `1x1|${seed}`),
      startsAt,
      guesses: Array.from({ length: seats }, () => []),
      doneAt: Array.from({ length: seats }, () => null),
    };
  },

  move(g, seat, msg, now) {
    if (msg.t !== 'order') return { ok: false, error: 'jogada desconhecida' };
    if (g.doneAt[seat] !== null) return { ok: false, error: 'você já terminou' };
    const ordem = lettersToOrder(msg.order, g.initial);
    if (!ordem) return { ok: false, error: 'ordem inválida' };
    const code = codificar(ordem);
    if (g.guesses[seat].includes(code)) return { ok: false, error: 'você já tentou essa ordem' };
    g.guesses[seat].push(code);
    if (ordemCerta(ordem) || g.guesses[seat].length >= MAX_TENTATIVAS) g.doneAt[seat] = now;
    return { ok: true, changed: true, reply: { kind: 'ok' } };
  },

  tick: () => false,
  wake: () => null,
  isOver: (g) => g.doneAt.every((d) => d !== null),

  combine: (games, base) => ({
    ...games[base]!,
    // Sempre dois assentos (o oponente pode nem ter entrado ainda).
    guesses: [0, 1].map((i) => games[i]?.guesses[0] ?? []),
    doneAt: [0, 1].map((i) => games[i]?.doneAt[0] ?? null),
  }),

  outcome(g, seat, now) {
    const won = solved(g.guesses[seat]);
    const attempts = g.guesses[seat].length;
    const finished = g.doneAt[seat] !== null;
    const timeMs = Math.max(0, (g.doneAt[seat] ?? now) - g.startsAt);
    const greens = won ? TAMANHO : bestGreens(g.guesses[seat]);
    return {
      finished,
      solved: won,
      attempts,
      timeMs,
      score: greens,
      key: [won ? 1 : 0, finished ? 1 : 0, won ? -attempts : greens, -timeMs],
    };
  },

  reason: (index, won) => ['acerto', 'tempo_esgotado', won ? 'tentativas' : 'posicoes', 'tempo'][index] ?? 'empate',

  view(g, seat, finished) {
    const other = 1 - seat;
    const round = top5ById.get(g.roundId)!;
    const m = METRICAS[round.metrica];
    const attempts = (s: number) =>
      g.guesses[s].map((c) => ({ order: toLetters(decode(c), g.initial), colors: avaliarOrdem(decode(c)) }));
    return {
      evento: round.evento,
      metrica: round.metrica,
      titulo: m.titulo,
      explica: m.explica,
      max: MAX_TENTATIVAS,
      items: g.initial.map((real, i) => ({ k: LETRAS[i], nome: round.itens[real][0], time: round.itens[real][1] })),
      me: { attempts: attempts(seat), done: g.doneAt[seat] !== null, solved: solved(g.guesses[seat]) },
      // Do oponente, ao vivo: quantas tentativas e as cores (sem os nomes).
      opp: {
        count: g.guesses[other]?.length ?? 0,
        done: g.doneAt[other] !== null,
        solved: solved(g.guesses[other] ?? []),
        colors: (g.guesses[other] ?? []).map((c) => avaliarOrdem(decode(c))),
        ...(finished ? { attempts: attempts(other) } : {}),
      },
      ...(finished
        ? { answer: round.itens.map(([nome, time, valor], real) => ({ k: LETRAS[g.initial.indexOf(real)], nome, time, valor: m.formata(valor) })) }
        : {}),
    };
  },

  summary: (g) => ({ roundId: g.roundId, initial: g.initial, guesses: g.guesses }),
};
