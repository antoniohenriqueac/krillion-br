import { playerById, players } from '../../../data/players';
import { addDays, hashString } from '../../../../src/game/daily';
import { MAX_PALPITES, compararPalpite } from '../../../../src/game/jogador';
import type { Calendar } from '../../core/calendar';
import { jogadorDoDiaServer } from '../../core/dailies';
import { todayBRT } from '../../core/dates';
import { playerCard } from '../../core/play';
import type { LiveRules } from '../engine';

/**
 * Jogador do dia 1x1: o servidor sorteia um pro player secreto (o mesmo para os
 * dois) e cada um tenta adivinhar com as pistas de sempre (`compararPalpite`).
 * NUNCA é o jogador da diária (de ontem, hoje ou amanhã), para não estragar a
 * diária de ninguém. Ganha quem acerta; se os dois acertam, quem usou menos
 * palpites; empate em palpites desempata no tempo. O oponente vê ao vivo só
 * QUANTOS palpites você já usou (nada das pistas).
 */

export const MAX_MS = 5 * 60_000;

export interface JogadorGame {
  secretId: string;
  /** Data usada para a idade nas pistas. */
  today: string;
  startsAt: number;
  guesses: string[][];
  doneAt: (number | null)[];
}

/** Sorteio pela semente da partida, fora dos jogadores das diárias. */
export function liveSecretPlayer(seed: string, now: number, cal?: Calendar | null, horizonDays = 1): string {
  const today = todayBRT(new Date(now));
  const days = Array.from({ length: horizonDays + 2 }, (_, i) => i - 1);
  const blocked = new Set(days.map((d) => jogadorDoDiaServer(addDays(today, d), cal).id));
  const pool = players.filter((p) => !blocked.has(p.id)).sort((a, b) => a.id.localeCompare(b.id));
  return pool[hashString(`1x1-jogador|${seed}`) % pool.length].id;
}

const solved = (g: JogadorGame, seat: number) => g.guesses[seat].includes(g.secretId);

export const jogadorRules: LiveRules<JogadorGame> = {
  mode: 'jogador',
  maxMs: MAX_MS,

  create({ seed, startsAt, seats, cal, pickAt, horizonDays }) {
    return {
      secretId: liveSecretPlayer(seed, pickAt ?? startsAt, cal, horizonDays),
      today: todayBRT(new Date(pickAt ?? startsAt)),
      startsAt,
      guesses: Array.from({ length: seats }, () => []),
      doneAt: Array.from({ length: seats }, () => null),
    };
  },

  move(g, seat, msg, now) {
    if (msg.t !== 'guess') return { ok: false, error: 'jogada desconhecida' };
    if (g.doneAt[seat] !== null) return { ok: false, error: 'você já terminou' };
    const id = typeof msg.id === 'string' ? msg.id : '';
    if (!playerById.has(id)) return { ok: false, error: 'jogador desconhecido' };
    if (g.guesses[seat].includes(id)) return { ok: false, error: 'você já chutou esse jogador' };
    g.guesses[seat].push(id);
    if (id === g.secretId || g.guesses[seat].length >= MAX_PALPITES) g.doneAt[seat] = now;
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
    const won = solved(g, seat);
    const attempts = g.guesses[seat].length;
    const finished = g.doneAt[seat] !== null;
    const timeMs = Math.max(0, (g.doneAt[seat] ?? now) - g.startsAt);
    // Acertou > não acertou; quem estourou o tempo perde para quem gastou os palpites; menos palpites; menos tempo.
    return {
      finished,
      solved: won,
      attempts,
      timeMs,
      score: won ? 1 : 0,
      key: [won ? 1 : 0, finished ? 1 : 0, won ? -attempts : 0, won ? -timeMs : 0],
    };
  },

  reason: (index) => ['acerto', 'tempo_esgotado', 'tentativas', 'tempo'][index] ?? 'empate',

  view(g, seat, finished) {
    const other = 1 - seat;
    const secret = playerById.get(g.secretId)!;
    // Cada linha leva o "cartão" do jogador chutado (o site não tem a lista com os atributos).
    const rows = (s: number) =>
      g.guesses[s].map((id) => ({ id, player: playerCard(playerById.get(id)!, g.today), cells: compararPalpite(playerById.get(id)!, secret, g.today) }));
    return {
      today: g.today,
      max: MAX_PALPITES,
      me: { guesses: rows(seat), done: g.doneAt[seat] !== null, solved: solved(g, seat) },
      opp: {
        count: g.guesses[other]?.length ?? 0,
        done: g.doneAt[other] !== null,
        solved: solved(g, other),
        // As pistas do oponente só aparecem no fim.
        ...(finished ? { guesses: rows(other) } : {}),
      },
      ...(finished ? { secretId: g.secretId, secret: playerCard(secret, g.today) } : {}),
    };
  },

  summary: (g) => ({ secretId: g.secretId, guesses: g.guesses }),
};
