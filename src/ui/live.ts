import { promptById } from '../data';
import { playerById, players, type ProPlayer } from '../data/players';
import { EMOJI_COR, buscarJogadores, jogadorExato, type Celula } from '../game/jogador';
import { HINT_MULTIPLIER, MISS_EMOJI, formatPoints, tierFor } from '../game/scoring';
import { forgetAccount, getAccount } from '../online/api';
import {
  LIVE_MODES,
  LIVE_MODE_EMOJI,
  LIVE_MODE_LABEL,
  LiveConnection,
  createRoom,
  fmtClock,
  fmtDuration,
  getTicket,
  isRoomCode,
  joinRoom,
  liveEnabled,
  liveInviteText,
  normalizeCode,
  reasonText,
  roomInfo,
  roomUrl,
  type ConnStatus,
  type Cor,
  type JogadorView,
  type LiveMode,
  type RoomView,
  type ServerMessage,
  type Top5View,
  type TriviaSide,
  type TriviaView,
} from '../online/live';
import { answersTable, esc, shareOrCopy, tierBadge } from './html';
import { bandeira, linhaHtml, resumoJogador } from './jogador';
import { nickForm, wireNickForm } from './ranking';

/**
 * Telas do 1x1 ao vivo:
 *   #/1x1               lobby (escolher o jogo / entrar com código)
 *   #/1x1/novo/<modo>   cria a sala e vai para ela
 *   #/1x1/<CÓDIGO>      a sala (convite, prontos, partida, resultado e revanche)
 *
 * O servidor é a fonte da verdade: a tela só desenha o estado que chega pelo
 * WebSocket e manda as jogadas. Sem API configurada, as telas explicam e apontam
 * para o desafio por link (que funciona offline).
 */

const HUE: Record<LiveMode, number> = { trivia: 352, jogador: 205, top5: 42 };
const RULE: Record<LiveMode, string> = {
  trivia: 'Mesmas 7 perguntas e o mesmo relógio para os dois. Mais pontos vence; empate, quem respondeu mais rápido.',
  jogador: 'O mesmo pro player secreto para os dois (nunca o da diária). Menos palpites vence; empate, o mais rápido.',
  top5: 'A mesma lista embaralhada para os dois. Menos tentativas vence; empate, o mais rápido.',
};
const HINT_PCT = Math.round((1 - HINT_MULTIPLIER) * 100);

function offlineHtml(): string {
  return `<section class="card prose">
    <p class="eyebrow">1x1 ao vivo</p>
    <h1>⚔️ 1x1 ao vivo</h1>
    <p class="lead">O 1x1 ao vivo precisa do servidor do Trivia VLR, que não está ativo nesta versão do site.</p>
    <p>Todos os jogos continuam funcionando. Para desafiar alguém mesmo assim, use o
      <a href="#/desafio">desafio por link da Trivia</a>: a pessoa joga as mesmas perguntas quando puder e vocês comparam o placar.</p>
  </section>`;
}

/** Convite para o 1x1 ao vivo, para as telas de fim de jogo. Vazio se a API não estiver configurada. */
export function liveInviteBox(mode: LiveMode, title = 'Desafie alguém ao vivo'): string {
  if (!liveEnabled()) return '';
  return `<div class="live-cta" style="--hue:${HUE[mode]}">
    <p class="live-cta-title"><span aria-hidden="true">⚔️</span> ${esc(title)}</p>
    <p class="muted">${esc(RULE[mode])}</p>
    <a class="btn primary" href="#/1x1/novo/${mode}">Desafiar 1x1 ao vivo <span aria-hidden="true">→</span></a>
  </div>`;
}

// ------------------------------------------------------------------ lobby

export function mountLiveLobby(main: HTMLElement): () => void {
  if (!liveEnabled()) {
    main.innerHTML = offlineHtml();
    return () => {};
  }
  const acc = getAccount();
  const cards = LIVE_MODES.map(
    (m) => `<a class="mode" href="#/1x1/novo/${m}" style="--hue:${HUE[m]}">
      <span class="mode-emoji" aria-hidden="true">${LIVE_MODE_EMOJI[m]}</span>
      <span class="mode-body">
        <span class="mode-name">${esc(LIVE_MODE_LABEL[m])}</span>
        <span class="mode-desc">${esc(RULE[m])}</span>
        <span class="mode-status">Criar sala →</span>
      </span>
    </a>`,
  ).join('');
  main.innerHTML = `<section class="card live-lobby">
    <p class="eyebrow">Novo · ao vivo</p>
    <h1>⚔️ 1x1 ao vivo</h1>
    <p class="lead">Desafie alguém em tempo real: o mesmo desafio para os dois, largada juntos e o progresso do
      oponente na tela enquanto vocês jogam.</p>
    <nav class="modes" aria-label="Escolha o jogo do 1x1">${cards}</nav>
    <form class="guess live-code-form" autocomplete="off">
      <label class="sr-only" for="live-code">Código da sala</label>
      <input id="live-code" type="text" placeholder="Tem um código? Ex.: K7M2QX" maxlength="8" autocapitalize="characters"
        autocomplete="off" spellcheck="false" enterkeyhint="go" />
      <button class="btn" type="submit">Entrar</button>
    </form>
    <p class="feedback" role="status" data-fb></p>
    <ol class="steps">
      <li><b>Escolha o jogo</b> e mande o link da sala para quem você quer enfrentar.</li>
      <li>Os dois clicam em <b>Estou pronto</b> — a largada é no mesmo instante para os dois.</li>
      <li>O servidor confere cada jogada. Caiu a conexão? Abra o link de novo: você volta para a mesma partida.
        Ficar mais de 45 s fora (ou desistir) conta como derrota.</li>
    </ol>
    <p class="fine">${acc ? `Você joga como <b>${esc(acc.nickname)}</b>. ` : 'Precisa só de um apelido (sem cadastro nem e-mail). '}
      As partidas entram no <a href="#/ranking/1x1">ranking do 1x1</a> (vitórias e taxa de vitória), separado do ranking das diárias.
      Prefere jogar sem ser ao vivo? Use o <a href="#/desafio">desafio por link da Trivia</a>.</p>
  </section>`;
  const form = main.querySelector<HTMLFormElement>('.live-code-form')!;
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const code = normalizeCode(form.querySelector('input')!.value);
    if (isRoomCode(code)) location.hash = `#/1x1/${code}`;
    else main.querySelector<HTMLElement>('[data-fb]')!.innerHTML = '<span class="bad">Código inválido: são 6 letras e números.</span>';
  });
  return () => {};
}

/** Garante uma conta (apelido) antes de seguir. */
function withAccount(box: HTMLElement, intro: string, cta: string, then: () => void) {
  if (getAccount()) return then();
  box.innerHTML = `<div class="rk-panel live-nick">
    ${intro}
    <p class="muted">Escolha um apelido para jogar. Ele também vale para o ranking das diárias.</p>
    ${nickForm('live-nick', cta)}
  </div>`;
  wireNickForm(box, then);
  box.querySelector<HTMLInputElement>('#live-nick')?.focus();
}

// ------------------------------------------------------------------ criar sala

export function mountLiveCreate(main: HTMLElement, mode: string): () => void {
  if (!liveEnabled()) {
    main.innerHTML = offlineHtml();
    return () => {};
  }
  if (!LIVE_MODES.includes(mode as LiveMode)) {
    location.replace('#/1x1');
    return () => {};
  }
  const m = mode as LiveMode;
  let alive = true;
  main.innerHTML = `<section class="card live-lobby">
    <p class="eyebrow">1x1 ao vivo · ${esc(LIVE_MODE_LABEL[m])}</p>
    <h1>${LIVE_MODE_EMOJI[m]} Nova sala de ${esc(LIVE_MODE_LABEL[m])}</h1>
    <p class="lead">${esc(RULE[m])}</p>
    <div data-box><p class="muted">Criando a sala…</p></div>
  </section>`;
  const box = main.querySelector<HTMLElement>('[data-box]')!;
  const create = async () => {
    box.innerHTML = '<p class="muted">Criando a sala…</p>';
    const r = await createRoom(m);
    if (!alive) return;
    if (r.ok) return location.replace(`#/1x1/${r.data.code}`);
    if (r.status === 401) {
      forgetAccount();
      return withAccount(box, '', 'Criar sala', () => void create());
    }
    box.innerHTML = `<p class="muted">${esc(r.status === 0 ? 'Sem conexão com o servidor agora.' : cap(r.error) + '.')}</p>
      <button class="btn primary" data-act="retry">Tentar de novo</button>`;
    box.querySelector('[data-act="retry"]')!.addEventListener('click', () => void create());
  };
  withAccount(box, '', 'Criar sala', () => void create());
  return () => {
    alive = false;
  };
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

// ------------------------------------------------------------------ sala

export function mountLiveRoom(main: HTMLElement, rawCode: string): () => void {
  const code = normalizeCode(rawCode);
  if (!liveEnabled()) {
    main.innerHTML = offlineHtml();
    return () => {};
  }
  let alive = true;
  let conn: LiveConnection | null = null;
  let v: RoomView | null = null;
  let lastKey = '';
  let timer: number | undefined;
  let status: ConnStatus = 'conectando';

  // Estado local da tela (não vai para o servidor até o jogador confirmar).
  let triviaWrong: string[] = [];
  let triviaRound = -1;
  let triviaFb = '';
  let pendingText = '';
  let t5Order: string[] = [];
  let t5Sel: number | null = null;
  let t5Count = -1;
  let t5Fb = '';
  let jdFb = '';
  let confirmForfeit = false;
  let lastSync = 0;

  main.innerHTML = `<section class="card live" aria-live="polite">
    <div class="live-top">
      <p class="eyebrow" data-eyebrow>1x1 ao vivo</p>
      <span class="live-code">Sala <b>${esc(code)}</b></span>
      <span class="live-conn" data-conn></span>
    </div>
    <div class="live-vs" data-vs></div>
    <div data-main><p class="muted">Abrindo a sala…</p></div>
  </section>`;
  const root = main.querySelector<HTMLElement>('.live')!;
  const mainEl = root.querySelector<HTMLElement>('[data-main]')!;
  const vsEl = root.querySelector<HTMLElement>('[data-vs]')!;
  const connEl = root.querySelector<HTMLElement>('[data-conn]')!;

  const fail = (html: string) => {
    vsEl.innerHTML = '';
    mainEl.innerHTML = `${html}<div class="hero-actions"><a class="btn primary" href="#/1x1">Criar outra sala</a><a class="btn" href="#/">Jogos</a></div>`;
  };

  if (!isRoomCode(code)) {
    fail('<h1>Código inválido</h1><p class="lead">O código da sala tem 6 letras e números. Confira o link.</p>');
    return () => {};
  }

  // ---------------------------------------------------------- entrada

  const start = async () => {
    if (!alive) return;
    let ticket = getTicket(code);
    if (!ticket) {
      mainEl.innerHTML = '<p class="muted">Entrando na sala…</p>';
      const r = await joinRoom(code);
      if (!alive) return;
      if (!r.ok) {
        if (r.status === 401) {
          forgetAccount();
          return void invite();
        }
        if (r.status === 404) return fail('<h1>Sala não encontrada</h1><p class="lead">Ela não existe ou expirou (salas paradas somem depois de 2 horas).</p>');
        if (r.status === 409) return fail('<h1>Sala cheia</h1><p class="lead">Essa sala já tem dois jogadores. Peça um link novo — ou crie a sua.</p>');
        mainEl.innerHTML = `<p class="muted">${esc(r.status === 0 ? 'Sem conexão com o servidor agora.' : cap(r.error) + '.')}</p>
          <button class="btn primary" data-act="retry">Tentar de novo</button>`;
        mainEl.querySelector('[data-act="retry"]')!.addEventListener('click', () => void start());
        return;
      }
      ticket = r.data.ticket;
    }
    conn = new LiveConnection(
      code,
      ticket,
      { onState, onReply, onError, onStatus },
      async () => {
        const r = await joinRoom(code);
        if (r.ok) return r.data.ticket;
        return r.status === 404 || r.status === 409 || r.status === 401 ? null : ticket;
      },
    );
    timer = window.setInterval(tickClock, 200);
  };

  /** Sem apelido ainda: mostra quem chamou e pede o apelido. */
  const invite = async () => {
    const info = await roomInfo(code);
    if (!alive) return;
    if (!info.ok) {
      if (info.status === 404) return fail('<h1>Sala não encontrada</h1><p class="lead">Ela não existe ou expirou.</p>');
      return fail('<h1>Sem conexão</h1><p class="lead">Não deu para falar com o servidor agora. Tente de novo em instantes.</p>');
    }
    const host = info.data.players[0] ?? 'Alguém';
    root.querySelector('[data-eyebrow]')!.textContent = `1x1 ao vivo · ${LIVE_MODE_LABEL[info.data.mode]}`;
    if (info.data.players.length >= 2) {
      return fail('<h1>Sala cheia</h1><p class="lead">Essa sala já tem dois jogadores. Se você é um deles, abra o link no aparelho em que entrou.</p>');
    }
    mainEl.innerHTML = '';
    withAccount(
      mainEl,
      `<p class="rk-title">⚔️ <b>${esc(host)}</b> te chamou para um 1x1 ao vivo de ${esc(LIVE_MODE_LABEL[info.data.mode])}!</p>
       <p class="muted">${esc(RULE[info.data.mode])}</p>`,
      'Entrar na sala',
      () => void start(),
    );
  };

  if (getAccount()) void start();
  else void invite();

  // ---------------------------------------------------------- conexão

  function onStatus(s: ConnStatus, detail?: string) {
    status = s;
    connEl.className = `live-conn live-conn-${s}`;
    connEl.textContent =
      s === 'online' ? 'ao vivo' : s === 'conectando' ? 'conectando…' : s === 'reconectando' ? 'reconectando…' : detail ?? 'encerrada';
    if (s === 'encerrada') {
      fail(`<h1>Sala encerrada</h1><p class="lead">${esc(detail ?? 'A sala não está mais disponível.')}</p>`);
    }
  }

  function onState(next: RoomView) {
    v = next;
    render();
  }

  function onReply(m: Extract<ServerMessage, { t: 'reply' }>) {
    if (!v || v.mode !== 'trivia') return;
    if (m.kind === 'miss') {
      triviaWrong = [...triviaWrong, m.text ?? pendingText];
      triviaFb = `<span class="bad">“${esc(m.text ?? pendingText)}” não vale aqui. Tente outra!</span>`;
      shake();
    } else if (m.kind === 'suggest') {
      triviaWrong = [...triviaWrong, m.text ?? pendingText];
      triviaFb = `<span class="maybe">Você quis dizer <button type="button" class="link-btn" data-suggest="${esc(m.text ?? '')}">${esc(m.name ?? '')}</button>?</span>`;
      shake();
    }
    drawTriviaFeedback();
  }

  function onError(m: Extract<ServerMessage, { t: 'error' }>) {
    const msg = `<span class="bad">${esc(cap(m.error))}.</span>`;
    if (v?.mode === 'trivia') {
      triviaFb = msg;
      drawTriviaFeedback();
    } else if (v?.mode === 'top5') {
      t5Fb = cap(m.error) + '.';
      draw(true);
    } else if (v?.mode === 'jogador') {
      jdFb = cap(m.error) + '.';
      const fb = mainEl.querySelector<HTMLElement>('[data-fb]');
      if (fb) fb.innerHTML = msg;
    }
  }

  const send = (msg: Record<string, unknown>) => {
    if (!conn || conn.send(msg) === null) {
      const fb = mainEl.querySelector<HTMLElement>('[data-fb]');
      if (fb) fb.innerHTML = '<span class="bad">Sem conexão — reconectando…</span>';
      return false;
    }
    return true;
  };
  const move = (m: Record<string, unknown>) => send({ t: 'move', m });

  function shake() {
    const form = mainEl.querySelector<HTMLElement>('form.guess');
    if (!form) return;
    form.classList.remove('shake');
    void form.offsetWidth;
    form.classList.add('shake');
  }

  // ---------------------------------------------------------- desenho

  const me = () => v!.you;
  const opp = () => 1 - v!.you;
  const oppName = () => v!.players[opp()]?.nickname ?? 'Oponente';

  function render() {
    if (!v) return;
    root.querySelector('[data-eyebrow]')!.textContent = `1x1 ao vivo · ${LIVE_MODE_LABEL[v.mode]}${v.matchNo > 1 ? ` · partida ${v.matchNo}` : ''}`;
    root.dataset.mode = v.mode;
    vsEl.innerHTML = vsHtml();
    draw(false);
  }

  /** Redesenha a área principal só quando muda algo que exige (preserva o que o jogador está digitando). */
  function draw(force: boolean) {
    if (!v) return;
    const key = mainKey();
    if (!force && key === lastKey) return void liveBits();
    lastKey = key;
    const keep = mainEl.querySelector<HTMLInputElement>('input[data-keep]');
    const kept = keep ? { id: keep.dataset.keep, value: keep.value, focused: document.activeElement === keep } : null;
    mainEl.innerHTML = mainHtml();
    wireMain();
    const again = kept && mainEl.querySelector<HTMLInputElement>(`input[data-keep="${kept.id}"]`);
    if (again && kept) {
      again.value = kept.value;
      if (kept.focused) again.focus({ preventScroll: true });
    }
    liveBits();
    tickClock();
  }

  function mainKey(): string {
    const s = v!;
    const base = `${s.phase}|${s.matchNo}|${s.players.length}`;
    if (s.phase === 'waiting') return `${base}|${s.players.map((p) => `${p.ready}${p.connected}`).join()}`;
    if (s.phase === 'finished') return `${base}|${s.rematch.join()}|${s.players.map((p) => p.connected).join()}`;
    if (s.phase !== 'playing' || !s.game) return base;
    if (s.mode === 'trivia') {
      const g = s.game as TriviaView;
      const r = g.rounds[g.round];
      return `${base}|${g.round}|${g.revealUntil !== null}|${r.me.done}|${r.me.usedHint}|${confirmForfeit}`;
    }
    if (s.mode === 'jogador') {
      const g = s.game as JogadorView;
      return `${base}|${g.me.guesses.length}|${g.me.done}|${confirmForfeit}`;
    }
    const g = s.game as Top5View;
    return `${base}|${g.me.attempts.length}|${g.me.done}|${confirmForfeit}`;
  }

  function vsHtml(): string {
    const s = v!;
    const side = (seat: number) => {
      const p = s.players[seat];
      if (!p) {
        return `<div class="live-p live-empty"><span class="live-name">Aguardando oponente…</span><span class="live-stat">o link está abaixo</span></div>`;
      }
      const mine = seat === s.you;
      const winner = s.phase === 'finished' && s.result?.winner === seat;
      return `<div class="live-p${mine ? ' live-me' : ''}${winner ? ' won' : ''}">
        <span class="live-name"><span class="live-dot ${p.connected ? 'on' : 'off'}" title="${p.connected ? 'conectado' : 'sem conexão'}"></span>${esc(p.nickname)}${mine ? ' <span class="you">você</span>' : ''}</span>
        <span class="live-stat">${statOf(seat)}</span>
      </div>`;
    };
    return `${side(s.you)}<span class="duel-x" aria-hidden="true">×</span>${side(1 - s.you)}`;
  }

  /** Placar/progresso ao vivo de cada lado. */
  function statOf(seat: number): string {
    const s = v!;
    const p = s.players[seat];
    if (s.phase === 'created' || s.phase === 'waiting') return p.ready ? '<b class="live-ok">pronto ✓</b>' : 'ainda não está pronto';
    if (s.phase === 'ready') return 'pronto ✓';
    if (!s.game) return '';
    const mine = seat === s.you;
    if (s.mode === 'trivia') {
      const g = s.game as TriviaView;
      const cur = g.rounds[g.round];
      const side = mine ? cur?.me : cur?.opp;
      const now = s.phase === 'playing' && g.revealUntil === null ? (side?.done ? ' · respondeu ✓' : ' · pensando…') : '';
      return `<b>${formatPoints(g.scores[seat])}</b> pts${now}<span class="live-dots">${triviaDots(g, mine)}</span>`;
    }
    if (s.mode === 'jogador') {
      const g = s.game as JogadorView;
      const n = mine ? g.me.guesses.length : g.opp.count;
      const done = mine ? g.me : g.opp;
      return `<b>${n}</b>/${g.max} palpites${done.solved ? ' · acertou ✓' : done.done ? ' · acabaram' : ''}`;
    }
    const g = s.game as Top5View;
    const n = mine ? g.me.attempts.length : g.opp.count;
    const done = mine ? g.me : g.opp;
    const colors = mine ? g.me.attempts.map((a) => a.colors) : g.opp.colors;
    const last = colors[colors.length - 1];
    return `<b>${n}</b>/${g.max} tentativas${done.solved ? ' · acertou ✓' : done.done ? ' · acabaram' : ''}${
      last ? `<span class="live-sq" aria-label="última tentativa">${last.map((c) => EMOJI_COR[c]).join('')}</span>` : ''
    }`;
  }

  function triviaDots(g: TriviaView, mine: boolean): string {
    return Array.from({ length: g.total }, (_, i) => {
      const r = g.rounds[i];
      if (!r) return '<i class="ld"></i>';
      const side = mine ? r.me : r.opp;
      if (!r.closed && !mine) return `<i class="ld${side.done ? ' ld-done' : ''}"></i>`;
      if (!side.done) return '<i class="ld ld-now"></i>';
      const a = side.answerId ? promptById.get(r.promptId)?.answers.find((x) => x.id === side.answerId) : undefined;
      return a ? `<i class="ld tier-dot-${tierFor(a.rarity).id}"></i>` : '<i class="ld ld-miss"></i>';
    }).join('');
  }

  function mainHtml(): string {
    const s = v!;
    switch (s.phase) {
      case 'created':
        return createdHtml();
      case 'waiting':
        return waitingHtml();
      case 'ready':
        return `<div class="live-countdown"><p class="reveal-label">Largada sincronizada</p>
          <p class="live-cd" data-cd>3</p><p class="muted">${esc(RULE[s.mode])}</p></div>`;
      case 'playing':
        return `${s.mode === 'trivia' ? triviaHtml() : s.mode === 'jogador' ? jogadorHtml() : top5Html()}${forfeitHtml()}`;
      case 'finished':
        return finishedHtml();
    }
  }

  function inviteShare(): string {
    const s = v!;
    const text = liveInviteText(s.players[0]?.nickname ?? '', s.mode, roomUrl(s.code));
    return `<div class="share live-share">
      <pre class="share-text" aria-label="Convite para compartilhar">${esc(text)}</pre>
      <button class="btn primary" data-act="share-invite">Copiar convite</button>
      <p class="fine" role="status" data-share-status>Ou passe o código <b>${esc(s.code)}</b> — a pessoa entra em ${esc(location.host || 'triviavlr.com.br')}/#/1x1.</p>
    </div>`;
  }

  function createdHtml(): string {
    return `<div class="live-wait">
      <h1>Chame alguém para a sala</h1>
      <p class="lead">${esc(RULE[v!.mode])}</p>
      ${inviteShare()}
      <p class="live-pulse"><span class="resume-dot" aria-hidden="true"></span> Aguardando o oponente entrar…</p>
      <p class="fine">A sala fica aberta por 2 horas. Pode fechar esta aba: o link traz você de volta.</p>
    </div>`;
  }

  function waitingHtml(): string {
    const s = v!;
    const mine = s.players[me()];
    const other = s.players[opp()];
    const otherMsg = !other.connected
      ? `${esc(other.nickname)} saiu da sala — espere voltar (o link continua valendo).`
      : other.ready
        ? `<b>${esc(other.nickname)}</b> já está pronto!`
        : `Esperando <b>${esc(other.nickname)}</b> confirmar…`;
    return `<div class="live-wait">
      <h1>${s.matchNo > 1 ? 'Revanche!' : 'Os dois na sala!'}</h1>
      <p class="lead">${esc(RULE[s.mode])}</p>
      <button class="btn ${mine.ready ? '' : 'primary '}big" data-act="ready">${mine.ready ? 'Cancelar “pronto”' : 'Estou pronto'}</button>
      <p class="live-pulse">${otherMsg}</p>
      <p class="fine">Quando os dois confirmarem, a partida começa em 3 segundos para os dois ao mesmo tempo.
        Durante a partida, ficar mais de 45 s sem conexão conta como derrota.</p>
    </div>`;
  }

  function forfeitHtml(): string {
    return `<div class="live-forfeit">${
      confirmForfeit
        ? `<span class="muted">Desistir conta como derrota.</span>
           <button class="btn danger small" data-act="forfeit-yes">Sim, desistir</button>
           <button class="btn small" data-act="forfeit-no">Continuar</button>`
        : '<button class="btn ghost small" data-act="forfeit">Desistir da partida</button>'
    }</div>`;
  }

  // ---------------------------------------------------------- Trivia

  function triviaHtml(): string {
    const g = v!.game as TriviaView;
    const r = g.rounds[g.round];
    const p = promptById.get(r.promptId);
    if (!p) return '<p class="muted">Pergunta desconhecida — atualize a página (versão nova do site).</p>';
    if (triviaRound !== g.round) {
      triviaRound = g.round;
      triviaWrong = [];
      triviaFb = '';
    }
    const head = `<div class="game-head">
      <span class="game-step">Round <b>${g.round + 1}</b>/${g.total}</span>
      <span class="game-cat">${esc(p.categoryEmoji)} ${esc(p.categoryName)}</span>
      <span class="game-score">${formatPoints(g.scores[me()])} pts</span>
    </div>`;
    if (g.revealUntil !== null) {
      const last = g.round === g.total - 1;
      return `${head}<h1 class="question small">${esc(p.question)}</h1>
        <div class="live-round">
          ${duelLine(v!.players[me()].nickname, r.me, r.promptId, r.me.points > r.opp.points)}
          ${duelLine(oppName(), r.opp, r.promptId, r.opp.points > r.me.points)}
        </div>
        <p class="live-next">${last ? 'Último round! Calculando o resultado…' : 'Próximo round em <b data-next>6</b> s'}</p>
        ${answersTable(p, r.me.answerId)}`;
    }
    const timerRow = `<div class="timer-row"><div class="timer" aria-hidden="true"><div class="timer-bar"></div></div>
      <p class="timer-num"><span class="sr-only">Tempo restante: </span><span data-sec>30</span>s</p></div>`;
    if (r.me.done) {
      const a = r.me.answerId ? p.answers.find((x) => x.id === r.me.answerId) : null;
      const box = a
        ? `<div class="reveal tier-bg-${tierFor(a.rarity).id}"><p class="reveal-label">Resposta aceita</p>
            <p class="reveal-answer">${esc(a.name)} ${tierBadge(a.rarity)}</p>
            <p class="reveal-pts">+${formatPoints(r.me.points)} <small>pts</small></p></div>`
        : `<div class="reveal miss"><p class="reveal-label">Você passou</p><p class="reveal-pts">0 <small>pts</small></p></div>`;
      return `${head}${timerRow}<h1 class="question small">${esc(p.question)}</h1>${box}
        <p class="live-pulse" data-oppwait></p>`;
    }
    return `${head}${timerRow}
      <h1 class="question">${esc(p.question)}</h1>
      <p class="meta">${p.answers.length} respostas válidas · raridade estimada</p>
      <form class="guess" autocomplete="off" data-trivia>
        <label class="sr-only" for="live-guess">Sua resposta</label>
        <input id="live-guess" data-keep="t${g.round}" type="text" placeholder="Digite sua resposta…" autocomplete="off"
          autocapitalize="off" autocorrect="off" spellcheck="false" enterkeyhint="send" maxlength="60" />
        <button class="btn primary" type="submit">Enviar</button>
      </form>
      <div class="feedback" role="status" aria-live="polite" data-tfb></div>
      <ul class="guesses" aria-label="Tentativas erradas" data-wrong></ul>
      <div class="hint-box" ${r.me.usedHint ? '' : 'hidden'}><b>💡 Dica:</b> ${esc(p.hint)}</div>
      <div class="actions">
        <button class="btn ghost" type="button" data-act="hint" ${r.me.usedHint ? 'disabled' : ''}>💡 Dica (−${HINT_PCT}%)</button>
        <button class="btn ghost" type="button" data-act="pass">Passar</button>
      </div>
      <p class="live-pulse" data-oppwait></p>`;
  }

  function duelLine(name: string, side: TriviaSide, promptId: string, won: boolean): string {
    const a = side.answerId ? promptById.get(promptId)?.answers.find((x) => x.id === side.answerId) : undefined;
    return `<div class="duel-line${won ? ' won' : ''}">
      <span class="duel-who">${esc(name)}</span>
      <span class="duel-ans">${
        a
          ? `${esc(a.name)} ${tierBadge(a.rarity)}${side.usedHint ? ' <span class="chip">💡</span>' : ''}`
          : '<span class="muted">Sem acerto</span>'
      }</span>
      <span class="res-pts">${formatPoints(side.points)}</span>
    </div>`;
  }

  function drawTriviaFeedback() {
    const fb = mainEl.querySelector<HTMLElement>('[data-tfb]');
    if (fb) fb.innerHTML = triviaFb;
    const wrong = mainEl.querySelector<HTMLElement>('[data-wrong]');
    if (wrong) wrong.innerHTML = triviaWrong.map((w) => `<li>${esc(w)}</li>`).join('');
    fb?.querySelector<HTMLButtonElement>('[data-suggest]')?.addEventListener('click', (e) => {
      const text = (e.currentTarget as HTMLElement).dataset.suggest ?? '';
      move({ t: 'answer', text, confirm: true });
    });
  }

  function wireTrivia() {
    const form = mainEl.querySelector<HTMLFormElement>('form[data-trivia]');
    drawTriviaFeedback();
    if (!form) return;
    const input = form.querySelector('input')!;
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      const text = input.value.trim();
      if (!text) return;
      if (triviaWrong.some((w) => w.toLowerCase() === text.toLowerCase())) {
        triviaFb = `<span class="bad">Você já tentou “${esc(text)}”.</span>`;
        drawTriviaFeedback();
        return;
      }
      pendingText = text;
      if (move({ t: 'answer', text })) input.value = '';
      input.focus();
    });
    mainEl.querySelector('[data-act="hint"]')?.addEventListener('click', () => move({ t: 'hint' }));
    const pass = mainEl.querySelector<HTMLButtonElement>('[data-act="pass"]');
    pass?.addEventListener('click', () => {
      if (pass.dataset.sure) return void move({ t: 'pass' });
      pass.dataset.sure = '1';
      pass.textContent = 'Confirmar: passar (0 pts)';
      pass.classList.add('danger');
    });
    if (!matchMedia('(pointer: coarse)').matches) input.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------- Jogador do dia

  const JD_HEAD = ['Time', 'Região', 'País', 'Função', 'Agente', 'Idade', 'Liga desde'];

  function jdBoard(rows: JogadorView['me']['guesses'], today: string, label: string, animateLast: boolean): string {
    if (!rows.length) return '<p class="jd-empty">Comece por qualquer jogador — as cores mostram o quão perto você chegou.</p>';
    return `<div class="jd-board" role="table" aria-label="${esc(label)}">
      <div class="jd-head" role="row"><span class="jd-name" role="columnheader">Jogador</span>${JD_HEAD.map((h) => `<span role="columnheader">${h}</span>`).join('')}</div>
      ${rows
        .map((r, i) => {
          const p = playerById.get(r.id);
          return p ? linhaHtml(p, r.cells as Celula[], today, i + 1, animateLast && i === rows.length - 1) : '';
        })
        .reverse()
        .join('')}
    </div>`;
  }

  function jogadorHtml(): string {
    const g = v!.game as JogadorView;
    const n = g.me.guesses.length;
    const form = g.me.done
      ? `<div class="reveal ${g.me.solved ? 'jd-win' : 'miss'}"><p class="reveal-label">${
          g.me.solved ? (n === 1 ? 'De primeira!' : `Acertou em ${n} palpites!`) : 'Seus palpites acabaram'
        }</p><p class="live-pulse" data-oppwait></p></div>`
      : `<form class="guess jd-form" autocomplete="off" data-jd>
          <div class="jd-combo">
            <label class="sr-only" for="live-jd">Nome do jogador</label>
            <input id="live-jd" data-keep="j" type="text" role="combobox" aria-expanded="false" aria-controls="live-jd-list"
              aria-autocomplete="list" placeholder="Digite o nick de um pro player…" autocapitalize="off"
              autocorrect="off" spellcheck="false" enterkeyhint="send" />
            <ul id="live-jd-list" class="jd-list" role="listbox" aria-label="Jogadores" hidden></ul>
          </div>
          <button class="btn primary" type="submit">Chutar</button>
        </form>
        <p class="feedback" role="status" aria-live="polite" data-fb>${jdFb ? `<span class="bad">${esc(jdFb)}</span>` : ''}</p>
        <p class="jd-count">Palpite <b>${n + 1}</b> de ${g.max} · <span data-oppwait></span></p>`;
    return `<div class="jd live-jd">
      <h1 class="jd-title">Quem é o pro player?</h1>
      ${form}
      ${jdBoard(g.me.guesses, g.today, 'Seus palpites', true)}
      <ul class="jd-legend" aria-label="Legenda">
        <li><span class="jd-dot jd-certo"></span>Igual</li>
        <li><span class="jd-dot jd-parcial"></span>Quase</li>
        <li><span class="jd-dot jd-errado"></span>Diferente</li>
        <li><b>↑ ↓</b> o certo é maior / menor</li>
      </ul>
    </div>`;
  }

  function wireJogador() {
    const form = mainEl.querySelector<HTMLFormElement>('form[data-jd]');
    if (!form) return;
    const g = v!.game as JogadorView;
    const input = form.querySelector<HTMLInputElement>('input')!;
    const list = form.querySelector<HTMLUListElement>('ul')!;
    const fb = mainEl.querySelector<HTMLElement>('[data-fb]')!;
    const used = g.me.guesses.map((x) => x.id);
    let opts: ProPlayer[] = [];
    let active = -1;
    const close = () => {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      active = -1;
    };
    const mark = () => list.querySelectorAll('li').forEach((li, i) => li.setAttribute('aria-selected', String(i === active)));
    const update = () => {
      opts = buscarJogadores(input.value, players, used, 6);
      active = -1;
      if (!opts.length) return close();
      list.innerHTML = opts.map((p, i) => `<li id="live-jd-${i}" role="option" aria-selected="false" data-id="${esc(p.id)}">${esc(p.nome)}</li>`).join('');
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    };
    const guess = (p: ProPlayer) => {
      jdFb = '';
      if (move({ t: 'guess', id: p.id })) {
        input.value = '';
        close();
      }
    };
    input.addEventListener('input', () => {
      fb.textContent = '';
      update();
    });
    input.addEventListener('keydown', (e) => {
      if ((e.key === 'ArrowDown' || e.key === 'ArrowUp') && opts.length) {
        e.preventDefault();
        if (list.hidden) update();
        active = (active + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length;
        mark();
      } else if (e.key === 'Escape') close();
    });
    input.addEventListener('blur', () => window.setTimeout(close, 120));
    list.addEventListener('mousedown', (e) => {
      const li = (e.target as HTMLElement).closest<HTMLElement>('li[data-id]');
      if (!li) return;
      e.preventDefault();
      guess(playerById.get(li.dataset.id!)!);
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (active >= 0 && opts[active]) return guess(opts[active]);
      const q = input.value.trim();
      if (!q) return void (fb.innerHTML = '<span class="bad">Digite o nick de um jogador.</span>');
      const exact = jogadorExato(q, players);
      if (exact && used.includes(exact.id)) return void (fb.innerHTML = `<span class="bad">Você já chutou ${esc(exact.nome)}.</span>`);
      const now = buscarJogadores(q, players, used);
      const pick = exact ?? (now.length === 1 ? now[0] : undefined);
      if (pick) return guess(pick);
      fb.innerHTML = `<span class="bad">${now.length ? 'Escolha um jogador da lista.' : 'Esse jogador não está na lista.'}</span>`;
    });
    if (!matchMedia('(pointer: coarse)').matches) input.focus({ preventScroll: true });
  }

  // ---------------------------------------------------------- Top 5

  function t5Locked(g: Top5View): Map<number, string> {
    const locked = new Map<number, string>();
    for (const a of g.me.attempts) a.colors.forEach((c, pos) => c === 'certo' && locked.set(pos, a.order[pos]));
    return locked;
  }

  function top5Html(): string {
    const g = v!.game as Top5View;
    if (t5Count !== g.me.attempts.length || t5Order.length !== 5) {
      t5Count = g.me.attempts.length;
      const last = g.me.attempts[g.me.attempts.length - 1];
      t5Order = [...(last ? last.order : g.items.map((i) => i.k).join(''))];
      t5Sel = null;
    }
    const byK = new Map(g.items.map((i) => [i.k, i]));
    const locked = t5Locked(g);
    const last = g.me.attempts[g.me.attempts.length - 1];
    const hist = g.me.attempts.length
      ? `<ol class="t5-hist" aria-label="Suas tentativas">${g.me.attempts
          .map((a, i) => `<li><span class="t5-hist-n">Tentativa ${i + 1}</span><span class="t5-hist-sq">${a.colors.map((c) => EMOJI_COR[c]).join('')}</span></li>`)
          .join('')}</ol>`
      : '';
    const head = `<p class="t5-evento">${esc(g.evento)}</p><h1 class="jd-title">${esc(g.titulo)}</h1>
      <p class="lead">Os 5 primeiros em <b>${esc(g.explica)}</b>. Coloque do <b>1º</b> ao <b>5º</b> em até <b>${g.max} tentativas</b>.</p>`;
    if (g.me.done) {
      return `<div class="jd t5 live-t5">${head}
        <div class="reveal ${g.me.solved ? 'jd-win' : 'miss'}"><p class="reveal-label">${
          g.me.solved ? (t5Count === 1 ? 'De primeira!' : `Acertou na ${t5Count}ª tentativa!`) : 'Suas tentativas acabaram'
        }</p><p class="live-pulse" data-oppwait></p></div>${hist}</div>`;
    }
    const items = t5Order
      .map((k, pos) => {
        const it = byK.get(k)!;
        const lock = locked.get(pos) === k;
        const cor: Cor | null = lock ? 'certo' : last && last.order[pos] === k ? last.colors[pos] : null;
        const free = (dir: -1 | 1) => {
          for (let i = pos + dir; i >= 0 && i < 5; i += dir) if (locked.get(i) !== t5Order[i]) return i;
          return null;
        };
        return `<li class="t5-item${cor ? ` t5-${cor}` : ''}${lock ? ' t5-lock' : ''}${t5Sel === pos ? ' t5-sel' : ''}">
          <span class="t5-rank" aria-hidden="true">${pos + 1}º</span>
          <button type="button" class="t5-pick" data-pick="${pos}" ${lock ? 'disabled' : `aria-pressed="${t5Sel === pos}"`}
            aria-label="${pos + 1}º: ${esc(it.nome)} (${esc(it.time)})${lock ? ' — travado' : ''}">
            <span class="t5-nome">${esc(it.nome)}</span><span class="t5-time">${esc(it.time)}</span></button>
          ${
            lock
              ? '<span class="t5-ok" aria-hidden="true">✓</span>'
              : `<span class="t5-moves">
                  <button type="button" class="t5-mv" data-mv="${free(-1) ?? ''}" data-from="${pos}" ${free(-1) === null ? 'disabled' : ''} aria-label="Subir ${esc(it.nome)}">↑</button>
                  <button type="button" class="t5-mv" data-mv="${free(1) ?? ''}" data-from="${pos}" ${free(1) === null ? 'disabled' : ''} aria-label="Descer ${esc(it.nome)}">↓</button>
                </span>`
          }
        </li>`;
      })
      .join('');
    return `<div class="jd t5 live-t5">${head}
      <ol class="t5-list" aria-label="Sua ordem, do 1º ao 5º">${items}</ol>
      <p class="feedback" role="status" aria-live="polite" data-fb>${t5Fb ? `<span class="bad">${esc(t5Fb)}</span>` : ''}</p>
      <div class="actions"><button class="btn primary big" data-act="conferir">Conferir ordem
        <span class="t5-tent">${g.me.attempts.length + 1}/${g.max}</span></button></div>
      <p class="fine t5-dica">Toque em dois jogadores para trocá-los de lugar, ou use as setas. Verde trava a posição.</p>
      ${hist}</div>`;
  }

  function wireTop5() {
    const g = v!.game as Top5View;
    if (g.me.done) return;
    const swap = (a: number, b: number) => {
      [t5Order[a], t5Order[b]] = [t5Order[b], t5Order[a]];
      t5Sel = null;
      t5Fb = '';
      draw(true);
    };
    mainEl.querySelector('.t5-list')?.addEventListener('click', (e) => {
      const el = e.target as HTMLElement;
      const mv = el.closest<HTMLElement>('[data-mv]');
      if (mv && mv.dataset.mv !== '') {
        const from = Number(mv.dataset.from);
        const to = Number(mv.dataset.mv);
        swap(from, to);
        mainEl.querySelector<HTMLElement>(`[data-pick="${to}"]`)?.focus({ preventScroll: true });
        return;
      }
      const pick = el.closest<HTMLElement>('[data-pick]');
      if (!pick) return;
      const pos = Number(pick.dataset.pick);
      if (t5Sel === null || t5Sel === pos) {
        t5Sel = t5Sel === pos ? null : pos;
        draw(true);
        mainEl.querySelector<HTMLElement>(`[data-pick="${pos}"]`)?.focus({ preventScroll: true });
      } else swap(t5Sel, pos);
    });
    mainEl.querySelector('[data-act="conferir"]')?.addEventListener('click', () => {
      const order = t5Order.join('');
      if (g.me.attempts.some((a) => a.order === order)) {
        t5Fb = 'Você já tentou essa ordem. Troque alguém de lugar.';
        return draw(true);
      }
      t5Fb = '';
      move({ t: 'order', order });
    });
  }

  // ---------------------------------------------------------- resultado

  function finishedHtml(): string {
    const s = v!;
    const res = s.result!;
    const meSeat = me();
    const oSeat = opp();
    const meName = s.players[meSeat].nickname;
    const oName = oppName();
    const winnerName = res.winner === null ? null : s.players[res.winner]?.nickname ?? null;
    const loserName = res.winner === null ? null : s.players[1 - res.winner]?.nickname ?? null;
    const headline =
      res.reason === 'abandono_duplo'
        ? 'Partida abandonada'
        : res.winner === null
          ? 'Empate!'
          : res.winner === meSeat
            ? 'Você venceu! 🏆'
            : `${oName} venceu.`;
    const unit = s.mode === 'jogador' ? 'palpites' : 'tentativas';
    const side = (seat: number) => {
      const o = res.outcomes[seat];
      const main =
        s.mode === 'trivia' ? formatPoints(o.score) : o.solved ? String(o.attempts) : MISS_EMOJI;
      const sub =
        s.mode === 'trivia'
          ? `pts · ${fmtDuration(o.timeMs)}`
          : o.solved
            ? `${unit} · ${fmtDuration(o.timeMs)}`
            : s.mode === 'top5'
              ? `não acertou · ${o.score}/5 no lugar`
              : 'não acertou';
      const flag = o.status === 'abandono' ? 'abandonou' : o.status === 'desistiu' ? 'desistiu' : o.status === 'tempo' ? 'tempo esgotado' : '';
      return `<div class="duel-side${res.winner === seat ? ' won' : ''}">
        <span class="duel-name">${esc(s.players[seat].nickname)}</span>
        <b>${main}</b>
        <span class="duel-squares">${esc(sub)}${flag ? ` · <span class="bad">${flag}</span>` : ''}</span>
      </div>`;
    };
    const wantMe = s.rematch.includes(meSeat);
    const wantOpp = s.rematch.includes(oSeat);
    const oppGone = !s.players[oSeat]?.connected;
    const rematch = wantMe
      ? `<button class="btn big" disabled>Revanche pedida ✓</button><p class="live-pulse">Esperando ${esc(oName)} aceitar…${oppGone ? ' (está sem conexão)' : ''}</p>`
      : `<button class="btn primary big" data-act="rematch">${wantOpp ? 'Aceitar revanche ⚔️' : 'Pedir revanche ⚔️'}</button>${
          wantOpp ? `<p class="live-pulse"><b>${esc(oName)}</b> quer revanche!</p>` : oppGone ? `<p class="fine">${esc(oName)} saiu da sala.</p>` : ''
        }`;
    const shareText = [
      `⚔️ Trivia VLR · 1x1 ao vivo de ${LIVE_MODE_LABEL[s.mode]}`,
      `${res.winner === meSeat ? '🏆 ' : ''}${meName} ${scoreShort(meSeat)} × ${scoreShort(oSeat)} ${oName}${res.winner === oSeat ? ' 🏆' : ''}`,
      'Me desafia também:',
      `${location.href.split('#')[0]}#/1x1`,
    ].join('\n');
    return `<div class="live-result">
      <h1 class="duel-headline">${esc(headline)}</h1>
      <p class="lead">${esc(reasonText(res.reason, s.mode, winnerName, loserName))}</p>
      <div class="duel-score">${side(meSeat)}<span class="duel-x" aria-hidden="true">×</span>${side(oSeat)}</div>
      <div class="live-rematch">${rematch}</div>
      <div class="share">
        <pre class="share-text" aria-label="Texto para compartilhar">${esc(shareText)}</pre>
        <button class="btn" data-act="share-result">Compartilhar resultado</button>
        <p class="fine" role="status" data-share-status>Sem spoiler: não mostra respostas.</p>
      </div>
      <div class="hero-actions"><a class="btn" href="#/1x1">Novo desafio</a><a class="btn" href="#/ranking/1x1">Ranking 1x1</a><a class="btn" href="#/">Jogos</a></div>
      ${revealHtml()}
    </div>`;
  }

  function scoreShort(seat: number): string {
    const s = v!;
    const o = s.result!.outcomes[seat];
    if (s.mode === 'trivia') return `${formatPoints(o.score)} pts`;
    if (o.status === 'abandono' || o.status === 'desistiu') return '🏳️';
    return o.solved ? `${o.attempts}${s.mode === 'jogador' ? '/8' : '/4'}` : 'X';
  }

  function revealHtml(): string {
    const s = v!;
    if (!s.game) return '';
    if (s.mode === 'trivia') {
      const g = s.game as TriviaView;
      const rows = g.rounds
        .map((r, i) => {
          const p = promptById.get(r.promptId);
          if (!p) return '';
          return `<li class="res-row"><div class="res-top"><span class="res-n">${i + 1}</span><span class="res-q">${esc(p.question)}</span></div>
            ${duelLine(s.players[me()].nickname, r.me, r.promptId, r.me.points > r.opp.points)}
            ${duelLine(oppName(), r.opp, r.promptId, r.opp.points > r.me.points)}
            ${answersTable(p, r.me.answerId)}</li>`;
        })
        .join('');
      return `<h2>Round a round</h2><ol class="res-list">${rows}</ol>`;
    }
    if (s.mode === 'jogador') {
      const g = s.game as JogadorView;
      const secret = g.secretId ? playerById.get(g.secretId) : undefined;
      return `<div class="jd live-jd">
        ${secret ? `<div class="reveal"><p class="reveal-label">O jogador era</p>
          <p class="reveal-answer"><span aria-hidden="true">${bandeira(secret.pais)}</span> ${esc(secret.nome)}</p>
          <p class="reveal-why">${esc(resumoJogador(secret, g.today))}</p></div>` : ''}
        <h2>Seus palpites</h2>${jdBoard(g.me.guesses, g.today, 'Seus palpites', false)}
        ${g.opp.guesses ? `<h2>Palpites de ${esc(oppName())}</h2>${jdBoard(g.opp.guesses, g.today, `Palpites de ${oppName()}`, false)}` : ''}
      </div>`;
    }
    const g = s.game as Top5View;
    const answer = (g.answer ?? [])
      .map((a, i) => `<li class="t5-item t5-certo"><span class="t5-rank" aria-hidden="true">${i + 1}º</span>
        <span class="t5-pick"><span class="t5-nome">${esc(a.nome)}</span><span class="t5-time">${esc(a.time)}</span></span>
        <b class="t5-valor">${esc(a.valor)}</b></li>`)
      .join('');
    const sq = (list: Cor[][]) => list.map((c) => c.map((x) => EMOJI_COR[x]).join('')).join('<br>');
    return `<div class="jd t5 live-t5"><p class="t5-evento">${esc(g.evento)} · ${esc(g.titulo)}</p>
      <h2>A ordem certa</h2><ol class="t5-list t5-resposta">${answer}</ol>
      <div class="live-sqs"><div><b>${esc(s.players[me()].nickname)}</b><p>${sq(g.me.attempts.map((a) => a.colors)) || '—'}</p></div>
        <div><b>${esc(oppName())}</b><p>${sq(g.opp.colors) || '—'}</p></div></div></div>`;
  }

  // ---------------------------------------------------------- eventos

  function wireMain() {
    const s = v!;
    mainEl.querySelector('[data-act="share-invite"]')?.addEventListener('click', (e) => {
      const box = (e.currentTarget as HTMLElement).closest<HTMLElement>('.share')!;
      void shareOrCopy(box.querySelector('pre')!.textContent ?? '', box.querySelector<HTMLElement>('[data-share-status]')!);
    });
    mainEl.querySelector('[data-act="share-result"]')?.addEventListener('click', (e) => {
      const box = (e.currentTarget as HTMLElement).closest<HTMLElement>('.share')!;
      void shareOrCopy(box.querySelector('pre')!.textContent ?? '', box.querySelector<HTMLElement>('[data-share-status]')!);
    });
    mainEl.querySelector('[data-act="ready"]')?.addEventListener('click', () => send({ t: 'ready', ready: !s.players[me()].ready }));
    mainEl.querySelector('[data-act="rematch"]')?.addEventListener('click', () => send({ t: 'rematch' }));
    mainEl.querySelector('[data-act="forfeit"]')?.addEventListener('click', () => {
      confirmForfeit = true;
      draw(true);
      mainEl.querySelector<HTMLElement>('[data-act="forfeit-no"]')?.focus();
    });
    mainEl.querySelector('[data-act="forfeit-no"]')?.addEventListener('click', () => {
      confirmForfeit = false;
      draw(true);
    });
    mainEl.querySelector('[data-act="forfeit-yes"]')?.addEventListener('click', () => {
      confirmForfeit = false;
      send({ t: 'forfeit' });
    });
    if (s.phase === 'playing' && s.game) {
      if (s.mode === 'trivia') wireTrivia();
      else if (s.mode === 'jogador') wireJogador();
      else wireTop5();
    }
  }

  /** Pedaços que mudam sem redesenhar a área principal (ex.: "o oponente já respondeu"). */
  function liveBits() {
    const s = v;
    if (!s?.game) return;
    const el = mainEl.querySelector<HTMLElement>('[data-oppwait]');
    if (!el) return;
    const name = esc(oppName());
    if (s.mode === 'trivia') {
      const g = s.game as TriviaView;
      const op = g.rounds[g.round]?.opp;
      el.innerHTML = op?.done ? `${name} já respondeu (+${formatPoints(op.points)} pts).` : `${name} ainda está pensando…`;
    } else {
      const g = s.game as JogadorView | Top5View;
      const unit = s.mode === 'jogador' ? 'palpite' : 'tentativa';
      el.innerHTML = g.opp.done
        ? `${name} já terminou${g.opp.solved ? ` (acertou em ${g.opp.count})` : ''}.`
        : `${name}: ${g.opp.count} ${unit}${g.opp.count === 1 ? '' : 's'} até agora…`;
    }
  }

  /** Relógios (contagem regressiva, tempo do round, pausa entre rounds), pelo relógio do servidor. */
  function tickClock() {
    if (!v || !conn) return;
    const now = conn.serverNow();
    if (v.phase === 'ready' && v.startsAt) {
      const cd = mainEl.querySelector<HTMLElement>('[data-cd]');
      if (cd) cd.textContent = String(Math.max(1, Math.ceil((v.startsAt - now) / 1000)));
      // Alarme atrasado: pede o estado (no máximo 1x por segundo).
      if (now >= v.startsAt + 1500 && Date.now() - lastSync > 1000) {
        lastSync = Date.now();
        conn.send({ t: 'sync' });
      }
    }
    if (v.phase === 'playing' && v.mode === 'trivia' && v.game) {
      const g = v.game as TriviaView;
      const bar = mainEl.querySelector<HTMLElement>('.timer-bar');
      const sec = mainEl.querySelector<HTMLElement>('[data-sec]');
      if (bar && sec) {
        const left = Math.max(0, g.roundEnd - now);
        bar.style.transform = `scaleX(${left / (g.roundEnd - g.roundStart)})`;
        const secs = Math.ceil(left / 1000);
        if (sec.textContent !== String(secs)) sec.textContent = String(secs);
        mainEl.querySelector('.timer-row')?.classList.toggle('low', secs <= 5);
      }
      const next = mainEl.querySelector<HTMLElement>('[data-next]');
      if (next && g.revealUntil) next.textContent = String(Math.max(0, Math.ceil((g.revealUntil - now) / 1000)));
    }
    if (v.phase === 'playing' && v.mode !== 'trivia' && v.endsAt) {
      const left = v.endsAt - now;
      const el = mainEl.querySelector<HTMLElement>('[data-left]');
      if (el) el.textContent = fmtClock(left);
      else {
        const host = mainEl.querySelector<HTMLElement>('.live-forfeit');
        host?.insertAdjacentHTML('afterbegin', `<span class="live-left">⏱ <b data-left>${fmtClock(left)}</b></span>`);
      }
    }
    if (status !== 'online' && v.phase === 'playing') connEl.title = 'Sem conexão: volte em até 45 s para não perder por abandono.';
  }

  return () => {
    alive = false;
    window.clearInterval(timer);
    conn?.close();
  };
}
