import { formatDateBR } from '../game/daily';
import { formatPoints, formatRarity } from '../game/scoring';
import {
  flushQueue,
  getAccount,
  getDayStats,
  getLeaderboard,
  isQueued,
  onlineEnabled,
  refreshMyDay,
  renameAccount,
  sentResult,
  type Leaderboard,
  type LeaderboardEntry,
  type LeaderboardMode,
  type Period,
  type ServerResult,
} from '../online/api';
import { MODE_LABEL, type RankedMode } from '../online/payload';
import { esc } from './html';

/**
 * Telas do ranking global. Todas degradam em silêncio: sem VITE_API_URL o
 * painel nem aparece; com a API fora do ar, avisa e mantém a pontuação local.
 */

const NICK_MAX = 20;

/**
 * "Você aparece como Sova 4821 · Trocar apelido". O apelido automático é criado no
 * primeiro envio; aqui a pessoa troca pelo dela quando quiser.
 */
function nickBox(id: string): string {
  const acc = getAccount();
  if (!acc) return '';
  const hint = acc.auto ? ' <span class="fine">(automático)</span>' : '';
  return `<div class="rk-nickbox" data-rk-nickbox>
      <p class="rk-as">Você aparece como <b data-rk-name>${esc(acc.nickname)}</b>${hint} ·
        <button type="button" class="link-btn" data-act="rename"${acc.auto ? ' data-auto' : ''}>${acc.auto ? 'Escolher meu apelido' : 'Trocar apelido'}</button></p>
      <form class="guess rk-form" data-rk-nick autocomplete="off" hidden>
        <label class="sr-only" for="${id}">Novo apelido no ranking</label>
        <input id="${id}" type="text" placeholder="Novo apelido (3 a 20 letras)" minlength="3" maxlength="${NICK_MAX}"
          value="${acc.auto ? '' : esc(acc.nickname)}" autocomplete="off" autocapitalize="off" spellcheck="false" enterkeyhint="done" required />
        <button class="btn primary" type="submit">Salvar</button>
      </form>
      <p class="fine" role="status" data-rk-msg></p>
    </div>`;
}

function wireNickBox(root: HTMLElement, onChange: () => void) {
  const box = root.querySelector<HTMLElement>('[data-rk-nickbox]');
  if (!box) return;
  const form = box.querySelector<HTMLFormElement>('[data-rk-nick]')!;
  const msg = box.querySelector<HTMLElement>('[data-rk-msg]')!;
  const input = form.querySelector('input')!;
  box.querySelector('[data-act="rename"]')!.addEventListener('click', () => {
    form.hidden = !form.hidden;
    msg.textContent = form.hidden ? '' : 'Sem cadastro nem e-mail: o apelido fica salvo neste navegador.';
    if (!form.hidden) input.focus();
  });
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const btn = form.querySelector('button')!;
    btn.disabled = true;
    msg.textContent = 'Salvando…';
    const r = await renameAccount(input.value);
    btn.disabled = false;
    if (!r.ok) {
      msg.textContent = r.error.charAt(0).toUpperCase() + r.error.slice(1) + '.';
      input.focus();
      return;
    }
    onChange();
  });
}

const rankLine = (r: ServerResult) =>
  r.rank
    ? `<b>#${r.rank}</b> de ${formatPoints(r.totalPlayers)} jogador${r.totalPlayers === 1 ? '' : 'es'} hoje`
    : 'posição ainda sendo calculada';

/**
 * Painel "Ranking global" no fim de uma diária (Trivia, Jogador do dia, Top 5).
 * Não pede nada: a partida vai sozinha (com apelido automático na primeira vez).
 * `onResult` recebe o resultado oficial do servidor (a Trivia usa para mostrar o % real de cada resposta).
 */
export function mountRankingPanel(
  el: HTMLElement | null,
  mode: RankedMode,
  date: string,
  onResult?: (r: ServerResult) => void,
) {
  if (!el) return;
  if (!onlineEnabled()) {
    el.remove();
    return;
  }
  el.classList.add('rk-panel');
  const title = `<p class="rk-title"><span aria-hidden="true">🏆</span> Ranking global · ${esc(MODE_LABEL[mode])}</p>`;
  let last: { r: ServerResult; overall?: { rank: number | null; totalPlayers: number } } | null = null;

  const draw = (text: string) => {
    el.innerHTML = `${title}<p class="muted" data-rk-body>${text}</p>${nickBox(`rk-nick-${mode}`)}`;
    wireNickBox(el, () => draw(last ? body(last.r, last.overall) : text));
  };

  const render = async () => {
    const cached = sentResult(mode, date);
    draw(cached ? body(cached) : 'Enviando sua partida…');
    await flushQueue();
    const day = await refreshMyDay(date);
    const fresh = day?.results.find((r) => r.mode === mode) ?? sentResult(mode, date);
    if (fresh) {
      last = { r: fresh, overall: day?.overall };
      draw(body(fresh, day?.overall));
      onResult?.(fresh);
    } else if (isQueued(mode, date)) {
      draw('Ranking fora do ar agora. Sua pontuação local está salva e a partida será enviada depois.');
    } else {
      draw('Esta partida não entrou no ranking (foi jogada antes do ranking existir, ou fora do prazo).');
    }
  };

  const body = (r: ServerResult, overall?: { rank: number | null; totalPlayers: number }) => {
    const pts =
      mode === 'trivia_daily'
        ? `${formatPoints(r.rawScore ?? 0)} pts com a raridade real (${formatPoints(r.score)}/1.000 no ranking)`
        : `${formatPoints(r.score)}/1.000 pts no ranking`;
    const prov =
      mode === 'trivia_daily' && !r.final
        ? '<br><span class="fine">Provisório: a raridade real muda conforme mais gente joga e fecha à meia-noite (com 2h de tolerância).</span>'
        : '';
    const geral = overall?.rank ? `<br>Geral do dia (todos os jogos): <b>#${overall.rank}</b> de ${formatPoints(overall.totalPlayers)}.` : '';
    return `${rankLine(r)} · ${pts}.${geral}${prov}
      <br><a href="#/ranking/${tabOf(mode)}">Ver ranking completo →</a>`;
  };

  void render();
}

/** Mostra, em cada round do resultado da Trivia, o % REAL de quem deu a mesma resposta. */
export function annotateTriviaRounds(root: HTMLElement, r: ServerResult) {
  for (const round of r.rounds ?? []) {
    const slot = root.querySelector<HTMLElement>(`[data-real="${CSS.escape(round.promptId)}"]`);
    if (!slot) continue;
    if (!round.answerId) {
      slot.innerHTML = round.flag ? `<span class="fine">Não contou no ranking: ${esc(round.flag)}.</span>` : '';
      continue;
    }
    const n = r.submissions ?? 0;
    const pct = round.pct ?? 0;
    const txt = r.usingEstimate
      ? `📊 ${formatPoints(round.count)} de ${formatPoints(n)} jogadores deram essa resposta hoje (ainda são poucos: vale a raridade estimada).`
      : `📊 ${pct < 10 ? 'Só ' : ''}<b>${formatRarity(Math.round(pct * 10) / 10)}</b> dos ${formatPoints(n)} jogadores de hoje responderam isso → <b>${formatPoints(round.points)} pts</b> no ranking.`;
    slot.innerHTML = txt;
  }
}

/** Respostas mais dadas hoje em cada round (só depois de jogar — o servidor bloqueia antes). */
export async function annotateTriviaStats(root: HTMLElement, date: string) {
  const r = await getDayStats(date);
  if (!r.ok) return;
  for (const round of r.data.rounds) {
    const slot = root.querySelector<HTMLElement>(`[data-top="${CSS.escape(round.promptId)}"]`);
    if (!slot || !r.data.submissions) continue;
    const top = round.answers.filter((a) => a.count > 0).slice(0, 3);
    if (!top.length) continue;
    slot.innerHTML = `Mais respondidas hoje: ${top.map((a) => `${esc(a.name)} <b>${formatRarity(Math.round(a.pct))}</b>`).join(' · ')}`;
  }
}

// ------------------------------------------------------------------ página Ranking

const TABS: { slug: string; mode: LeaderboardMode; label: string }[] = [
  { slug: 'geral', mode: 'all', label: 'Geral' },
  { slug: 'trivia', mode: 'trivia_daily', label: 'Trivia' },
  { slug: 'jogador', mode: 'jogador_do_dia', label: 'Jogador do dia' },
  { slug: 'top5', mode: 'top5', label: 'Top 5' },
];
const PERIODS: { slug: string; period: Period; label: string }[] = [
  { slug: 'hoje', period: 'day', label: 'Hoje' },
  { slug: 'semana', period: 'week', label: 'Semana' },
  { slug: 'sempre', period: 'all', label: 'Desde o início' },
];
const tabOf = (mode: RankedMode) => TABS.find((t) => t.mode === mode)!.slug;

export function rankingTabs(tabSlug?: string, periodSlug?: string) {
  const tab = TABS.find((t) => t.slug === tabSlug) ?? TABS[0];
  const per = PERIODS.find((p) => p.slug === periodSlug) ?? PERIODS[0];
  return { tab, per };
}

function row(e: LeaderboardEntry): string {
  const medal = e.rank === 1 ? '🥇' : e.rank === 2 ? '🥈' : e.rank === 3 ? '🥉' : '';
  return `<li class="rk-row${e.me ? ' rk-me' : ''}">
    <span class="rk-pos">${medal || `#${e.rank}`}</span>
    <span class="rk-nick">${esc(e.nickname)}${e.me ? ' <span class="you">você</span>' : ''}</span>
    <span class="rk-days">${e.days} dia${e.days === 1 ? '' : 's'}</span>
    <b class="rk-pts">${formatPoints(e.score)}</b>
  </li>`;
}

export function mountRankingPage(main: HTMLElement, tabSlug?: string, periodSlug?: string): () => void {
  const { tab, per } = rankingTabs(tabSlug, periodSlug);
  let alive = true;
  const tabsHtml = TABS.map(
    (t) =>
      `<a class="rk-tab" href="#/ranking/${t.slug}/${per.slug}"${t === tab ? ' aria-current="page"' : ''}>${esc(t.label)}</a>`,
  ).join('');
  const perHtml = PERIODS.map(
    (p) =>
      `<a class="rk-chip" href="#/ranking/${tab.slug}/${p.slug}"${p === per ? ' aria-current="true"' : ''}>${esc(p.label)}</a>`,
  ).join('');
  const explain =
    tab.mode === 'all'
      ? 'Soma dos três jogos diários. Cada jogo vale de 0 a 1.000 pontos por dia, para nenhum dominar o outro.'
      : tab.mode === 'trivia_daily'
        ? 'Pontos da Trivia diária com a raridade REAL: quanto menos gente deu a sua resposta, mais ela vale (0 a 1.000 por dia; 1.000 = 7.000 pts na partida).'
        : tab.mode === 'jogador_do_dia'
          ? 'Acertar o jogador em 1 palpite vale 1.000; cada palpite a mais tira 100 (8 palpites = 300). Errar vale 0.'
          : 'Acertar a ordem na 1ª/2ª/3ª/4ª tentativa vale 1.000/800/600/400. Errar vale 50 por posição certa na melhor tentativa.';

  main.innerHTML = `<section class="card">
    <p class="eyebrow">Ranking global</p>
    <h1>🏆 Ranking</h1>
    <nav class="rk-tabs" aria-label="Jogo">${tabsHtml}</nav>
    <nav class="rk-chips" aria-label="Período">${perHtml}</nav>
    <p class="fine">${esc(explain)} Só as diárias contam — modo livre, ilimitado, arquivo e categoria ficam de fora.</p>
    <div data-rk-account></div>
    <div data-rk-board aria-live="polite"><p class="muted">Carregando…</p></div>
  </section>`;

  const board = main.querySelector<HTMLElement>('[data-rk-board]')!;
  const accountBox = main.querySelector<HTMLElement>('[data-rk-account]')!;

  if (!onlineEnabled()) {
    board.innerHTML = `<p class="muted">O ranking global não está ativo nesta versão do site. Todos os jogos funcionam
      normalmente, com a pontuação salva no seu navegador. <a href="#/estatisticas">Ver suas estatísticas →</a></p>`;
    return () => {};
  }

  const drawAccount = () => {
    accountBox.innerHTML = getAccount()
      ? nickBox('rk-nick-page')
      : `<p class="fine">Termine uma diária (Trivia, Jogador do dia ou Top 5) e você entra no ranking automaticamente,
          com um apelido que pode trocar depois. Sem cadastro.</p>`;
    wireNickBox(accountBox, () => {
      drawAccount();
      void load();
    });
  };

  const load = async () => {
    await flushQueue();
    const r = await getLeaderboard(tab.mode, per.period);
    if (!alive) return;
    if (!r.ok) {
      board.innerHTML = `<p class="muted">Ranking fora do ar agora. Os jogos continuam funcionando — sua pontuação fica salva e
        é enviada depois.</p>`;
      return;
    }
    board.innerHTML = renderBoard(r.data);
  };

  drawAccount();
  void load();
  return () => {
    alive = false;
  };
}

function renderBoard(b: Leaderboard): string {
  const range = b.from === b.to ? formatDateBR(b.to) : `${formatDateBR(b.from)} a ${formatDateBR(b.to)}`;
  if (!b.entries.length) {
    return `<p class="muted">Ninguém pontuou ainda em ${esc(range)}. Seja o primeiro!</p>`;
  }
  const meOutside = b.me && !b.entries.some((e) => e.me) ? `<li class="rk-gap" aria-hidden="true">…</li>${row(b.me)}` : '';
  const mine = b.me
    ? `<p class="rk-mine">Sua posição: <b>#${b.me.rank}</b> de ${formatPoints(b.totalPlayers)} · ${formatPoints(b.me.score)} pts</p>`
    : getAccount()
      ? '<p class="fine">Você ainda não pontuou neste período.</p>'
      : '';
  return `${mine}
    <p class="fine">${esc(range)} · ${formatPoints(b.totalPlayers)} jogador${b.totalPlayers === 1 ? '' : 'es'}${
      !b.provisional
        ? ''
        : b.mode === 'jogador_do_dia' || b.mode === 'top5'
          ? ' · parcial (o dia ainda está aberto)'
          : ' · parcial (a raridade real da Trivia muda até o dia fechar)'
    }</p>
    <ol class="rk-list">${b.entries.map(row).join('')}${meOutside}</ol>`;
}
