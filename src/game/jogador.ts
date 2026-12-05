import {
  AGENTES,
  PAISES,
  TIMES,
  type ProPlayer,
} from '../data/players';
import { daysBetween, hashString, LAUNCH_DATE, seededShuffle } from './daily';
import { normalize } from './match';

/**
 * Regras do modo "Jogador do dia" (estilo Wordle/Countryle):
 * adivinhe o pro player secreto em até MAX_PALPITES tentativas. Cada palpite
 * revela, atributo por atributo, o quão perto ele está do jogador secreto.
 */

export const MAX_PALPITES = 8;

export type Cor = 'certo' | 'parcial' | 'errado';
/** 'cima' = o valor do jogador secreto é MAIOR que o do palpite; 'baixo' = menor. */
export type Seta = 'cima' | 'baixo' | null;

export const ATRIBUTOS = ['time', 'regiao', 'pais', 'funcao', 'agente', 'idade', 'estreia'] as const;
export type Atributo = (typeof ATRIBUTOS)[number];

export interface Celula {
  attr: Atributo;
  cor: Cor;
  seta: Seta;
}

/** Idade (anos completos) na data `hojeKey` (AAAA-MM-DD). */
export function idadeEm(nascimento: string, hojeKey: string): number {
  const [by, bm, bd] = nascimento.split('-').map(Number);
  const [ty, tm, td] = hojeKey.split('-').map(Number);
  return ty - by - (tm < bm || (tm === bm && td < bd) ? 1 : 0);
}

function numerico(attr: Atributo, palpite: number, secreto: number, margemParcial: number): Celula {
  const diff = secreto - palpite;
  return {
    attr,
    cor: diff === 0 ? 'certo' : Math.abs(diff) <= margemParcial ? 'parcial' : 'errado',
    seta: diff === 0 ? null : diff > 0 ? 'cima' : 'baixo',
  };
}

/**
 * Compara um palpite com o jogador secreto.
 * - Time: verde = mesmo time; amarelo = outro time da mesma liga.
 * - Região: verde ou cinza.
 * - País: verde = mesmo país; amarelo = mesmo continente.
 * - Função: verde = igual; amarelo = um dos dois é Flex.
 * - Agente: verde = mesmo agente; amarelo = agente da mesma classe.
 * - Idade: verde = igual; amarelo = até 2 anos de diferença; seta indica a direção.
 * - Estreia: verde = mesmo ano; amarelo = 1 ano de diferença; seta indica a direção.
 */
export function compararPalpite(palpite: ProPlayer, secreto: ProPlayer, hojeKey: string): Celula[] {
  const cor = (certo: boolean, parcial: boolean): Cor => (certo ? 'certo' : parcial ? 'parcial' : 'errado');
  const regiao = (p: ProPlayer) => TIMES[p.time].regiao;
  return [
    { attr: 'time', cor: cor(palpite.time === secreto.time, regiao(palpite) === regiao(secreto)), seta: null },
    { attr: 'regiao', cor: cor(regiao(palpite) === regiao(secreto), false), seta: null },
    {
      attr: 'pais',
      cor: cor(palpite.pais === secreto.pais, PAISES[palpite.pais].continente === PAISES[secreto.pais].continente),
      seta: null,
    },
    {
      attr: 'funcao',
      cor: cor(palpite.funcao === secreto.funcao, palpite.funcao === 'flex' || secreto.funcao === 'flex'),
      seta: null,
    },
    {
      attr: 'agente',
      cor: cor(palpite.agente === secreto.agente, AGENTES[palpite.agente].classe === AGENTES[secreto.agente].classe),
      seta: null,
    },
    numerico('idade', idadeEm(palpite.nascimento, hojeKey), idadeEm(secreto.nascimento, hojeKey), 2),
    numerico('estreia', palpite.estreia, secreto.estreia, 1),
  ];
}

export const acertou = (celulas: Celula[]) => celulas.every((c) => c.cor === 'certo');

/**
 * Jogador secreto do dia: a lista é embaralhada com uma semente fixa por
 * "ciclo" (um ciclo = uma passada completa pela lista), então ninguém se
 * repete antes de todos terem saído. Igual para todo mundo na mesma data
 * (a data vem de dateKeyInSaoPaulo).
 */
export function jogadorDoDia(dateKey: string, players: ProPlayer[]): ProPlayer {
  const ordenados = [...players].sort((a, b) => a.id.localeCompare(b.id));
  const dia = Math.max(0, daysBetween(LAUNCH_DATE, dateKey));
  const ciclo = Math.floor(dia / ordenados.length);
  const ordem = seededShuffle(ordenados, hashString(`jogador-do-dia|${ciclo}`));
  return ordem[dia % ordenados.length];
}

/** Jogador aleatório para o modo livre (evita repetir o anterior). */
export function jogadorAleatorio(players: ProPlayer[], evitarId?: string, rand: () => number = Math.random): ProPlayer {
  const pool = players.length > 1 ? players.filter((p) => p.id !== evitarId) : players;
  return pool[Math.floor(rand() * pool.length)];
}

const chaves = (p: ProPlayer) => [p.nome, ...(p.aliases ?? [])].map(normalize);

/** Autocomplete: prefixo primeiro, depois "contém"; ignora caixa, acentos e pontuação. */
export function buscarJogadores(query: string, players: ProPlayer[], excluirIds: string[] = [], limite = 8): ProPlayer[] {
  const q = normalize(query);
  if (!q) return [];
  const fora = new Set(excluirIds);
  const prefixo: ProPlayer[] = [];
  const contem: ProPlayer[] = [];
  for (const p of players) {
    if (fora.has(p.id)) continue;
    const ks = chaves(p);
    if (ks.some((k) => k.startsWith(q))) prefixo.push(p);
    else if (ks.some((k) => k.includes(q))) contem.push(p);
  }
  const porNome = (a: ProPlayer, b: ProPlayer) => a.nome.localeCompare(b.nome, 'pt-BR', { sensitivity: 'base' });
  return [...prefixo.sort(porNome), ...contem.sort(porNome)].slice(0, limite);
}

/** Jogador cujo nome (ou alias) é exatamente o texto digitado. */
export function jogadorExato(query: string, players: ProPlayer[]): ProPlayer | undefined {
  const q = normalize(query);
  return q ? players.find((p) => chaves(p).includes(q)) : undefined;
}

export const EMOJI_COR: Record<Cor, string> = { certo: '🟩', parcial: '🟨', errado: '⬛' };

/** Uma linha de quadradinhos por palpite (sem spoiler). */
export function gradeEmoji(linhas: Celula[][]): string {
  return linhas.map((l) => l.map((c) => EMOJI_COR[c.cor]).join('')).join('\n');
}
