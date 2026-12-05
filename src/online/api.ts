import { addDays, dateKeyInSaoPaulo } from '../game/daily';
import type { Payload, RankedMode } from './payload';

/**
 * Cliente da API do ranking (Cloudflare Worker).
 *
 * Tudo aqui é OPCIONAL: sem VITE_API_URL, ou com a API fora do ar, o site
 * continua 100% jogável com a pontuação local. As partidas diárias entram numa
 * fila no localStorage e são enviadas quando der. Não tem cadastro: no primeiro envio o
 * servidor cria um jogador com apelido automático, que a pessoa pode trocar depois.
 */

export const API_URL = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/+$/, '');
export const onlineEnabled = () => API_URL !== '';

const ACCOUNT_KEY = 'triviavlr:conta';
const QUEUE_KEY = 'triviavlr:envios';
const SENT_KEY = 'triviavlr:enviados';
const TIMEOUT_MS = 7000;

export interface Account {
  playerId: string;
  token: string;
  nickname: string;
  /** true = apelido gerado automaticamente ("Sova 4821"), que a pessoa ainda não trocou. */
  auto: boolean;
}

export interface QueuedResult {
  date: string;
  payload: Payload;
}

/** Resultado como o servidor devolve (pontuação oficial, posição etc.). */
export interface ServerResult {
  mode: RankedMode;
  modeName: string;
  date: string;
  final: boolean;
  rank: number | null;
  totalPlayers: number;
  score: number;
  won?: boolean;
  attempts?: number;
  rawScore?: number;
  submissions?: number;
  usingEstimate?: boolean;
  rounds?: {
    promptId: string;
    input: string | null;
    answerId: string | null;
    usedHint: boolean;
    points: number;
    rarity: number | null;
    count: number;
    pct: number | null;
    flag?: string;
  }[];
}

function read<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}
function write(key: string, value: unknown) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* modo privado / cota cheia */
  }
}

export const getAccount = (): Account | null => {
  const a = read<Account | null>(ACCOUNT_KEY, null);
  return a && typeof a.token === 'string' && typeof a.nickname === 'string' ? { ...a, auto: a.auto === true } : null;
};

export function forgetAccount() {
  try {
    localStorage.removeItem(ACCOUNT_KEY);
  } catch {
    /* ignore */
  }
}

const resultKey = (mode: RankedMode, date: string) => `${mode}|${date}`;
export const sentResult = (mode: RankedMode, date: string): ServerResult | null =>
  read<Record<string, ServerResult>>(SENT_KEY, {})[resultKey(mode, date)] ?? null;

function saveSent(r: ServerResult) {
  const all = read<Record<string, ServerResult>>(SENT_KEY, {});
  all[resultKey(r.mode, r.date)] = r;
  // Guarda só os últimos ~60 resultados.
  const keys = Object.keys(all).sort((a, b) => (all[b].date > all[a].date ? 1 : -1));
  for (const k of keys.slice(60)) delete all[k];
  write(SENT_KEY, all);
}

export type ApiResponse<T> = { ok: true; status: number; data: T } | { ok: false; status: number; error: string; data?: unknown };

export async function api<T>(path: string, init: { method?: string; body?: unknown; auth?: boolean } = {}): Promise<ApiResponse<T>> {
  if (!onlineEnabled()) return { ok: false, status: 0, error: 'ranking desativado' };
  const headers: Record<string, string> = {};
  const acc = getAccount();
  if (init.auth !== false && acc) headers.Authorization = `Bearer ${acc.token}`;
  if (init.body !== undefined) headers['Content-Type'] = 'application/json';
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), TIMEOUT_MS);
  try {
    const res = await fetch(`${API_URL}${path}`, {
      method: init.method ?? 'GET',
      headers,
      body: init.body === undefined ? undefined : JSON.stringify(init.body),
      signal: ctrl.signal,
    });
    const data = (await res.json().catch(() => null)) as (T & { error?: string }) | null;
    if (res.ok) return { ok: true, status: res.status, data: data as T };
    return { ok: false, status: res.status, error: data?.error ?? `erro ${res.status}`, data };
  } catch {
    return { ok: false, status: 0, error: 'sem conexão com o ranking' };
  } finally {
    clearTimeout(timer);
  }
}

/** Cria o jogador anônimo. Sem `nickname`, o servidor gera um apelido automático. */
export async function createAccount(nickname?: string): Promise<{ ok: true; account: Account } | { ok: false; error: string }> {
  const r = await api<{ playerId: string; token: string; nickname: string; auto: boolean }>('/api/players', {
    method: 'POST',
    body: nickname ? { nickname } : {},
    auth: false,
  });
  if (!r.ok) return { ok: false, error: r.status === 0 ? 'ranking fora do ar agora, tente mais tarde' : r.error };
  const account = { playerId: r.data.playerId, token: r.data.token, nickname: r.data.nickname, auto: r.data.auto };
  write(ACCOUNT_KEY, account);
  return { ok: true, account };
}

let creating: Promise<Account | null> | null = null;

/** Garante um jogador (cria com apelido automático na primeira vez). Só é chamado quando há algo para enviar. */
function ensureAccount(): Promise<Account | null> {
  const acc = getAccount();
  if (acc) return Promise.resolve(acc);
  creating ??= createAccount()
    .then((r) => (r.ok ? r.account : null))
    .finally(() => {
      creating = null;
    });
  return creating;
}

/** Troca o apelido. Se outra pessoa já usa, o servidor recusa e a pessoa escolhe outro. */
export async function renameAccount(nickname: string): Promise<{ ok: true; account: Account } | { ok: false; error: string }> {
  const acc = getAccount();
  if (!acc) return { ok: false, error: 'jogue uma diária para entrar no ranking' };
  const r = await api<{ nickname: string; auto: boolean }>('/api/me', { method: 'PATCH', body: { nickname } });
  if (!r.ok) {
    if (r.status === 401) forgetAccount();
    return { ok: false, error: r.status === 0 ? 'ranking fora do ar agora, tente mais tarde' : r.error };
  }
  const account = { ...acc, nickname: r.data.nickname, auto: r.data.auto };
  write(ACCOUNT_KEY, account);
  return { ok: true, account };
}

// ------------------------------------------------------------------ fila de envios

const queue = () => read<QueuedResult[]>(QUEUE_KEY, []);

/** Coloca uma partida diária na fila (no máximo uma por modo e dia) e tenta enviar. */
export function queueResult(date: string, payload: Payload) {
  if (!onlineEnabled()) return;
  if (sentResult(payload.mode, date)) return;
  const q = queue().filter((x) => !(x.date === date && x.payload.mode === payload.mode));
  q.push({ date, payload });
  write(QUEUE_KEY, q);
  void flushQueue();
}

export const isQueued = (mode: RankedMode, date: string) => queue().some((x) => x.date === date && x.payload.mode === mode);

let flushing: Promise<void> | null = null;

/** Envia o que estiver na fila. Envio aceito (201) ou repetido (409) sai da fila; erro de rede fica para depois. */
export function flushQueue(): Promise<void> {
  if (!onlineEnabled() || queue().length === 0) return Promise.resolve();
  if (flushing) return flushing;
  // O .finally fica FORA da função: com a fila vazia ela termina na hora, e limpar
  // `flushing` lá dentro deixaria a variável presa numa promise já resolvida.
  flushing = sendQueued().finally(() => {
    flushing = null;
  });
  return flushing;
}

async function sendQueued(): Promise<void> {
  // Primeira partida enviada: cria o jogador com apelido automático.
  if (!(await ensureAccount())) return;
  const oldest = addDays(dateKeyInSaoPaulo(), -1);
  const key = (x: QueuedResult) => `${x.payload.mode}|${x.date}`;
  const tried = new Set<string>();
  // Relê a fila a cada passo: itens que entram durante o envio também vão.
  for (let item: QueuedResult | undefined = queue()[0]; item; item = queue().find((x) => !tried.has(key(x)))) {
    tried.add(key(item));
    const k = key(item);
    const drop = () => write(QUEUE_KEY, queue().filter((x) => key(x) !== k));
    if (item.date < oldest) {
      drop(); // fora da janela de envio: o servidor recusaria
      continue;
    }
    const r = await api<ServerResult>(`/api/daily/${item.date}/submit`, { method: 'POST', body: item.payload });
    if (r.ok) {
      saveSent(r.data);
      drop();
    } else if (r.status === 409) {
      const prev = (r.data as { result?: ServerResult } | undefined)?.result;
      if (prev) saveSent(prev);
      drop();
    } else if (r.status === 400 || r.status === 422) {
      drop(); // recusado de vez (prazo, dados inválidos)
    } else if (r.status === 401) {
      forgetAccount(); // token inválido: pede o apelido de novo
      return;
    } else {
      return; // rede/servidor fora: tenta depois
    }
  }
}

/** Atualiza do servidor os meus resultados do dia (a raridade real muda ao longo do dia). */
export async function refreshMyDay(date: string): Promise<{ results: ServerResult[]; overall: { rank: number | null; score: number; totalPlayers: number } } | null> {
  const acc = getAccount();
  if (!acc) return null;
  const r = await api<{
    nickname: string;
    auto: boolean;
    results: ServerResult[];
    overall: { rank: number | null; score: number; totalPlayers: number };
  }>(`/api/daily/${date}/me`);
  if (!r.ok) {
    if (r.status === 401) forgetAccount();
    return null;
  }
  // Mantém o apelido em dia (ex.: trocado em outra aba).
  if (r.data.nickname !== acc.nickname || r.data.auto !== acc.auto) write(ACCOUNT_KEY, { ...acc, nickname: r.data.nickname, auto: r.data.auto });
  for (const x of r.data.results) saveSent(x);
  return r.data;
}

export type LeaderboardMode = RankedMode | 'all';
export type Period = 'day' | 'week' | 'all';

export interface LeaderboardEntry {
  rank: number;
  nickname: string;
  score: number;
  days: number;
  me: boolean;
}
export interface Leaderboard {
  mode: LeaderboardMode;
  modeName: string;
  period: Period;
  from: string;
  to: string;
  provisional: boolean;
  totalPlayers: number;
  entries: LeaderboardEntry[];
  me: LeaderboardEntry | null;
}

export const getLeaderboard = (mode: LeaderboardMode, period: Period) =>
  api<Leaderboard>(`/api/leaderboard?mode=${mode}&period=${period}`);

export interface DayStats {
  date: string;
  closed: boolean;
  submissions: number;
  minSample: number;
  usingEstimate: boolean;
  rounds: {
    promptId: string;
    question: string;
    misses: number;
    answers: { answerId: string; name: string; count: number; pct: number; estimated: number; rarity: number; points: number }[];
  }[];
}

export const getDayStats = (date: string) => api<DayStats>(`/api/daily/${date}/stats`);
