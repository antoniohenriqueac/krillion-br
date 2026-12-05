import { dailyNumber } from '../game/daily';
import { MAX_PALPITES } from '../game/jogador';
import { MAX_TENTATIVAS } from '../game/top5';
import { RODADAS_DIARIA } from '../game/maiormenor';
import { formatPoints } from '../game/scoring';
import type { Store } from '../game/storage';
import { esc } from './html';

/**
 * Menu de modos da tela inicial. Para plugar um modo novo (Top 5, desafio
 * diário, ranking, multiplayer…), adicione um item em MODES e uma rota em main.ts.
 */
export interface GameMode {
  id: string;
  href: string;
  emoji: string;
  name: string;
  desc: string;
  /** Selo opcional, ex.: "Novo". */
  badge?: string;
  /** Matiz (0–360) do destaque do card. */
  hue: number;
  /** Situação de hoje, ex.: "Hoje: 4/8" ou "Diária #5 disponível". */
  status: (store: Store, today: string) => string;
}

export const MODES: GameMode[] = [
  {
    id: 'trivia',
    href: '#/diaria',
    emoji: '🎯',
    name: 'Trivia diária',
    desc: 'Respostas raras valem mais. 7 rounds de 30 segundos.',
    hue: 352,
    status: (store, today) => {
      const rec = store.dailies[today];
      return rec ? `Hoje: ${formatPoints(rec.score)} pts ✓` : `Diária #${dailyNumber(today)} disponível`;
    },
  },
  {
    id: 'jogador',
    href: '#/jogador',
    emoji: '🕵️',
    name: 'Jogador do dia',
    desc: `Adivinhe o pro player secreto do VCT em até ${MAX_PALPITES} palpites.`,
    hue: 205,
    status: (store, today) => {
      const rec = store.jogador.dailies[today];
      if (rec) return `Hoje: ${rec.won ? rec.guesses.length : 'X'}/${MAX_PALPITES} ${rec.won ? '✓' : ''}`.trim();
      const n = store.jogador.daily?.key === today ? store.jogador.daily.guesses.length : 0;
      return n ? `Em andamento · ${n}/${MAX_PALPITES} palpites` : 'Jogador de hoje disponível';
    },
  },
  {
    id: 'top5',
    href: '#/top5',
    emoji: '🏆',
    name: 'Top 5',
    desc: `Coloque em ordem os 5 melhores de uma estatística do VCT em até ${MAX_TENTATIVAS} tentativas.`,
    hue: 42,
    status: (store, today) => {
      const rec = store.top5.dailies[today];
      if (rec) return `Hoje: ${rec.won ? rec.guesses.length : 'X'}/${MAX_TENTATIVAS} ${rec.won ? '✓' : ''}`.trim();
      const n = store.top5.daily?.key === today ? store.top5.daily.guesses.length : 0;
      return n ? `Em andamento · ${n}/${MAX_TENTATIVAS} tentativas` : 'Top 5 de hoje disponível';
    },
  },
  {
    id: 'maior-menor',
    href: '#/maior-ou-menor',
    emoji: '📈',
    name: 'Maior ou menor',
    desc: `Quem teve o número maior? ${RODADAS_DIARIA} comparações de estatísticas do VCT — errou, acabou.`,
    badge: 'Novo',
    hue: 150,
    status: (store, today) => {
      const rec = store.maiorMenor.dailies[today];
      if (rec) return `Hoje: ${rec.score}/${RODADAS_DIARIA} ✓`;
      const n = store.maiorMenor.daily?.key === today ? store.maiorMenor.daily.palpites.length : 0;
      return n ? `Em andamento · ${n}/${RODADAS_DIARIA}` : 'Sequência de hoje disponível';
    },
  },
  {
    id: 'desafio',
    href: '#/desafio',
    emoji: '⚔️',
    name: 'Desafio 1x1',
    desc: 'Jogue, mande o link e veja quem pensa mais raro nas mesmas perguntas.',
    hue: 268,
    status: (store) => {
      const n = Object.keys(store.challenges).length;
      return n ? `${n} desafio${n > 1 ? 's' : ''} aceito${n > 1 ? 's' : ''}` : 'Desafie um amigo';
    },
  },
];

export function modesMenu(store: Store, today: string): string {
  const cards = MODES.map(
    (m) => `<a class="mode" href="${esc(m.href)}" style="--hue:${m.hue}">
      <span class="mode-emoji" aria-hidden="true">${m.emoji}</span>
      <span class="mode-body">
        <span class="mode-name">${esc(m.name)}${m.badge ? ` <span class="mode-badge">${esc(m.badge)}</span>` : ''}</span>
        <span class="mode-desc">${esc(m.desc)}</span>
        <span class="mode-status">${esc(m.status(store, today))}</span>
      </span>
      <span class="mode-go" aria-hidden="true">→</span>
    </a>`,
  ).join('');
  return `<nav class="modes" aria-label="Modos de jogo">${cards}</nav>
    <p class="fine modes-soon">Em breve: ranking e multiplayer.</p>`;
}
