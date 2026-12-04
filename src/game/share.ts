import { dailyNumber, formatDateBR } from './daily';
import { MAX_POINTS_PER_GAME, MISS_EMOJI, formatPoints, tierFor } from './scoring';
import type { GameRecord } from './storage';

export const SITE_URL = 'https://antoniohenriqueac.github.io/krillion-br/';

/**
 * Texto de compartilhamento SEM spoiler: pontuação, acertos, faixas
 * (quadradinhos coloridos) e data/modo. Nunca inclui respostas nem perguntas.
 */
export function shareText(rec: GameRecord, categoryName?: string): string {
  const squares = rec.results
    .map((r) => (r.answerId && r.rarity !== null ? tierFor(r.rarity).emoji : MISS_EMOJI))
    .join('');
  const hits = rec.results.filter((r) => r.answerId).length;
  const hints = rec.results.filter((r) => r.usedHint).length;
  const legend = rec.results.filter((r) => r.answerId && r.rarity !== null && tierFor(r.rarity).id === 'lendaria').length;

  let title: string;
  if (rec.mode === 'diaria') title = `Krillion BR #${dailyNumber(rec.key)} · ${formatDateBR(rec.key)}`;
  else if (rec.mode === 'arquivo') title = `Krillion BR #${dailyNumber(rec.key)} (arquivo) · ${formatDateBR(rec.key)}`;
  else if (rec.mode === 'categoria') title = `Krillion BR · ${categoryName ?? rec.key}`;
  else title = 'Krillion BR · Ilimitado';

  const extras = [`${hits}/${rec.results.length} acertos`];
  if (legend) extras.push(`${legend} lendária${legend > 1 ? 's' : ''}`);
  if (hints) extras.push(`💡${hints}`);

  return [
    title,
    `🎯 ${formatPoints(rec.score)} / ${formatPoints(MAX_POINTS_PER_GAME)}`,
    squares,
    extras.join(' · '),
    SITE_URL,
  ].join('\n');
}
