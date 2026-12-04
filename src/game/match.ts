import type { Answer } from '../data/types';

/**
 * Normaliza um texto para comparação: minúsculas, sem acentos,
 * só letras e números (espaços, hífens e pontuação removidos).
 * "Kay/O" → "kayo", "Ômen" → "omen", "Fúria do Caçador" → "furiadocacador".
 */
export function normalize(text: string): string {
  return text
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]/g, '');
}

/**
 * Distância de edição (Damerau-Levenshtein "optimal string alignment"):
 * inserção, remoção, substituição e troca de duas letras vizinhas contam 1.
 */
export function editDistance(a: string, b: string, max = Infinity): number {
  if (a === b) return 0;
  const la = a.length;
  const lb = b.length;
  if (Math.abs(la - lb) > max) return max + 1;
  if (la === 0) return lb;
  if (lb === 0) return la;
  let prevPrev: number[] = new Array(lb + 1).fill(0);
  let prev: number[] = Array.from({ length: lb + 1 }, (_, j) => j);
  for (let i = 1; i <= la; i++) {
    const cur: number[] = new Array(lb + 1);
    cur[0] = i;
    let rowMin = cur[0];
    for (let j = 1; j <= lb; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      let v = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + cost);
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        v = Math.min(v, prevPrev[j - 2] + 1);
      }
      cur[j] = v;
      if (v < rowMin) rowMin = v;
    }
    if (rowMin > max) return max + 1;
    prevPrev = prev;
    prev = cur;
  }
  return prev[lb];
}

/** Quantos erros de digitação toleramos para uma chave de tamanho `len`. */
export function typoTolerance(len: number): number {
  if (len <= 3) return 0; // "KJ", "Op", "TL": precisa ser exato
  if (len <= 7) return 1;
  return 2;
}

/** Todas as formas aceitas de uma resposta (nome + aliases), normalizadas. */
export function answerKeys(answer: Answer): string[] {
  const keys = [answer.name, ...(answer.aliases ?? [])].map(normalize).filter(Boolean);
  return [...new Set(keys)];
}

export type MatchResult =
  | { kind: 'match'; answer: Answer; exact: boolean }
  | { kind: 'suggest'; answer: Answer }
  | { kind: 'none' };

/**
 * Tenta casar a entrada do jogador com uma resposta válida.
 * 1. Igualdade exata (normalizada) com nome ou alias → acerto.
 * 2. Distância de edição dentro da tolerância → acerto (typo).
 * 3. Distância um pouco maior → sugestão "Você quis dizer…?".
 */
export function matchAnswer(input: string, answers: Answer[]): MatchResult {
  const q = normalize(input);
  if (!q) return { kind: 'none' };

  for (const a of answers) {
    if (answerKeys(a).includes(q)) return { kind: 'match', answer: a, exact: true };
  }

  let best: { answer: Answer; dist: number; tol: number } | null = null;
  for (const a of answers) {
    for (const key of answerKeys(a)) {
      const tol = typoTolerance(Math.min(key.length, q.length));
      const suggestTol = Math.max(tol + 1, Math.floor(key.length * 0.4));
      const d = editDistance(q, key, suggestTol);
      if (d > suggestTol) continue;
      if (!best || d - tol < best.dist - best.tol || (d - tol === best.dist - best.tol && d < best.dist)) {
        best = { answer: a, dist: d, tol };
      }
    }
  }
  if (!best) return { kind: 'none' };
  if (best.dist <= best.tol) return { kind: 'match', answer: best.answer, exact: false };
  return { kind: 'suggest', answer: best.answer };
}
