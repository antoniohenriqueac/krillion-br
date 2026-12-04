/**
 * Pontuação por raridade.
 *
 * `rarity` é a % (estimada) de jogadores que dariam a resposta.
 * Quanto menor a %, mais pontos — até 1000 por prompt (7000 por partida).
 *
 * As faixas são lineares dentro de cada zona e arredondadas para dezenas:
 *   Lendária  0–2%   → 1000–900
 *   Rara      2–8%   →  899–700
 *   Incomum   8–20%  →  699–400
 *   Comum     20%+   →  399–100 (piso de 100 a partir de 50%)
 */

export const MAX_POINTS_PER_PROMPT = 1000;
export const PROMPTS_PER_GAME = 7;
export const MAX_POINTS_PER_GAME = MAX_POINTS_PER_PROMPT * PROMPTS_PER_GAME;
export const SECONDS_PER_PROMPT = 30;
/** Usar a dica reduz os pontos do prompt em 20%. */
export const HINT_MULTIPLIER = 0.8;

export type TierId = 'lendaria' | 'rara' | 'incomum' | 'comum';

export interface Tier {
  id: TierId;
  name: string;
  /** Limite superior de raridade (%) da faixa, inclusivo. */
  maxRarity: number;
  /** Pontos no início (mais raro) e no fim (mais comum) da faixa. */
  pointsHigh: number;
  pointsLow: number;
  emoji: string;
}

export const TIERS: Tier[] = [
  { id: 'lendaria', name: 'Lendária', maxRarity: 2, pointsHigh: 1000, pointsLow: 900, emoji: '🟨' },
  { id: 'rara', name: 'Rara', maxRarity: 8, pointsHigh: 899, pointsLow: 700, emoji: '🟪' },
  { id: 'incomum', name: 'Incomum', maxRarity: 20, pointsHigh: 699, pointsLow: 400, emoji: '🟦' },
  { id: 'comum', name: 'Comum', maxRarity: 50, pointsHigh: 399, pointsLow: 100, emoji: '🟩' },
];

export const MISS_EMOJI = '⬛';

export function tierFor(rarity: number): Tier {
  for (const t of TIERS) if (rarity <= t.maxRarity) return t;
  return TIERS[TIERS.length - 1];
}

/** Pontos base (sem dica) para uma resposta com a raridade dada. */
export function pointsForRarity(rarity: number): number {
  const r = Math.max(0, rarity);
  let lower = 0;
  for (const t of TIERS) {
    if (r <= t.maxRarity || t === TIERS[TIERS.length - 1]) {
      const span = t.maxRarity - lower;
      const pos = Math.min(1, Math.max(0, (r - lower) / span));
      const pts = t.pointsHigh - pos * (t.pointsHigh - t.pointsLow);
      return Math.round(pts / 10) * 10;
    }
    lower = t.maxRarity;
  }
  return TIERS[TIERS.length - 1].pointsLow;
}

/** Pontos finais de um prompt. */
export function scoreAnswer(rarity: number, usedHint: boolean): number {
  const base = pointsForRarity(rarity);
  const pts = usedHint ? Math.round((base * HINT_MULTIPLIER) / 10) * 10 : base;
  return Math.min(MAX_POINTS_PER_PROMPT, pts);
}

export function formatPoints(n: number): string {
  return n.toLocaleString('pt-BR');
}

/** "3.5%" → "3,5%"; valores < 1 mostram uma casa decimal. */
export function formatRarity(r: number): string {
  const digits = r < 10 && !Number.isInteger(r) ? 1 : 0;
  return `${r.toLocaleString('pt-BR', { maximumFractionDigits: digits, minimumFractionDigits: 0 })}%`;
}
