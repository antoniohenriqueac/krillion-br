/**
 * Seleção determinística da partida diária.
 *
 * A data é sempre calculada no fuso America/Sao_Paulo, então todo mundo
 * recebe a mesma partida no mesmo "dia brasileiro" (vira à meia-noite de Brasília).
 *
 * Usamos "rendezvous hashing": para cada categoria/prompt calculamos
 * hash(data + id) e ficamos com os menores. Assim a escolha é estável e,
 * quando alguém adiciona perguntas novas, só os dias em que a pergunta nova
 * "ganha" o sorteio mudam — o resto do arquivo continua igual.
 */

export const TIMEZONE = 'America/Sao_Paulo';
/** Dia #1 do Trivia VLR. */
export const LAUNCH_DATE = '2026-12-01';

export interface Pickable {
  id: string;
  categoryId: string;
}

/** Data (AAAA-MM-DD) em America/Sao_Paulo para o instante dado. */
export function dateKeyInSaoPaulo(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIMEZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const get = (t: string) => parts.find((p) => p.type === t)?.value ?? '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

/** Milissegundos até a próxima meia-noite em America/Sao_Paulo (UTC−3, sem horário de verão desde 2019). */
export function msUntilNextDaily(now: Date = new Date()): number {
  const [y, m, d] = dateKeyInSaoPaulo(now).split('-').map(Number);
  return Math.max(0, Date.UTC(y, m - 1, d + 1, 3) - now.getTime());
}

/** Hash de 53 bits (cyrb53) — rápido, estável entre navegadores. */
export function hashString(str: string, seed = 0): number {
  let h1 = 0xdeadbeef ^ seed;
  let h2 = 0x41c6ce57 ^ seed;
  for (let i = 0; i < str.length; i++) {
    const ch = str.charCodeAt(i);
    h1 = Math.imul(h1 ^ ch, 2654435761);
    h2 = Math.imul(h2 ^ ch, 1597334677);
  }
  h1 = Math.imul(h1 ^ (h1 >>> 16), 2246822507) ^ Math.imul(h2 ^ (h2 >>> 13), 3266489909);
  h2 = Math.imul(h2 ^ (h2 >>> 16), 2246822507) ^ Math.imul(h1 ^ (h1 >>> 13), 3266489909);
  return 4294967296 * (2097151 & h2) + (h1 >>> 0);
}

/**
 * Escolhe `count` prompts para a data: no máximo um por categoria enquanto
 * houver categorias suficientes, ordem também determinada pelo hash.
 */
export function pickDaily<T extends Pickable>(dateKey: string, prompts: T[], count = 7): T[] {
  const byCat = new Map<string, T[]>();
  for (const p of prompts) {
    const list = byCat.get(p.categoryId) ?? [];
    list.push(p);
    byCat.set(p.categoryId, list);
  }
  const score = (id: string) => hashString(`krillion-br|${dateKey}|${id}`);
  const ranked = (list: T[]) => [...list].sort((a, b) => score(a.id) - score(b.id) || a.id.localeCompare(b.id));

  const cats = [...byCat.keys()].sort((a, b) => score(`cat:${a}`) - score(`cat:${b}`) || a.localeCompare(b));
  const picked: T[] = [];
  // Rodadas: 1º prompt de cada categoria, depois o 2º, etc.
  for (let round = 0; picked.length < count; round++) {
    let added = false;
    for (const c of cats) {
      const list = ranked(byCat.get(c)!);
      if (round < list.length) {
        picked.push(list[round]);
        added = true;
        if (picked.length === count) break;
      }
    }
    if (!added) break;
  }
  return picked.sort((a, b) => score(`ord:${a.id}`) - score(`ord:${b.id}`));
}

/** Número da daily (#1 = LAUNCH_DATE). */
export function dailyNumber(dateKey: string): number {
  return daysBetween(LAUNCH_DATE, dateKey) + 1;
}

export function daysBetween(fromKey: string, toKey: string): number {
  const toUtc = (k: string) => {
    const [y, m, d] = k.split('-').map(Number);
    return Date.UTC(y, m - 1, d);
  };
  return Math.round((toUtc(toKey) - toUtc(fromKey)) / 86400000);
}

export function addDays(key: string, n: number): string {
  const [y, m, d] = key.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d + n));
  return dt.toISOString().slice(0, 10);
}

/** Datas anteriores a `todayKey`, da mais recente para a mais antiga, até o lançamento. */
export function archiveDates(todayKey: string): string[] {
  const out: string[] = [];
  for (let k = addDays(todayKey, -1); k >= LAUNCH_DATE; k = addDays(k, -1)) out.push(k);
  return out;
}

/** "2026-12-04" → "04/12/2026" */
export function formatDateBR(key: string): string {
  const [y, m, d] = key.split('-');
  return `${d}/${m}/${y}`;
}

/** Embaralhamento com PRNG determinístico (mulberry32). */
export function seededShuffle<T>(items: T[], seed: number): T[] {
  let a = seed >>> 0;
  const rand = () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

/**
 * Item do dia de uma lista: ela é embaralhada com uma semente fixa por "ciclo"
 * (um ciclo = uma passada completa), então nada se repete antes de tudo ter saído.
 * `sal` separa os modos (cada um tem a sua sequência). `inicio` é o dia 0 da contagem
 * dos ciclos (o servidor usa a data em que passou a sortear com o sal secreto).
 */
export function itemDoDia<T extends { id: string }>(dateKey: string, itens: T[], sal: string, inicio: string = LAUNCH_DATE): T {
  const ordenados = [...itens].sort((a, b) => a.id.localeCompare(b.id));
  const dia = Math.max(0, daysBetween(inicio, dateKey));
  const ciclo = Math.floor(dia / ordenados.length);
  return seededShuffle(ordenados, hashString(`${sal}|${ciclo}`))[dia % ordenados.length];
}
