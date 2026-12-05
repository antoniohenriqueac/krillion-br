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
  const row = (a: (typeof sorted)[number]) => {
    const t = tierFor(a.rarity);
    const mine = a.id === highlightId;
    return `<li class="ans tier-bg-${t.id}${mine ? ' mine' : ''}">
        <span class="ans-name">${esc(a.name)}${mine ? ' <span class="you">você</span>' : ''}</span>
        <span class="ans-meta"><span class="ans-pct">${formatRarity(a.rarity)}</span>
        <span class="ans-pts">${formatPoints(pointsForRarity(a.rarity))}</span></span>
      </li>`;
  };
  // Listas grandes (ex.: skins com 100+ coleções): mostra as 20 mais comuns
  // (mais a resposta do jogador, se estiver fora delas) e esconde o resto.
  const LIMIT = 20;
  let visible = sorted;
  let hidden: typeof sorted = [];
  if (sorted.length > LIMIT + 4) {
    visible = sorted.slice(0, LIMIT);
    hidden = sorted.slice(LIMIT);
    const mineIdx = hidden.findIndex((a) => a.id === highlightId);
    if (mineIdx !== -1) visible = [...visible, ...hidden.splice(mineIdx, 1)];
  }
  const more = hidden.length
    ? `<details class="ans-more"><summary>Mostrar mais ${hidden.length} respostas (mais raras)</summary>
        <ul class="ans-list">${hidden.map(row).join('')}</ul></details>`
    : '';
  return `<details class="answers"${open ? ' open' : ''}>
    <summary>Ver todas as ${prompt.answers.length} respostas válidas</summary>
    <ul class="ans-list">${visible.map(row).join('')}</ul>${more}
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

export const REPO_URL = 'https://github.com/antoniohenriqueac/trivia-vlr';

/**
 * Link "Faltou uma resposta?" que abre um issue no GitHub já preenchido com a
 * pergunta e o que o jogador digitou. Assim as listas vão sendo completadas com o uso.
 */
export function reportLink(prompt: PromptWithCategory, guesses: string[]): string {
  const title = `Resposta faltando: ${prompt.id}`;
  const body = [
    `**Pergunta:** ${prompt.question} (\`${prompt.id}\`)`,
    '',
    `**O que eu digitei:** ${guesses.length ? guesses.map((g) => `\`${g}\``).join(', ') : '(escreva aqui)'}`,
    '',
    '**Por que deveria valer (fonte, se tiver):**',
    '',
  ].join('\n');
  const url = `${REPO_URL}/issues/new?${new URLSearchParams({ title, body, labels: 'resposta-faltando' })}`;
  return `<p class="report">Achou que sua resposta devia valer?
    <a href="${esc(url)}" target="_blank" rel="noopener">Avise aqui</a> — a lista é atualizada.</p>`;
}

/** Compartilha pelo menu nativo (celular) ou copia para a área de transferência, avisando em `status`. */
export async function shareOrCopy(text: string, status: HTMLElement): Promise<void> {
  try {
    if (navigator.share && matchMedia('(pointer: coarse)').matches) {
      await navigator.share({ text });
      return;
    }
    await navigator.clipboard.writeText(text);
    status.textContent = 'Copiado! Cole onde quiser.';
  } catch {
    status.textContent = 'Não deu para copiar automaticamente — selecione o texto acima.';
  }
}
