import { formatPoints } from '../game/scoring';
import type { ConnStatus, RoomSocket } from '../online/live';
import {
  connectStream,
  forgetViewerTicket,
  getViewerTicket,
  isRoomCode,
  normalizeCode,
  palpiteUrl,
  parseOverlayParams,
  streamEnabled,
  viewerTicket,
  type OverlayParams,
  type PublicView,
  type StreamMessage,
  type TallyMsg,
} from '../online/stream';
import { esc } from './html';
import { revealHtml, summaryHtml, tallyBarsHtml, tickTimer, timerRowHtml } from './stream-viewer';

/**
 * Overlay do OBS (#/overlay/<CÓDIGO>?pos=bottom|top&tema=escuro|claro&qr=1|0).
 *
 * Só leitura, sem interação: pede um ingresso de OVERLAY à sala (que não vota e não
 * conta como viewer) e mostra o MESMO que um viewer pode ver — nunca mais. Com a
 * pergunta aberta: enunciado, tempo e a barra de votos (top 3, com o mínimo de votos);
 * na revelação: resposta do time, pontos e as 3 respostas mais raras (não o gabarito
 * inteiro, para não amplificar as diárias futuras).
 *
 * O roteador põe a classe `overlay` no <body>: some o topo e o rodapé do site e o
 * fundo fica transparente (Fonte de navegador do OBS, 1920×1080).
 */

const STATUS: Record<string, string> = {
  lobby: 'aguardando',
  countdown: 'prepare-se',
  open: 'votação aberta',
  reveal: 'revelação',
  finished: 'fim',
};

/** Overlay inteiro (puro). A revelação só aparece com `round.closed`. */
export function overlayHtml(v: PublicView | null, tally: TallyMsg | null, p: OverlayParams, link: string): string {
  if (!v) return `<div class="ov-panel"><p class="ov-status">conectando…</p></div>`;
  const r = v.round;
  const head = `<div class="ov-head">
    <span class="ov-status ov-${v.phase}">${esc(STATUS[v.phase])}</span>
    ${r ? `<span class="ov-step">Pergunta <b>${r.n + 1}</b>/${v.total}</span>` : ''}
    <span class="ov-score"><b>${formatPoints(v.score)}</b> pts</span>
    ${v.hostOnline ? '' : '<span class="ov-off">streamer reconectando…</span>'}
  </div>`;
  let body = '';
  if (v.phase === 'lobby') body = `<p class="ov-question">${esc(v.title || 'Trivia VLR com o chat')}</p><p class="ov-sub">Vote pelo link e ajude ${esc(v.host)}!</p>`;
  else if (v.phase === 'countdown') body = `<p class="ov-question">Prepare-se… <span data-cd>3</span></p>`;
  else if (v.phase === 'open' && r && !r.closed) {
    const lim = tally && tally.top ? { ...tally, top: tally.top.slice(0, 3) } : tally;
    body = `<p class="ov-cat">${esc(r.prompt.categoryEmoji)} ${esc(r.prompt.categoryName)}</p>
      <p class="ov-question">${esc(r.prompt.question)}</p>
      ${timerRowHtml()}
      ${r.team.misses ? `<p class="ov-sub">o time errou ${r.team.misses}</p>` : ''}
      <div class="ov-tally">${tallyBarsHtml(lim, { limit: 3 })}</div>`;
  } else if ((v.phase === 'reveal' || v.phase === 'finished') && r && r.closed) {
    body = `<p class="ov-question small">${esc(r.prompt.question)}</p>${v.phase === 'finished' ? summaryHtml(v.summary, v.total) : revealHtml(r, 'overlay')}`;
  }
  const short = link.replace(/^https?:\/\//, '');
  const qr = p.qr ? `<div class="ov-qr"><div class="ov-qr-img" data-qr></div><p class="ov-link">${esc(short)}</p></div>` : `<p class="ov-link">${esc(short)}</p>`;
  return `<div class="ov-panel">${head}<div class="ov-body">${body}</div>${qr}</div>`;
}

export function mountStreamOverlay(main: HTMLElement, rawCode: string, query = ''): () => void {
  const code = normalizeCode(rawCode);
  const params = parseOverlayParams(query);
  const link = palpiteUrl(code);
  let alive = true;
  let conn: RoomSocket<StreamMessage> | null = null;
  let v: PublicView | null = null;
  let tally: TallyMsg | null = null;
  let timer: number | undefined;
  let qrSvg = '';
  main.innerHTML = `<section class="ov ov-${params.pos} ov-${params.tema}" aria-hidden="true"></section>`;
  const root = main.querySelector<HTMLElement>('.ov')!;
  const draw = () => {
    root.innerHTML = overlayHtml(v, tally, params, link);
    const q = root.querySelector<HTMLElement>('[data-qr]');
    if (q) q.innerHTML = qrSvg;
    tick();
  };
  const fail = (msg: string) => {
    root.innerHTML = `<div class="ov-panel"><p class="ov-question small">${esc(msg)}</p></div>`;
  };
  if (!streamEnabled()) {
    fail('Modo streamer indisponível nesta versão do site.');
    return () => {};
  }
  if (!isRoomCode(code)) {
    fail('Código de sala inválido no link do overlay.');
    return () => {};
  }
  if (params.qr) {
    import('qrcode')
      .then((QR) => QR.toString(link, { type: 'svg', errorCorrectionLevel: 'M', margin: 1, color: { dark: '#000000', light: '#ffffff' } }))
      .then((svg) => {
        qrSvg = svg.replace('<svg ', '<svg aria-hidden="true" focusable="false" ');
        if (alive) draw();
      })
      .catch(() => {});
  }

  const connect = (ticket: string) => {
    conn = connectStream(
      code,
      ticket,
      'overlay',
      (m) => {
        if (m.t === 'state' && m.role !== 'host') {
          if (v?.round?.n !== m.round?.n) tally = null;
          v = m;
          draw();
        } else if (m.t === 'tally' && v?.round?.n === m.round) {
          tally = m;
          const box = root.querySelector<HTMLElement>('.ov-tally');
          if (box) box.innerHTML = tallyBarsHtml(m.top ? { ...m, top: m.top.slice(0, 3) } : m, { limit: 3 });
        }
      },
      (s: ConnStatus, detail?: string) => {
        if (s === 'encerrada') fail(detail ?? 'Sala encerrada.');
      },
      async () => {
        forgetViewerTicket(code, 'overlay');
        const r = await viewerTicket(code, '', 'overlay');
        return r.ok ? r.data.ticket : r.status === 404 ? null : ticket;
      },
    );
    timer = window.setInterval(tick, 250);
  };
  function tick() {
    if (v && conn) tickTimer(root, v, conn.serverNow());
  }

  const saved = getViewerTicket(code, 'overlay');
  if (saved) connect(saved);
  else {
    draw();
    void viewerTicket(code, '', 'overlay').then((r) => {
      if (!alive) return;
      if (r.ok) connect(r.data.ticket);
      else fail(r.status === 404 ? 'Sala não encontrada — confira o código do overlay.' : 'Sem conexão com o servidor. Atualize a fonte no OBS.');
    });
  }
  return () => {
    alive = false;
    window.clearInterval(timer);
    conn?.close();
  };
}
