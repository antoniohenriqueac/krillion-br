import { MISS_EMOJI, formatPoints, scoreAnswer, tierFor } from './scoring';
import type { GameRecord, PromptResult } from './storage';

/**
 * Desafio 1x1 por link — sem backend.
 *
 * O link carrega as perguntas da partida e as respostas de quem desafiou
 * (id da resposta + se usou dica). Os pontos NÃO vão no link: são sempre
 * recalculados a partir dos dados do jogo, então não dá para inventar um
 * placar impossível — só respostas que existem pontuam.
 *
 * Formato (antes do base64url): `1|apelido|promptId:answerId:dica|…`
 */

export const NICK_MAX = 20;

export interface ChallengeRound {
  promptId: string;
  answerId: string | null;
  usedHint: boolean;
}

export interface Challenge {
  name: string;
  rounds: ChallengeRound[];
}

/** O mínimo que o desafio precisa saber de cada pergunta. */
export interface PromptLookup {
  get(id: string): { answers: { id: string; rarity: number }[] } | undefined;
}

export function cleanNick(raw: string): string {
  return raw.replace(/[|\s]+/g, ' ').trim().slice(0, NICK_MAX);
}

function toBase64Url(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function fromBase64Url(code: string): string {
  const b64 = code.replace(/-/g, '+').replace(/_/g, '/');
  const bin = atob(b64 + '='.repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export function encodeChallenge(name: string, rec: Pick<GameRecord, 'results'>): string {
  const rounds = rec.results.map((r) => `${r.promptId}:${r.answerId ?? ''}:${r.usedHint ? 1 : 0}`);
  return toBase64Url(['1', cleanNick(name), ...rounds].join('|'));
}

const ID = /^[a-z0-9][a-z0-9_-]*$/i;

/** Lê o código do link. Retorna null se estiver corrompido. */
export function decodeChallenge(code: string): Challenge | null {
  try {
    if (!code || code.length > 4000) return null;
    const [version, name, ...parts] = fromBase64Url(code).split('|');
    if (version !== '1' || parts.length === 0 || parts.length > 20) return null;
    const rounds: ChallengeRound[] = [];
    for (const part of parts) {
      const [promptId, answerId, hint] = part.split(':');
      if (!ID.test(promptId ?? '') || (answerId && !ID.test(answerId)) || (hint !== '0' && hint !== '1')) return null;
      rounds.push({ promptId, answerId: answerId || null, usedHint: hint === '1' });
    }
    if (new Set(rounds.map((r) => r.promptId)).size !== rounds.length) return null;
    return { name: cleanNick(name ?? ''), rounds };
  } catch {
    return null;
  }
}

/**
 * Recalcula o resultado de quem desafiou com os dados atuais do jogo.
 * Retorna null se alguma pergunta não existir mais; resposta que não existe
 * (ou foi removida da lista) vale 0.
 */
export function challengeResults(ch: Challenge, prompts: PromptLookup): PromptResult[] | null {
  const out: PromptResult[] = [];
  for (const r of ch.rounds) {
    const p = prompts.get(r.promptId);
    if (!p) return null;
    const a = r.answerId ? p.answers.find((x) => x.id === r.answerId) : undefined;
    out.push({
      promptId: r.promptId,
      answerId: a?.id ?? null,
      rarity: a?.rarity ?? null,
      points: a ? scoreAnswer(a.rarity, r.usedHint) : 0,
      usedHint: r.usedHint,
      wrongGuesses: 0,
    });
  }
  return out;
}

export const totalPoints = (results: PromptResult[]) => results.reduce((s, r) => s + r.points, 0);

export function samePrompts(a: string[], b: string[]): boolean {
  return a.length === b.length && a.every((id, i) => id === b[i]);
}

const squaresOf = (results: PromptResult[]) =>
  results.map((r) => (r.answerId && r.rarity !== null ? tierFor(r.rarity).emoji : MISS_EMOJI)).join('');

/** Convite: não mostra o placar de quem desafiou (só aparece no fim). */
export function inviteText(name: string, url: string): string {
  return [
    `⚔️ ${name || 'Alguém'} te desafiou no Trivia VLR!`,
    'Mesmas perguntas pra nós dois — ganha quem pensar nas respostas mais raras.',
    url,
  ].join('\n');
}

/** Resultado do duelo, sem spoiler (só placar e quadradinhos). */
export function duelText(
  me: { name: string; results: PromptResult[] },
  them: { name: string; results: PromptResult[] },
  url: string,
): string {
  const a = totalPoints(me.results);
  const b = totalPoints(them.results);
  const headline = a === b ? 'Empate!' : `${a > b ? me.name : them.name} venceu!`;
  return [
    `⚔️ Trivia VLR 1x1 · ${headline}`,
    `${squaresOf(me.results)} ${me.name} · ${formatPoints(a)}`,
    `${squaresOf(them.results)} ${them.name} · ${formatPoints(b)}`,
    'Jogue as mesmas perguntas:',
    url,
  ].join('\n');
}
