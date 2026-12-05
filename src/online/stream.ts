import type { PublicAnswer, PublicPrompt } from './play';
import { API_URL, api, getAccount, onlineEnabled } from './api';
import { RoomSocket, isRoomCode, normalizeCode, type ConnStatus } from './live';
import { normalize } from '../game/match';

/**
 * Cliente do modo streamer (salas StreamRoom no Worker da API).
 *
 * - O HOST (streamer) cria a sala com a conta de sempre e recebe um ingresso de host.
 * - VIEWERS entram pelo link público #/palpite/<CÓDIGO>, SEM conta: a página pede um
 *   ingresso anônimo da sala (apelido opcional) e vota em texto livre.
 * - O OVERLAY do OBS (#/overlay/<CÓDIGO>) pede um ingresso só de leitura.
 * - Ingressos NUNCA vão no link: ficam no corpo da resposta e no localStorage
 *   (`triviavlr:lives` para host, `triviavlr:palpites` para viewer/overlay).
 * - Ping a cada 30 s para viewer/overlay (cada mensagem conta na cota do plano gratuito
 *   da Cloudflare) e 10 s para o host.
 *
 * O site nunca vê o gabarito antes de o round fechar: a parcial é por texto
 * normalizado, e o viewer não recebe "certo"/"errado" do palpite até a revelação.
 */

export const streamEnabled = onlineEnabled;
export { isRoomCode, normalizeCode };

export const VIEWER_PING_MS = 30_000;
export const HOST_PING_MS = 10_000;
/** Mesmo limite do servidor (MAX_INPUT). */
export const MAX_VOTE = 60;
export const MAX_TITLE = 40;

// ------------------------------------------------------------------ ingressos (localStorage)

const HOST_KEY = 'triviavlr:lives';
const VIEWER_KEY = 'triviavlr:palpites';
type HostTickets = Record<string, { ticket: string; playerId: string; at: number; title?: string }>;
type ViewerTickets = Record<string, { ticket: string; at: number; nick?: string }>;

function read<T>(key: string): T {
  try {
    return (JSON.parse(localStorage.getItem(key) ?? '{}') ?? {}) as T;
  } catch {
    return {} as T;
  }
}
function write(key: string, value: Record<string, { at: number }>, keep = 20) {
  for (const k of Object.keys(value).sort((a, b) => value[b].at - value[a].at).slice(keep)) delete value[k];
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {
    /* modo privado */
  }
}

export function getHostTicket(code: string): string | null {
  const t = read<HostTickets>(HOST_KEY)[code];
  const acc = getAccount();
  return t && acc && t.playerId === acc.playerId ? t.ticket : null;
}
function saveHostTicket(code: string, ticket: string, title?: string) {
  const acc = getAccount();
  if (!acc) return;
  const all = read<HostTickets>(HOST_KEY);
  all[code] = { ticket, playerId: acc.playerId, at: Date.now(), title: title ?? all[code]?.title };
  write(HOST_KEY, all);
}
/** Lives desta conta neste navegador, da mais recente para a mais antiga. */
export function myStreams(): { code: string; title: string; at: number }[] {
  const acc = getAccount();
  if (!acc) return [];
  const all = read<HostTickets>(HOST_KEY);
  return Object.entries(all)
    .filter(([code, t]) => t.playerId === acc.playerId && isRoomCode(code))
    .map(([code, t]) => ({ code, title: t.title ?? '', at: t.at }))
    .sort((a, b) => b.at - a.at);
}

const viewerKey = (code: string, as: StreamRole) => (as === 'overlay' ? `o:${code}` : code);
export function getViewerTicket(code: string, as: StreamRole = 'viewer'): string | null {
  return read<ViewerTickets>(VIEWER_KEY)[viewerKey(code, as)]?.ticket ?? null;
}
function saveViewerTicket(code: string, as: StreamRole, ticket: string, nick?: string) {
  const all = read<ViewerTickets>(VIEWER_KEY);
  all[viewerKey(code, as)] = { ticket, at: Date.now(), ...(nick ? { nick } : {}) };
  write(VIEWER_KEY, all, 30);
}
export function forgetViewerTicket(code: string, as: StreamRole = 'viewer') {
  const all = read<ViewerTickets>(VIEWER_KEY);
  delete all[viewerKey(code, as)];
  write(VIEWER_KEY, all, 30);
}
export const savedNick = (code: string) => read<ViewerTickets>(VIEWER_KEY)[code]?.nick ?? '';

// ------------------------------------------------------------------ HTTP

export type StreamRole = 'host' | 'viewer' | 'overlay';
export type StreamPhase = 'lobby' | 'countdown' | 'open' | 'reveal' | 'finished';

export interface StreamInfo {
  code: string;
  mode: 'trivia';
  title: string;
  host: string;
  hostOnline: boolean;
  phase: StreamPhase;
  viewers: number;
  round: number;
  total: number;
}

export async function createStreamRoom(title: string) {
  const r = await api<{ code: string; mode: 'trivia'; title: string; hostTicket: string }>('/api/stream/rooms', {
    method: 'POST',
    body: { mode: 'trivia', title },
  });
  if (r.ok) saveHostTicket(r.data.code, r.data.hostTicket, r.data.title);
  return r;
}

/** Ingresso novo de host (outro aparelho, recarregou). */
export async function hostTicket(code: string) {
  const r = await api<{ code: string; hostTicket: string; title: string }>(`/api/stream/rooms/${code}/host`, { method: 'POST', body: {} });
  if (r.ok) saveHostTicket(code, r.data.hostTicket, r.data.title);
  return r;
}

/** Ingresso anônimo de viewer (ou do overlay). Sem conta: não manda o token. */
export async function viewerTicket(code: string, nick = '', as: StreamRole = 'viewer') {
  const r = await api<{ code: string; role: StreamRole; ticket: string }>(`/api/stream/rooms/${code}/viewer`, {
    method: 'POST',
    body: as === 'overlay' ? { as } : { nick },
    auth: false,
  });
  if (r.ok) saveViewerTicket(code, as, r.data.ticket, nick);
  return r;
}

export const streamInfo = (code: string) => api<StreamInfo>(`/api/stream/rooms/${code}`, { auth: false });

// ------------------------------------------------------------------ o que chega do servidor

export interface RoundStats {
  topText: string | null;
  topVotes: number;
  topValid: boolean | null;
  voters: number;
  correctVoters: number;
  teamVoters: number;
  firstRight: string[];
}

/** Round na visão pública (viewer/overlay). Sem resposta nem gabarito enquanto `closed` = false. */
export interface PublicRound {
  n: number;
  closed: boolean;
  prompt: PublicPrompt;
  team: { misses: number; usedHint: boolean; answer?: { name: string; rarity: number } | null; points?: number };
  stats?: RoundStats;
  /** Só com o round fechado (o overlay recebe só as 3 mais raras). */
  answers?: PublicAnswer[];
  answerCount?: number;
}

export interface MatchSummary {
  rounds: number;
  hits: number;
  chatHits: number;
  score: number;
  voters: number;
  votes: number;
  viewersPeak: number;
  popular: { text: string; votes: number } | null;
}

interface BaseView {
  t: 'state';
  serverNow: number;
  code: string;
  mode: 'trivia';
  title: string;
  host: string;
  hostOnline: boolean;
  viewers: number;
  phase: StreamPhase;
  matchNo: number;
  total: number;
  score: number;
  countdownUntil: number | null;
  roundStart: number | null;
  roundEnd: number | null;
  summary: MatchSummary | null;
}

export interface PublicView extends BaseView {
  role: 'viewer' | 'overlay';
  options: { publicTally: boolean; minVotes: number };
  round: PublicRound | null;
  history: { points: number; hit: boolean; voters: number; correctVoters: number }[];
}

export interface HostRound {
  n: number;
  closed: boolean;
  prompt: PublicPrompt | null;
  team: { answerId: string | null; answer: { name: string; rarity: number } | null; points: number; misses: number; usedHint: boolean; done: boolean } | null;
  stats: RoundStats | null;
  answers?: PublicAnswer[];
}

export interface HostView extends BaseView {
  role: 'host';
  viewersPeak: number;
  options: { publicTally: boolean; showNames: boolean; minVotes: number };
  hidden: string[];
  banned: number;
  rounds: HostRound[];
}

export interface TallyItem {
  text: string;
  key: string;
  n: number;
  hidden?: boolean;
  who?: { vid: string; nick: string | null }[];
}
export interface TallyMsg {
  t: 'tally';
  round: number;
  viewers: number;
  total: number;
  /** null = você ainda não votou e a parcial não é pública. */
  top: TallyItem[] | null;
}

export type StreamMessage =
  | HostView
  | PublicView
  | TallyMsg
  | { t: 'count'; viewers: number }
  | { t: 'you'; id?: number; round: number; vote: string | null; valid?: boolean }
  | { t: 'reply'; id?: number; kind: 'ok' | 'miss' | 'suggest'; text?: string; answerId?: string; name?: string }
  | { t: 'error'; id?: number; error: string };

// ------------------------------------------------------------------ WebSocket

/** https://api… → wss://api…/api/stream/rooms/CODE/ws?ticket=… */
export function streamWsUrl(apiUrl: string, code: string, ticket: string): string {
  return `${apiUrl.replace(/^http/, 'ws')}/api/stream/rooms/${encodeURIComponent(code)}/ws?ticket=${encodeURIComponent(ticket)}`;
}

export function connectStream(
  code: string,
  ticket: string,
  role: StreamRole,
  onMessage: (m: StreamMessage) => void,
  onStatus: (s: ConnStatus, detail?: string) => void,
  refresh: () => Promise<string | null>,
) {
  return new RoomSocket<StreamMessage>(ticket, {
    url: (t) => streamWsUrl(API_URL, code, t),
    pingMs: role === 'host' ? HOST_PING_MS : VIEWER_PING_MS,
    onMessage,
    onStatus,
    refresh,
    endCodes: {
      4403: 'Você foi removido desta sala pelo streamer.',
      4409: 'A sala está cheia — acompanhe pela live.',
      4429: 'Muitas mensagens em pouco tempo. Recarregue a página para voltar.',
    },
  });
}

// ------------------------------------------------------------------ links e textos

const base = (href: string) => href.split('#')[0];
export const streamUrl = (code: string, href = location.href) => `${base(href)}#/stream/${code}`;
/** Link público de palpite (para o chat). Só o código: o ingresso nunca vai no link. */
export const palpiteUrl = (code: string, href = location.href) => `${base(href)}#/palpite/${code}`;

export interface OverlayParams {
  pos: 'bottom' | 'top';
  tema: 'escuro' | 'claro';
  qr: boolean;
}
export function overlayUrl(code: string, p: Partial<OverlayParams> = {}, href = location.href) {
  const q = new URLSearchParams();
  if (p.pos === 'top') q.set('pos', 'top');
  if (p.tema === 'claro') q.set('tema', 'claro');
  if (p.qr === false) q.set('qr', '0');
  const qs = q.toString();
  return `${base(href)}#/overlay/${code}${qs ? `?${qs}` : ''}`;
}

/** Lê `?pos=…&tema=…&qr=…` do fim do hash do overlay. */
export function parseOverlayParams(query: string): OverlayParams {
  const q = new URLSearchParams(query.replace(/^\?/, ''));
  return {
    pos: q.get('pos') === 'top' ? 'top' : 'bottom',
    tema: q.get('tema') === 'claro' ? 'claro' : 'escuro',
    qr: q.get('qr') !== '0',
  };
}

/** Mesma limpeza do servidor (sem o filtro de palavrão, que é só lá). */
export function cleanVoteText(raw: string): string | null {
  const text = raw.normalize('NFC').replace(/[\u0000-\u001f\u007f]/g, '').replace(/\s+/g, ' ').trim();
  if (!text || text.length > MAX_VOTE || !normalize(text)) return null;
  return text;
}
export const voteKey = (text: string) => normalize(text);

export function palpiteInviteText(host: string, url: string): string {
  return [`🎯 Live de Trivia VLR com ${host || 'o streamer'}! Vote nas respostas pelo link:`, url].join('\n');
}

/** "45%" da parcial. */
export const pct = (n: number, total: number) => (total ? `${Math.round((100 * n) / total)}%` : '0%');
