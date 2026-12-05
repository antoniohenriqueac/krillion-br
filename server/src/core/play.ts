import { METRICAS } from '../../../src/data/top5';
import { MM_ROTULO, mmFormata, type MMTema } from '../../../src/data/maiormenor';
import type { PlayerCard, ProPlayer } from '../../../src/data/players';
import type { PromptWithCategory } from '../../../src/data/catalog';
import type { Top5Round } from '../../../src/data/top5';
import { playerById } from '../../data/players';
import { MAX_PALPITES, acertou, compararPalpite, idadeEm, type Celula } from '../../../src/game/jogador';
import { matchAnswer } from '../../../src/game/match';
import { RODADAS_DIARIA, acertos, type MMItem, type Palpite } from '../../../src/game/maiormenor';
import { MAX_TENTATIVAS, avaliarOrdem, codificar, ordemCerta, type Ordem } from '../../../src/game/top5';
import { LETRAS, lettersToOrder } from './puzzles';
import { MAX_INPUT } from './trivia';

/**
 * Regras de "o que o servidor mostra e quando" nos jogos solo. Tudo puro:
 * recebe o conteúdo já sorteado (core/dailies.ts) e as jogadas do cliente,
 * confere com as regras compartilhadas de src/game e devolve SÓ o que pode
 * aparecer na tela naquele momento. A resposta de uma rodada nunca sai antes
 * de a rodada acabar.
 */

// ------------------------------------------------------------------ Trivia

/** Pergunta sem gabarito (só a contagem de respostas válidas, que o site sempre mostrou). */
export interface PublicPrompt {
  id: string;
  question: string;
  hint: string;
  categoryId: string;
  categoryName: string;
  categoryEmoji: string;
  answerCount: number;
}

export interface PublicAnswer {
  id: string;
  name: string;
  rarity: number;
}

export const publicPrompt = (p: PromptWithCategory): PublicPrompt => ({
  id: p.id,
  question: p.question,
  hint: p.hint,
  categoryId: p.categoryId,
  categoryName: p.categoryName,
  categoryEmoji: p.categoryEmoji,
  answerCount: p.answers.length,
});

/** Gabarito de uma pergunta: só depois que a rodada termina. */
export const publicAnswers = (p: PromptWithCategory): PublicAnswer[] => p.answers.map((a) => ({ id: a.id, name: a.name, rarity: a.rarity }));

export type TriviaAnswerResult =
  | { kind: 'match'; answer: PublicAnswer; answers: PublicAnswer[] }
  | { kind: 'suggest'; name: string }
  | { kind: 'none' }
  | { kind: 'invalid'; error: string };

/**
 * Confere um palpite. Errou: só "não vale" (ou "Você quis dizer X?", como o site sempre fez).
 * Acertou: a rodada acaba, então já vem a resposta aceita e a lista completa.
 * `confirm` = o jogador clicou no "Você quis dizer…?" (o servidor confere de novo).
 */
export function triviaAnswer(p: PromptWithCategory, text: unknown, confirm: unknown): TriviaAnswerResult {
  const t = typeof text === 'string' ? text.trim() : '';
  if (!t || t.length > MAX_INPUT) return { kind: 'invalid', error: 'resposta vazia ou longa demais' };
  const m = matchAnswer(t, p.answers);
  const accepted = m.kind === 'match' || (m.kind === 'suggest' && confirm === true) ? m.answer : null;
  if (accepted) {
    return { kind: 'match', answer: { id: accepted.id, name: accepted.name, rarity: accepted.rarity }, answers: publicAnswers(p) };
  }
  return m.kind === 'suggest' ? { kind: 'suggest', name: m.answer.name } : { kind: 'none' };
}

// ------------------------------------------------------------------ Jogador do dia

/** O que o site mostra de um jogador chutado (ou do secreto, no fim). Idade já calculada; sem data de nascimento. */
export function playerCard(p: ProPlayer, today: string): PlayerCard {
  return { id: p.id, nome: p.nome, time: p.time, pais: p.pais, funcao: p.funcao, agente: p.agente, estreia: p.estreia, idade: idadeEm(p.nascimento, today) };
}

export interface JogadorView {
  today: string;
  max: number;
  rows: { player: PlayerCard; cells: Celula[] }[];
  done: boolean;
  won: boolean;
  /** Só quando a partida acabou (acertou ou gastou os palpites). */
  secret?: PlayerCard;
}

export type Checked<T> = { ok: true; view: T } | { ok: false; error: string };

function readList(raw: unknown, max: number, what: string): string[] | string {
  if (raw === undefined || raw === null) return [];
  if (!Array.isArray(raw) || raw.length > max || !raw.every((x) => typeof x === 'string' && x.length > 0 && x.length <= 40)) {
    return `envie no máximo ${max} ${what}`;
  }
  return raw as string[];
}

/** Estado de uma partida do Jogador do dia a partir dos palpites (ids), sem revelar o secreto antes do fim. */
export function jogadorState(secret: ProPlayer, rawGuesses: unknown, today: string): Checked<JogadorView> {
  const guesses = readList(rawGuesses, MAX_PALPITES, 'palpites');
  if (typeof guesses === 'string') return { ok: false, error: guesses };
  if (new Set(guesses).size !== guesses.length) return { ok: false, error: 'palpite repetido' };
  const rows: JogadorView['rows'] = [];
  for (const id of guesses) {
    const p = playerById.get(id);
    if (!p) return { ok: false, error: 'jogador desconhecido' };
    const cells = compararPalpite(p, secret, today);
    if (rows.some((r) => acertou(r.cells))) return { ok: false, error: 'palpites depois do acerto' };
    rows.push({ player: playerCard(p, today), cells });
  }
  const won = rows.some((r) => acertou(r.cells));
  const done = won || rows.length >= MAX_PALPITES;
  return { ok: true, view: { today, max: MAX_PALPITES, rows, done, won, ...(done ? { secret: playerCard(secret, today) } : {}) } };
}

// ------------------------------------------------------------------ Top 5

export interface Top5View {
  evento: string;
  metrica: Top5Round['metrica'];
  titulo: string;
  explica: string;
  media: boolean;
  max: number;
  /** Os 5 itens na ordem inicial embaralhada, cada um com uma letra. Sem colocação nem valor. */
  items: { k: string; nome: string; time: string }[];
  attempts: { order: string; colors: ReturnType<typeof avaliarOrdem> }[];
  done: boolean;
  won: boolean;
  /** Só no fim: a ordem certa (1º → 5º), com a letra de cada item e o valor. */
  answer?: { k: string; nome: string; time: string; valor: string }[];
}

/** Estado de uma partida do Top 5. `initial[posição] = colocação real`; as tentativas chegam como letras. */
export function top5State(round: Top5Round, initial: number[], rawAttempts: unknown): Checked<Top5View> {
  const attempts = readList(rawAttempts, MAX_TENTATIVAS, 'tentativas');
  if (typeof attempts === 'string') return { ok: false, error: attempts };
  const orders: Ordem[] = [];
  for (const a of attempts) {
    const o = lettersToOrder(a, initial);
    if (!o) return { ok: false, error: 'ordem inválida' };
    if (orders.some(ordemCerta)) return { ok: false, error: 'tentativas depois do acerto' };
    if (orders.some((x) => codificar(x) === codificar(o))) return { ok: false, error: 'ordem repetida' };
    orders.push(o);
  }
  const won = orders.some(ordemCerta);
  const done = won || orders.length >= MAX_TENTATIVAS;
  const m = METRICAS[round.metrica];
  return {
    ok: true,
    view: {
      evento: round.evento,
      metrica: round.metrica,
      titulo: m.titulo,
      explica: m.explica,
      media: m.media,
      max: MAX_TENTATIVAS,
      items: initial.map((real, i) => ({ k: LETRAS[i], nome: round.itens[real][0], time: round.itens[real][1] })),
      attempts: orders.map((o, i) => ({ order: attempts[i], colors: avaliarOrdem(o) })),
      done,
      won,
      ...(done
        ? { answer: round.itens.map(([nome, time, valor], real) => ({ k: LETRAS[initial.indexOf(real)], nome, time, valor: m.formata(valor) })) }
        : {}),
    },
  };
}

// ------------------------------------------------------------------ Maior ou menor

export interface MMView {
  temaId: string;
  evento: string;
  metrica: MMTema['metrica'];
  rotulo: string;
  explica: string;
  /** Comparações da partida (diária: RODADAS_DIARIA; livre: até acabar a lista). */
  total: number;
  /** Jogadores já com o valor à mostra: a referência inicial + um por palpite respondido. */
  shown: { nome: string; time: string; valor: number; texto: string }[];
  /** Próximo jogador a comparar (valor escondido), enquanto a partida não acabou. */
  next: { nome: string; time: string } | null;
  certos: number;
  done: boolean;
  errou: boolean;
}

/**
 * Estado do Maior ou menor a partir dos palpites. O valor de cada jogador só aparece
 * depois do palpite sobre ele; o próximo vem só com nome e time.
 */
export function mmState(tema: MMTema, seq: MMItem[], rawPalpites: unknown, daily: boolean): Checked<MMView> {
  const max = daily ? RODADAS_DIARIA : Math.max(0, seq.length - 1);
  const list = readList(rawPalpites, Math.max(1, max), 'palpites');
  if (typeof list === 'string') return { ok: false, error: list };
  if (!list.every((p) => p === 'maior' || p === 'menor')) return { ok: false, error: 'palpite inválido' };
  const palpites = list as Palpite[];
  const certos = acertos(seq, palpites);
  if (certos < palpites.length - 1) return { ok: false, error: 'palpites depois do erro' };
  const errou = certos < palpites.length;
  const done = errou || palpites.length >= seq.length - 1;
  const show = (j: MMItem) => ({ nome: j[0], time: j[1], valor: j[2], texto: mmFormata(tema.metrica, j[2]) });
  const m = METRICAS[tema.metrica];
  return {
    ok: true,
    view: {
      temaId: tema.id,
      evento: tema.evento,
      metrica: tema.metrica,
      rotulo: MM_ROTULO[tema.metrica],
      explica: m.explica,
      total: seq.length - 1,
      shown: seq.slice(0, palpites.length + 1).map(show),
      next: done ? null : { nome: seq[palpites.length + 1][0], time: seq[palpites.length + 1][1] },
      certos,
      done,
      errou,
    },
  };
}
