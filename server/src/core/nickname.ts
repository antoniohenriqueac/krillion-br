import { normalize } from '../../../src/game/match';

/**
 * Apelido do ranking: 3–20 caracteres (letras com acento, números, espaço, _ . -),
 * sem palavrão básico. A unicidade é por `nicknameKey` (sem caixa, acento ou
 * pontuação): "Fulano" e "fulano!" colidem; o servidor resolve com sufixo numérico.
 */
export const NICK_MIN = 3;
export const NICK_MAX = 20;

const ALLOWED = /^[\p{L}\p{N} _.\-]+$/u;

const LEET: Record<string, string> = { '0': 'o', '1': 'i', '3': 'e', '4': 'a', '5': 's', '7': 't', '8': 'b', '@': 'a', $: 's' };
const deLeet = (s: string) => s.replace(/[0134578@$]/g, (c) => LEET[c]);

/** Raízes longas e inequívocas: barradas mesmo dentro de outra palavra. */
const BANNED_ANYWHERE = [
  'caralho', 'buceta', 'boceta', 'arrombad', 'fodase', 'foderam', 'vagabund', 'retardad', 'pedofil', 'estupr',
  'xoxota', 'punheta', 'piroca', 'cuzao', 'filhodaputa', 'fdp', 'nigger', 'nigga', 'faggot', 'motherfuck', 'hitler',
];
/** Raízes curtas (dariam falso positivo dentro de outras palavras): barradas como palavra. */
const BANNED_WORDS = [
  'porra', 'puta', 'puto', 'merda', 'viado', 'foder', 'foda', 'fuder', 'corno', 'cu', 'bosta', 'pau', 'rola',
  'fuck', 'shit', 'bitch', 'cunt', 'whore', 'nazi', 'kkk', 'cacete',
];
const RESERVED = ['admin', 'administrador', 'moderador', 'mod', 'triviavlr', 'suporte', 'oficial', 'riot', 'riotgames'];

const lettersOnly = (s: string) => deLeet(s.toLowerCase()).normalize('NFD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z]/g, '');

/** Palavrão (mesma lista do apelido), inclusive com "leet" (p0rr4) e acentos. */
export function hasBannedWords(text: string): boolean {
  const whole = lettersOnly(text);
  const words = deLeet(text.toLowerCase())
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z]+/)
    .filter(Boolean);
  return (
    BANNED_ANYWHERE.some((w) => whole.includes(w)) ||
    words.some((w) => BANNED_WORDS.includes(w) || BANNED_WORDS.some((b) => b.length >= 4 && w.startsWith(b) && w.length <= b.length + 2))
  );
}

export const nicknameKey = (nick: string) => normalize(nick);

export function cleanNickname(raw: string): string {
  return raw.normalize('NFC').replace(/\s+/g, ' ').trim();
}

export type NickCheck = { ok: true; nickname: string; key: string } | { ok: false; error: string };

export function validateNickname(raw: unknown): NickCheck {
  if (typeof raw !== 'string') return { ok: false, error: 'apelido obrigatório' };
  const nickname = cleanNickname(raw);
  if (nickname.length < NICK_MIN || nickname.length > NICK_MAX) {
    return { ok: false, error: `o apelido precisa ter de ${NICK_MIN} a ${NICK_MAX} caracteres` };
  }
  if (!ALLOWED.test(nickname)) return { ok: false, error: 'use só letras, números, espaço, _ . ou -' };
  const key = nicknameKey(nickname);
  if (key.length < 2) return { ok: false, error: 'o apelido precisa ter letras ou números' };
  const bad = hasBannedWords(nickname) || RESERVED.includes(lettersOnly(nickname));
  if (bad) return { ok: false, error: 'esse apelido não é permitido' };
  return { ok: true, nickname, key };
}

/** Variação com sufixo numérico para quando o apelido já existe ("Fulano" → "Fulano 4821"). */
export function withSuffix(nickname: string, n: number): string {
  const suffix = ` ${n}`;
  return nickname.slice(0, NICK_MAX - suffix.length).trimEnd() + suffix;
}
