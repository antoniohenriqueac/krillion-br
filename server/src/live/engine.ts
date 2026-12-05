/**
 * Motor genérico da sala 1x1 ao vivo (código puro, sem Worker/Durable Object).
 *
 * A sala é uma máquina de estados:
 *
 *   created  → quem criou está sentado, esperando o oponente entrar pelo link
 *   waiting  → os dois estão na sala; falta cada um confirmar "Estou pronto"
 *   ready    → os dois confirmaram: contagem regressiva para a largada sincronizada
 *   playing  → partida rolando; o servidor valida cada jogada pela regra do modo
 *   finished → resultado calculado (e gravado no D1); dá para pedir revanche
 *
 * Cada modo de jogo pluga as próprias regras implementando `LiveRules` (ver
 * ./modes). O motor cuida do que é comum: assentos, prontos, largada, relógio,
 * abandono (desconectado por mais de ABANDON_MS), desistência, tempo esgotado,
 * desempate genérico e revanche. Tudo muta o `RoomState` (JSON puro, salvo no
 * storage do Durable Object) e recebe `now` de fora — fácil de testar.
 */

import type { Calendar } from '../core/calendar';

export const LIVE_MODES = ['trivia', 'jogador', 'top5'] as const;
export type LiveMode = (typeof LIVE_MODES)[number];
export const isLiveMode = (s: unknown): s is LiveMode => typeof s === 'string' && (LIVE_MODES as readonly string[]).includes(s);

/** Nome do modo na tabela de resultados do 1x1 (ranking). */
export const LIVE_RESULT_MODE: Record<LiveMode, string> = {
  trivia: '1x1_trivia',
  jogador: '1x1_jogador_do_dia',
  top5: '1x1_top5',
};
export const LIVE_MODE_NAMES: Record<LiveMode, string> = {
  trivia: 'Trivia',
  jogador: 'Jogador do dia',
  top5: 'Top 5',
};

/** Contagem regressiva entre "os dois prontos" e a largada. */
export const COUNTDOWN_MS = 3_000;
/** Desconectado por mais que isso durante a partida = abandono (derrota). */
export const ABANDON_MS = 45_000;
/** Sala parada (sem partida rolando) por mais que isso expira e é apagada. */
export const ROOM_IDLE_MS = 2 * 3_600_000;
/** Se gravar o resultado no D1 falhar, tenta de novo depois disso. */
export const SAVE_RETRY_MS = 30_000;

export type Phase = 'created' | 'waiting' | 'ready' | 'playing' | 'finished';

export interface Seat {
  playerId: string;
  nickname: string;
  /** SHA-256 do "ingresso" da sala (o ingresso em si fica só no navegador do jogador). */
  ticketHash: string;
  ready: boolean;
  connected: boolean;
  /** Desde quando está sem conexão (ms) — null = conectado ou nunca conectou. */
  awaySince: number | null;
}

/** Como cada um terminou: 'ok' = normal; 'tempo' = estourou o tempo; 'abandono'/'desistiu' = derrota direta. */
export type EndStatus = 'ok' | 'tempo' | 'abandono' | 'desistiu';

export interface Outcome {
  /** Terminou a partida pelas regras (acertou, gastou as tentativas, jogou todos os rounds). */
  finished: boolean;
  solved: boolean;
  attempts: number;
  /** Tempo usado (ms), para desempate. */
  timeMs: number;
  /** Pontos (Trivia) ou métrica do modo (Top 5: posições certas na melhor tentativa). */
  score: number;
  status: EndStatus;
  /** Chave de comparação definida pelo modo (lexicográfica, maior = melhor). */
  key: number[];
  result: 'win' | 'loss' | 'draw';
}

export interface MatchResult {
  /** Identificador único da partida (sala + criação + nº da partida na sala). */
  matchId: string;
  startedAt: number;
  endedAt: number;
  /** Assento vencedor, ou null (empate / os dois abandonaram). */
  winner: number | null;
  /** Por que acabou desse jeito: 'abandono', 'desistencia', 'empate', ou o critério do modo que decidiu. */
  reason: string;
  outcomes: Outcome[];
  /** Resumo da partida (gravado como JSON no D1). */
  summary: unknown;
  saved: boolean;
}

export interface RoomState {
  v: 1;
  code: string;
  mode: LiveMode;
  createdAt: number;
  updatedAt: number;
  phase: Phase;
  seats: Seat[];
  /** 1 = primeira partida; cada revanche soma 1. */
  matchNo: number;
  /** Largada sincronizada (ms, relógio do servidor). */
  startsAt: number | null;
  game: unknown;
  result: MatchResult | null;
  /** Assentos que pediram revanche. */
  rematch: number[];
}

export type MoveResult =
  | { ok: true; changed: boolean; reply?: Record<string, unknown> }
  | { ok: false; error: string };

/** O que cada modo de jogo pluga no motor. `G` é o estado do jogo (JSON puro). */
export interface LiveRules<G = any> {
  mode: LiveMode;
  /** Duração máxima da partida, a partir da largada. Estourou = quem não terminou perde por tempo. */
  maxMs: number;
  /** Cria o jogo. `seed` é único por partida: o servidor sorteia o desafio a partir dele. */
  create(ctx: { seed: string; startsAt: number; seats: number; cal?: Calendar | null }): G;
  /** Aplica uma jogada (já sabendo que a partida está rolando). Muta `g`. */
  move(g: G, seat: number, msg: Record<string, unknown>, now: number): MoveResult;
  /** Avança relógios internos (ex.: rounds da Trivia). Devolve true se mudou algo. */
  tick(g: G, now: number): boolean;
  /** Próximo instante em que `tick` tem algo a fazer (ou null). */
  wake(g: G): number | null;
  /** Os dois já terminaram pelas regras? */
  isOver(g: G): boolean;
  /** Desempenho de um assento. `key` define quem ganha (comparação lexicográfica, maior = melhor). */
  outcome(g: G, seat: number, now: number): Omit<Outcome, 'status' | 'result'>;
  /** Nome do critério que decidiu quando as chaves diferem na posição `index`. */
  reason(index: number, solved: boolean): string;
  /** O que o assento `seat` pode ver agora (nada de spoiler antes do fim). */
  view(g: G, seat: number, finished: boolean, now: number): unknown;
  /** Resumo para gravar no D1. */
  summary(g: G): unknown;
}

export type Registry = Record<LiveMode, LiveRules>;

// ------------------------------------------------------------------ criação e assentos

export function newRoom(code: string, mode: LiveMode, host: { playerId: string; nickname: string; ticketHash: string }, now: number): RoomState {
  return {
    v: 1,
    code,
    mode,
    createdAt: now,
    updatedAt: now,
    phase: 'created',
    seats: [{ ...host, ready: false, connected: false, awaySince: null }],
    matchNo: 1,
    startsAt: null,
    game: null,
    result: null,
    rematch: [],
  };
}

export const seatOf = (s: RoomState, playerId: string) => s.seats.findIndex((x) => x.playerId === playerId);

export type JoinResult = { ok: true; seat: number; rejoined: boolean } | { ok: false; status: 409; error: string };

/** Entra na sala (ou volta para o próprio assento, com ingresso novo). */
export function join(s: RoomState, p: { playerId: string; nickname: string; ticketHash: string }, now: number): JoinResult {
  const mine = seatOf(s, p.playerId);
  if (mine !== -1) {
    s.seats[mine].ticketHash = p.ticketHash;
    s.seats[mine].nickname = p.nickname;
    s.updatedAt = now;
    return { ok: true, seat: mine, rejoined: true };
  }
  if (s.seats.length >= 2) return { ok: false, status: 409, error: 'essa sala já tem dois jogadores' };
  s.seats.push({ ...p, ready: false, connected: false, awaySince: null });
  s.phase = 'waiting';
  s.updatedAt = now;
  return { ok: true, seat: s.seats.length - 1, rejoined: false };
}

/** Marca conexão/desconexão de um assento. Devolve true se mudou. */
export function setConnected(s: RoomState, seat: number, connected: boolean, now: number): boolean {
  const p = s.seats[seat];
  if (!p || p.connected === connected) return false;
  p.connected = connected;
  p.awaySince = connected ? null : now;
  // Antes da largada, "pronto" exige estar na sala: quem cai precisa confirmar de novo.
  if (!connected && s.phase === 'waiting') p.ready = false;
  return true;
}

export type OpResult = { ok: true; changed: boolean; reply?: Record<string, unknown> } | { ok: false; error: string };

/** `cal` = calendário secreto das diárias (para o 1x1 nunca sortear a diária de ninguém). */
export function setReady(s: RoomState, seat: number, ready: boolean, now: number, rules: Registry, cal?: Calendar | null): OpResult {
  if (s.phase === 'created') return { ok: false, error: 'espere o oponente entrar na sala' };
  if (s.phase !== 'waiting') return { ok: false, error: 'a partida já começou' };
  const p = s.seats[seat];
  if (p.ready === ready) return { ok: true, changed: false };
  p.ready = ready;
  s.updatedAt = now;
  if (s.seats.length === 2 && s.seats.every((x) => x.ready)) {
    // Largada sincronizada: o jogo é sorteado agora e começa para os dois no mesmo instante.
    s.phase = 'ready';
    s.startsAt = now + COUNTDOWN_MS;
    s.game = rules[s.mode].create({ seed: matchId(s), startsAt: s.startsAt, seats: 2, cal });
    s.result = null;
  }
  return { ok: true, changed: true };
}

export const matchId = (s: RoomState) => `${s.code}-${s.createdAt.toString(36)}-${s.matchNo}`;

// ------------------------------------------------------------------ partida

export function move(s: RoomState, seat: number, msg: Record<string, unknown>, now: number, rules: Registry): OpResult {
  tick(s, now, rules);
  if (s.phase !== 'playing') return { ok: false, error: s.phase === 'finished' ? 'a partida já acabou' : 'a partida ainda não começou' };
  const r = rules[s.mode].move(s.game, seat, msg, now);
  if (!r.ok) return r;
  if (r.changed) {
    s.updatedAt = now;
    tick(s, now, rules); // a jogada pode ter encerrado a partida
  }
  return r;
}

/** Desistência explícita: derrota na hora. */
export function forfeit(s: RoomState, seat: number, now: number, rules: Registry): OpResult {
  tick(s, now, rules);
  if (s.phase !== 'playing' && s.phase !== 'ready') return { ok: false, error: 'não há partida rolando' };
  finish(s, now, rules, [{ seat, status: 'desistiu' }]);
  return { ok: true, changed: true };
}

/**
 * Avança o relógio da sala: largada, relógios do modo, abandono e tempo esgotado.
 * Idempotente; devolve true se mudou algo.
 */
export function tick(s: RoomState, now: number, rules: Registry): boolean {
  let changed = false;
  if (s.phase === 'ready' || s.phase === 'playing') {
    const gone = s.seats
      .map((p, seat) => ({ seat, away: p.awaySince }))
      .filter((x) => x.away !== null && now - x.away >= ABANDON_MS);
    if (gone.length) {
      finish(s, now, rules, gone.map((g) => ({ seat: g.seat, status: 'abandono' as const })));
      return true;
    }
  }
  if (s.phase === 'ready' && s.startsAt !== null && now >= s.startsAt) {
    s.phase = 'playing';
    changed = true;
  }
  if (s.phase === 'playing') {
    const r = rules[s.mode];
    if (r.tick(s.game, now)) changed = true;
    if (r.isOver(s.game) || now >= s.startsAt! + r.maxMs) {
      finish(s, now, rules, []);
      changed = true;
    }
  }
  if (changed) s.updatedAt = now;
  return changed;
}

/** Compara chaves lexicograficamente: >0 se `a` é melhor, <0 se `b` é melhor, 0 = empate. Devolve também a posição que decidiu. */
export function compareKeys(a: number[], b: number[]): { cmp: number; index: number } {
  for (let i = 0; i < Math.max(a.length, b.length); i++) {
    const d = (a[i] ?? 0) - (b[i] ?? 0);
    if (d !== 0) return { cmp: Math.sign(d), index: i };
  }
  return { cmp: 0, index: -1 };
}

/** Encerra a partida e decide o vencedor. `forfeits` = quem abandonou/desistiu (derrota direta). */
export function finish(s: RoomState, now: number, rules: Registry, forfeits: { seat: number; status: 'abandono' | 'desistiu' }[]) {
  const r = rules[s.mode];
  const startedAt = s.startsAt ?? now;
  const game = s.game;
  const outcomes: Outcome[] = s.seats.map((_, seat) => {
    const o = game ? r.outcome(game, seat, now) : { finished: false, solved: false, attempts: 0, timeMs: 0, score: 0, key: [] };
    const f = forfeits.find((x) => x.seat === seat);
    // Partida encerrada por abandono/desistência: quem ficou não "estourou o tempo".
    const status: EndStatus = f ? f.status : o.finished || forfeits.length ? 'ok' : 'tempo';
    return { ...o, status, result: 'draw' };
  });

  let winner: number | null = null;
  let reason: string;
  if (forfeits.length >= 2) {
    reason = 'abandono_duplo';
    outcomes.forEach((o) => (o.result = 'loss'));
  } else if (forfeits.length === 1) {
    winner = 1 - forfeits[0].seat;
    reason = forfeits[0].status === 'desistiu' ? 'desistencia' : 'abandono';
  } else {
    const { cmp, index } = compareKeys(outcomes[0].key, outcomes[1].key);
    winner = cmp > 0 ? 0 : cmp < 0 ? 1 : null;
    reason = winner === null ? 'empate' : r.reason(index, outcomes[winner].solved);
  }
  if (winner !== null) outcomes.forEach((o, i) => (o.result = i === winner ? 'win' : 'loss'));

  s.phase = 'finished';
  s.rematch = [];
  s.seats.forEach((p) => (p.ready = false));
  s.result = {
    matchId: matchId(s),
    startedAt,
    endedAt: now,
    winner,
    reason,
    outcomes,
    summary: game ? r.summary(game) : null,
    saved: false,
  };
  s.updatedAt = now;
}

// ------------------------------------------------------------------ revanche

/**
 * Pede revanche. Quando os dois pedem, a MESMA sala volta para "waiting"
 * com um jogo novo a sortear e os dois precisam confirmar "pronto" de novo.
 */
export function requestRematch(s: RoomState, seat: number, now: number): OpResult {
  if (s.phase !== 'finished') return { ok: false, error: 'a revanche só vale depois do fim da partida' };
  if (s.seats.length < 2) return { ok: false, error: 'falta o oponente' };
  if (!s.rematch.includes(seat)) s.rematch.push(seat);
  s.updatedAt = now;
  if (s.rematch.length === 2) {
    s.phase = 'waiting';
    s.matchNo += 1;
    s.startsAt = null;
    s.game = null;
    s.result = null;
    s.rematch = [];
    s.seats.forEach((p) => (p.ready = false));
  }
  return { ok: true, changed: true };
}

// ------------------------------------------------------------------ relógio da sala

/** Sala parada há tempo demais (sem partida rolando)? */
export const isExpired = (s: RoomState, now: number) =>
  s.phase !== 'playing' && s.phase !== 'ready' && now - s.updatedAt >= ROOM_IDLE_MS;

/** Próximo instante em que a sala precisa acordar (alarme do Durable Object). */
export function nextWake(s: RoomState, rules: Registry): number {
  const times: number[] = [s.updatedAt + ROOM_IDLE_MS];
  if (s.phase === 'ready' && s.startsAt !== null) times.push(s.startsAt);
  if (s.phase === 'ready' || s.phase === 'playing') {
    for (const p of s.seats) if (p.awaySince !== null) times.push(p.awaySince + ABANDON_MS);
  }
  if (s.phase === 'playing') {
    const r = rules[s.mode];
    times.push(s.startsAt! + r.maxMs);
    const w = r.wake(s.game);
    if (w !== null) times.push(w);
  }
  if (s.phase === 'finished' && s.result && !s.result.saved) times.push(s.result.endedAt + SAVE_RETRY_MS);
  return Math.min(...times);
}

// ------------------------------------------------------------------ o que cada um vê

export interface RoomView {
  t: 'state';
  serverNow: number;
  code: string;
  mode: LiveMode;
  phase: Phase;
  matchNo: number;
  /** Seu assento (0 = quem criou a sala). */
  you: number;
  players: { nickname: string; ready: boolean; connected: boolean }[];
  startsAt: number | null;
  endsAt: number | null;
  game: unknown;
  result: Omit<MatchResult, 'saved' | 'summary' | 'matchId'> | null;
  rematch: number[];
}

export function view(s: RoomState, seat: number, now: number, rules: Registry): RoomView {
  const r = rules[s.mode];
  const finished = s.phase === 'finished';
  return {
    t: 'state',
    serverNow: now,
    code: s.code,
    mode: s.mode,
    phase: s.phase,
    matchNo: s.matchNo,
    you: seat,
    players: s.seats.map((p) => ({ nickname: p.nickname, ready: p.ready, connected: p.connected })),
    startsAt: s.startsAt,
    endsAt: s.startsAt !== null ? s.startsAt + r.maxMs : null,
    // Durante a contagem regressiva o desafio ainda fica escondido.
    game: s.game && (s.phase === 'playing' || finished) ? r.view(s.game, seat, finished, now) : null,
    result: s.result
      ? { startedAt: s.result.startedAt, endedAt: s.result.endedAt, winner: s.result.winner, reason: s.result.reason, outcomes: s.result.outcomes }
      : null,
    rematch: s.rematch,
  };
}
