import type { PromptWithCategory } from '../data';
import { formatPoints, formatRarity, pointsForRarity, tierFor, TIERS } from '../game/scoring';

export function esc(s: string): string {
  return s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export function tierBadge(rarity: number): string {
  const t = tierFor(rarity);
  return `<span class="tier tier-${t.id}">${t.name}</span>`;
}

/** Tabela com todas as respostas de um prompt, das mais comuns (mais óbvias) para as mais raras. */
export function answersTable(prompt: PromptWithCategory, highlightId: string | null, open = false): string {
  const sorted = [...prompt.answers].sort((a, b) => b.rarity - a.rarity);
  const rows = sorted
    .map((a) => {
      const t = tierFor(a.rarity);
      const mine = a.id === highlightId;
      return `<li class="ans tier-bg-${t.id}${mine ? ' mine' : ''}">
        <span class="ans-name">${esc(a.name)}${mine ? ' <span class="you">você</span>' : ''}</span>
        <span class="ans-meta"><span class="ans-pct">${formatRarity(a.rarity)}</span>
        <span class="ans-pts">${formatPoints(pointsForRarity(a.rarity))}</span></span>
      </li>`;
    })
    .join('');
  return `<details class="answers"${open ? ' open' : ''}>
    <summary>Ver todas as ${prompt.answers.length} respostas válidas</summary>
    <ul class="ans-list">${rows}</ul>
    <p class="fine">% = estimativa de quantos jogadores dariam essa resposta (não é dado real).</p>
  </details>`;
}

/** Legenda com as zonas de pontuação. */
export function zonesLegend(compact = false): string {
  let lower = 0;
  const items = TIERS.map((t) => {
    const range = t.id === 'comum' ? `mais de ${lower}%` : `${lower === 0 ? 'até' : `${lower}–`}${lower === 0 ? ' ' : ''}${t.maxRarity}%`;
    lower = t.maxRarity;
    return `<li class="zone tier-bg-${t.id}">
      <span class="tier tier-${t.id}">${t.name}</span>
      <span class="zone-range">${range}</span>
      <span class="zone-pts">${t.pointsLow}–${formatPoints(t.pointsHigh)} pts</span>
    </li>`;
  }).join('');
  return `<ul class="zones${compact ? ' compact' : ''}" aria-label="Zonas de pontuação">${items}</ul>`;
}
