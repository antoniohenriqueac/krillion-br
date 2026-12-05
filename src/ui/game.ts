import { promptById, type PromptWithCategory } from '../data';
import { matchAnswer } from '../game/match';
import {
  HINT_MULTIPLIER,
  MISS_EMOJI,
  SECONDS_PER_PROMPT,
  formatPoints,
  formatRarity,
  scoreAnswer,
  tierFor,
} from '../game/scoring';
import {
  recordGame,
  saveStore,
  type GameRecord,
  type InProgress,
  type Mode,
  type PromptResult,
  type Store,
} from '../game/storage';
import { answersTable, esc, reportLink, tierBadge, zonesLegend } from './html';
import type { Answer } from '../data/types';
import { queueResult } from '../online/api';
import { triviaPayload } from '../online/payload';

export interface GameOptions {
  mode: Mode;
  key: string;
  title: string;
  subtitle?: string;
  promptIds: string[];
  onFinish: (rec: GameRecord) => void;
}

const HINT_PCT = Math.round((1 - HINT_MULTIPLIER) * 100);

/**
 * Monta e controla uma partida. O estado é salvo em `store.inProgress`
 * a cada mudança, então dá para recarregar a página sem perder o progresso
 * (o cronômetro continua correndo pelo horário-limite salvo).
 * Retorna uma função de limpeza (para timers).
 */
export function mountGame(root: HTMLElement, store: Store, opts: GameOptions): () => void {
  const gameId = `${opts.mode}:${opts.key}`;
  let ip: InProgress;
  if (store.inProgress && store.inProgress.gameId === gameId) {
    ip = store.inProgress;
  } else {
    ip = {
      gameId,
      mode: opts.mode,
      key: opts.key,
      promptIds: opts.promptIds,
      results: [],
      deadline: null,
      usedHint: false,
      wrongGuesses: 0,
      guesses: [],
    };
    store.inProgress = ip;
    saveStore(store);
  }
  const prompts = ip.promptIds.map((id) => promptById.get(id)).filter(Boolean) as PromptWithCategory[];
  const total = prompts.length;
  let timer: number | undefined;

  const persist = () => saveStore(store);
  const stopTimer = () => {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
  };

  const current = () => prompts[ip.results.length];
  const scoreSoFar = () => ip.results.reduce((s, r) => s + r.points, 0);

  function dots(): string {
    return `<ol class="dots" aria-label="Progresso">${prompts
      .map((_, i) => {
        const r = ip.results[i];
        let cls = 'dot';
        let label = `Round ${i + 1}: ainda não jogado`;
        if (r) {
          if (r.answerId && r.rarity !== null) {
            const t = tierFor(r.rarity);
            cls += ` tier-dot-${t.id}`;
            label = `Round ${i + 1}: ${t.name}, ${r.points} pontos`;
          } else {
            cls += ' miss';
            label = `Round ${i + 1}: sem acerto`;
          }
        } else if (i === ip.results.length) cls += ' now';
        return `<li class="${cls}" title="${esc(label)}"><span class="sr-only">${esc(label)}</span></li>`;
      })
      .join('')}</ol>`;
  }

  function head(revealed = false): string {
    const idx = revealed ? ip.results.length : Math.min(ip.results.length + 1, total);
    const p = prompts[idx - 1];
    return `<div class="game-head">
      <span class="game-step">Round <b>${idx}</b>/${total}</span>
      <span class="game-cat">${esc(p.categoryEmoji)} ${esc(p.categoryName)}</span>
      <span class="game-score" aria-label="Pontuação">${formatPoints(scoreSoFar())} pts</span>
    </div>${dots()}`;
  }

  function finishPrompt(answer: Answer | null, reason: 'tempo' | 'desistiu' | null = null, input: string | null = null) {
    stopTimer();
    const p = current();
    const now = Date.now();
    const res: PromptResult = {
      promptId: p.id,
      answerId: answer?.id ?? null,
      rarity: answer?.rarity ?? null,
      points: answer ? scoreAnswer(answer.rarity, ip.usedHint) : 0,
      usedHint: ip.usedHint,
      wrongGuesses: ip.wrongGuesses,
      guesses: [...ip.guesses],
      // Para o ranking: o texto cru e os tempos (o servidor confere e pontua por conta própria).
      input: answer ? input : null,
      ...(ip.deadline !== null ? { startedAt: ip.deadline - SECONDS_PER_PROMPT * 1000, answeredAt: Math.min(now, ip.deadline) } : {}),
    };
    ip.results.push(res);
    ip.deadline = null;
    ip.usedHint = false;
    ip.wrongGuesses = 0;
    ip.guesses = [];
    persist();
    renderRevealed(res, reason);
  }

  function startPrompt() {
    ip.deadline = Date.now() + SECONDS_PER_PROMPT * 1000;
    persist();
    renderAnswering();
  }

  function finishGame() {
    stopTimer();
    const rec: GameRecord = {
      mode: ip.mode,
      key: ip.key,
      promptIds: ip.promptIds,
      results: ip.results,
      score: scoreSoFar(),
      finishedAt: Date.now(),
    };
    recordGame(store, rec);
    if (ip.mode === 'ilimitado' || ip.mode === 'categoria') {
      store.recent = [...ip.promptIds, ...store.recent.filter((id) => !ip.promptIds.includes(id))].slice(0, 80);
    }
    store.inProgress = null;
    persist();
    // Diária de hoje (inclusive via desafio 1x1 da diária): vai para a fila do ranking global.
    if (rec.mode === 'diaria') {
      const payload = triviaPayload(rec);
      if (payload) queueResult(rec.key, payload);
    }
    opts.onFinish(rec);
  }

  function renderReady() {
    const first = ip.results.length === 0;
    const body = first
      ? `<div class="ready-facts">
          <div class="fact"><b>${total}</b><span>rounds</span></div>
          <div class="fact"><b>${SECONDS_PER_PROMPT}s</b><span>por round</span></div>
          <div class="fact"><b>${formatPoints(total * 1000)}</b><span>pontos máx.</span></div>
        </div>
        <p class="lead">Digite qualquer resposta válida — quanto <b>mais rara</b>, mais pontos. Errou? Tente de novo
          até o tempo acabar.</p>
        ${zonesLegend(true)}`
      : `<div class="resume-card">
          <p class="resume-big">Round <b>${ip.results.length + 1}</b> <span>de ${total}</span></p>
          <p class="resume-meta"><span class="chip-cat">${esc(current().categoryEmoji)} ${esc(current().categoryName)}</span>
            <span class="resume-score">${formatPoints(scoreSoFar())} pts até agora</span></p>
          ${dots()}
        </div>
        <p class="lead">Sua partida ficou salva. O cronômetro do próximo round começa quando você continuar.</p>`;
    root.innerHTML = `<section class="card game ready">
      <p class="pill"><span class="pill-dot" aria-hidden="true"></span>${esc(opts.subtitle ?? '')}</p>
      <h1 class="ready-title">${esc(opts.title)}</h1>
      ${body}
      <button class="btn primary big" data-act="start" autofocus>${first ? 'Começar partida' : 'Continuar'} <span aria-hidden="true">→</span></button>
    </section>`;
    const btn = root.querySelector<HTMLButtonElement>('[data-act="start"]')!;
    btn.addEventListener('click', startPrompt);
    btn.focus();
  }

  function renderAnswering() {
    const p = current();
    root.innerHTML = `<section class="card game">
      ${head()}
      <div class="timer-row">
        <div class="timer" aria-hidden="true"><div class="timer-bar"></div></div>
        <p class="timer-num"><span class="sr-only">Tempo restante: </span><span data-sec>${SECONDS_PER_PROMPT}</span>s</p>
      </div>
      <h1 class="question">${esc(p.question)}</h1>
      <p class="meta">${p.answers.length} respostas válidas · raridade estimada</p>
      <form class="guess" autocomplete="off">
        <label class="sr-only" for="guess">Sua resposta</label>
        <input id="guess" name="guess" type="text" placeholder="Digite sua resposta…" autocomplete="off"
          autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" maxlength="60" />
        <button class="btn primary" type="submit">Enviar</button>
      </form>
      <div class="feedback" role="status" aria-live="polite"></div>
      <ul class="guesses" aria-label="Tentativas erradas"></ul>
      <div class="hint-box" ${ip.usedHint ? '' : 'hidden'}><b>💡 Dica:</b> ${esc(p.hint)}</div>
      <div class="actions">
        <button class="btn ghost" type="button" data-act="hint" ${ip.usedHint ? 'disabled' : ''}>💡 Dica (−${HINT_PCT}%)</button>
        <button class="btn ghost" type="button" data-act="giveup">Desistir</button>
      </div>
      <div class="giveup-confirm" role="alertdialog" aria-labelledby="giveup-title" aria-describedby="giveup-desc" hidden>
        <p class="giveup-title" id="giveup-title">Desistir deste round?</p>
        <p class="giveup-desc" id="giveup-desc">Você fica com <b>0 pontos</b> nele e vê as respostas. O tempo continua correndo.</p>
        <div class="giveup-actions">
          <button class="btn danger" type="button" data-act="giveup-yes">Sim, desistir</button>
          <button class="btn" type="button" data-act="giveup-no">Continuar jogando</button>
        </div>
      </div>
    </section>`;

    const input = root.querySelector<HTMLInputElement>('#guess')!;
    const form = root.querySelector<HTMLFormElement>('form.guess')!;
    const feedback = root.querySelector<HTMLElement>('.feedback')!;
    const guessesEl = root.querySelector<HTMLUListElement>('.guesses')!;
    const bar = root.querySelector<HTMLElement>('.timer-bar')!;
    const secEl = root.querySelector<HTMLElement>('[data-sec]')!;
    const timerWrap = root.querySelector<HTMLElement>('.timer-row')!;

    const drawGuesses = () => {
      guessesEl.innerHTML = ip.guesses.map((g) => `<li>${esc(g)}</li>`).join('');
    };
    drawGuesses();

    const tick = () => {
      const left = Math.max(0, (ip.deadline ?? 0) - Date.now());
      const frac = left / (SECONDS_PER_PROMPT * 1000);
      bar.style.transform = `scaleX(${frac})`;
      const secs = Math.ceil(left / 1000);
      if (secEl.textContent !== String(secs)) secEl.textContent = String(secs);
      timerWrap.classList.toggle('low', secs <= 5);
      if (left <= 0) finishPrompt(null, 'tempo');
    };
    tick();
    timer = window.setInterval(tick, 100);

    const accept = (a: Answer, typed: string) => finishPrompt(a, null, typed);

    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const value = input.value.trim();
      if (!value) return;
      const r = matchAnswer(value, p.answers);
      if (r.kind === 'match') {
        accept(r.answer, value);
        return;
      }
      if (ip.guesses.some((g) => g.toLowerCase() === value.toLowerCase())) {
        feedback.innerHTML = `<span class="bad">Você já tentou “${esc(value)}”.</span>`;
      } else {
        ip.guesses.push(value);
        ip.wrongGuesses++;
        persist();
        drawGuesses();
        if (r.kind === 'suggest') {
          feedback.innerHTML = `<span class="maybe">Você quis dizer
            <button type="button" class="link-btn" data-suggest="${esc(r.answer.id)}">${esc(r.answer.name)}</button>?</span>`;
          feedback.querySelector<HTMLButtonElement>('[data-suggest]')!.addEventListener('click', () => accept(r.answer, value));
        } else {
          feedback.innerHTML = `<span class="bad">“${esc(value)}” não vale aqui. Tente outra!</span>`;
        }
      }
      input.value = '';
      form.classList.remove('shake');
      void form.offsetWidth;
      form.classList.add('shake');
      input.focus();
    });

    root.querySelector('[data-act="hint"]')!.addEventListener('click', (e) => {
      ip.usedHint = true;
      persist();
      (e.currentTarget as HTMLButtonElement).disabled = true;
      root.querySelector<HTMLElement>('.hint-box')!.hidden = false;
      input.focus();
    });
    const actions = root.querySelector<HTMLElement>('.actions')!;
    const confirmBox = root.querySelector<HTMLElement>('.giveup-confirm')!;
    const closeConfirm = () => {
      confirmBox.hidden = true;
      actions.hidden = false;
      input.focus();
    };
    root.querySelector('[data-act="giveup"]')!.addEventListener('click', () => {
      actions.hidden = true;
      confirmBox.hidden = false;
      root.querySelector<HTMLButtonElement>('[data-act="giveup-no"]')!.focus();
    });
    root.querySelector('[data-act="giveup-yes"]')!.addEventListener('click', () => finishPrompt(null, 'desistiu'));
    root.querySelector('[data-act="giveup-no"]')!.addEventListener('click', closeConfirm);
    confirmBox.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') closeConfirm();
    });
    input.focus();
  }

  function renderRevealed(res: PromptResult, reason: 'tempo' | 'desistiu' | null) {
    const p = prompts[ip.results.length - 1];
    const answer = p.answers.find((a) => a.id === res.answerId) ?? null;
    const last = ip.results.length === total;
    let box: string;
    if (answer) {
      const t = tierFor(answer.rarity);
      box = `<div class="reveal tier-bg-${t.id}">
        <p class="reveal-label">Resposta aceita</p>
        <p class="reveal-answer">${esc(answer.name)} ${tierBadge(answer.rarity)}</p>
        <p class="reveal-why">Cerca de <b>${formatRarity(answer.rarity)}</b> dos jogadores dariam essa resposta →
          zona <b>${t.name}</b>.${res.usedHint ? ` Dica usada (−${HINT_PCT}%).` : ''}</p>
        <p class="reveal-pts">+${formatPoints(res.points)} <small>pts</small></p>
      </div>`;
    } else {
      box = `<div class="reveal miss">
        <p class="reveal-label">${reason === 'desistiu' ? 'Você desistiu' : '⏱ Tempo esgotado'}</p>
        <p class="reveal-pts">0 <small>pts</small></p>
        <p class="reveal-why">Veja abaixo o que valia — e quanto.</p>
      </div>`;
    }
    root.innerHTML = `<section class="card game">
      ${head(true)}
      <h1 class="question small">${esc(p.question)}</h1>
      ${box}
      ${answersTable(p, res.answerId, true)}
      ${reportLink(p, res.guesses ?? [])}
      <button class="btn primary big" data-act="next">${last ? 'Ver resultado' : 'Próximo round'} ▶</button>
    </section>`;
    const next = root.querySelector<HTMLButtonElement>('[data-act="next"]')!;
    next.addEventListener('click', () => {
      if (last) finishGame();
      else startPrompt();
    });
    next.focus();
  }

  // Estado inicial (pode ser uma retomada após recarregar a página).
  if (ip.results.length >= total) {
    finishGame();
  } else if (ip.deadline !== null) {
    if (Date.now() >= ip.deadline) finishPrompt(null, 'tempo');
    else renderAnswering();
  } else {
    renderReady();
  }

  return stopTimer;
}

/** Quadradinhos de resultado (sem spoiler). */
export function squares(rec: GameRecord): string {
  return rec.results
    .map((r) => (r.answerId && r.rarity !== null ? tierFor(r.rarity).emoji : MISS_EMOJI))
    .join('');
}
