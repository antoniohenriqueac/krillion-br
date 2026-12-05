import type { D1Database } from '@cloudflare/workers-types';
import { addDays } from '../../../src/game/daily';
import { todayBRT } from './dates';

/**
 * Calendário secreto das diárias.
 *
 * O sorteio das diárias (src/game/daily.ts) é determinístico e o código é público.
 * Sem um segredo, quem tivesse a lista de ids (por exemplo, a lista de nicks do
 * autocomplete do Jogador do dia) calcularia o jogador, o Top 5 e a Trivia de
 * qualquer dia do futuro. Por isso, a partir de `since`, o sorteio mistura um SAL
 * aleatório que só existe no D1 (tabela `server_secrets`).
 *
 * O sal é criado pelo próprio Worker na primeira requisição depois do deploy
 * (nada a configurar, nenhum segredo no repositório) e `since` é o dia seguinte
 * ao da criação: a diária de hoje e todas as passadas continuam exatamente iguais
 * (ranking, raridade real e arquivo não mudam); só os dias novos usam o sal.
 */
export interface Calendar {
  /** Sal secreto (hex). */
  salt: string;
  /** Primeiro dia (AAAA-MM-DD, BRT) sorteado com o sal. */
  since: string;
}

/** Sal que vale para a data, ou null (data anterior ao calendário secreto → sorteio público antigo). */
export const saltFor = (date: string, cal: Calendar | null | undefined): string | null =>
  cal && date >= cal.since ? cal.salt : null;

const NAME = 'calendar';
const cache = new WeakMap<object, Promise<Calendar>>();

function randomHex(bytes: number): string {
  return [...crypto.getRandomValues(new Uint8Array(bytes))].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function parse(value: string | undefined): Calendar | null {
  try {
    const c = JSON.parse(value ?? '') as Partial<Calendar>;
    return typeof c.salt === 'string' && c.salt.length >= 32 && typeof c.since === 'string' ? { salt: c.salt, since: c.since } : null;
  } catch {
    return null;
  }
}

async function readOrCreate(db: D1Database, now: Date): Promise<Calendar> {
  const read = async () =>
    parse((await db.prepare('SELECT value FROM server_secrets WHERE name = ?').bind(NAME).first<{ value: string }>())?.value);
  const found = await read();
  if (found) return found;
  const fresh: Calendar = { salt: randomHex(32), since: addDays(todayBRT(now), 1) };
  // Dois isolates criando ao mesmo tempo: vale o primeiro (INSERT OR IGNORE + reler).
  await db
    .prepare('INSERT OR IGNORE INTO server_secrets (name, value, created_at) VALUES (?, ?, ?)')
    .bind(NAME, JSON.stringify(fresh), now.getTime())
    .run();
  return (await read()) ?? fresh;
}

/** Calendário do banco (cacheado por isolate; criado na primeira vez). */
export function loadCalendar(db: D1Database, now: Date = new Date()): Promise<Calendar> {
  let p = cache.get(db as object);
  if (!p) {
    p = readOrCreate(db, now).catch((e) => {
      cache.delete(db as object);
      throw e;
    });
    cache.set(db as object, p);
  }
  return p;
}

// ------------------------------------------------------------------ sementes assinadas (modos livres)

const enc = new TextEncoder();
const keys = new Map<string, Promise<CryptoKey>>();
const hmacKey = (salt: string) => {
  let k = keys.get(salt);
  if (!k) {
    k = crypto.subtle.importKey('raw', enc.encode(`seed|${salt}`), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
    keys.set(salt, k);
  }
  return k;
};

async function sign(salt: string, text: string): Promise<string> {
  const sig = new Uint8Array(await crypto.subtle.sign('HMAC', await hmacKey(salt), enc.encode(text)));
  return [...sig.slice(0, 12)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const SEED_RE = /^([a-z0-9]{2,12})\.(\d{4})(\d{2})(\d{2})\.([0-9a-f]{16})\.([0-9a-f]{24})$/;

/**
 * Semente de uma partida dos modos livres, emitida pelo servidor (com limite por IP).
 * O conteúdo da partida sai de hash(sal + semente), então o cliente não consegue
 * escolher nem prever o que vem — e não dá para inventar sementes sem o sal.
 * Leva a data (BRT) em que foi emitida: a partida não muda se virar a meia-noite.
 */
export async function newSeed(cal: Calendar, mode: string, today: string): Promise<string> {
  const body = `${mode}.${today.replace(/-/g, '')}.${randomHex(8)}`;
  return `${body}.${await sign(cal.salt, body)}`;
}

/** Data de emissão da semente, se ela é válida (assinada por este servidor) e do modo certo; senão null. */
export async function checkSeed(cal: Calendar, seed: unknown, mode: string): Promise<string | null> {
  if (typeof seed !== 'string' || seed.length > 80) return null;
  const m = SEED_RE.exec(seed);
  if (!m || m[1] !== mode) return null;
  const ok = (await sign(cal.salt, `${m[1]}.${m[2]}${m[3]}${m[4]}.${m[5]}`)) === m[6];
  return ok ? `${m[2]}-${m[3]}-${m[4]}` : null;
}
