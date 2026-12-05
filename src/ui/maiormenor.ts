import { MIN_ROUNDS_MM, MM_ROTULO, mmFormata, mmTemaById, mmTemas, type MMTema } from '../data/maiormenor';
import { METRICAS } from '../data/top5';
import { dailyNumber, formatDateBR, msUntilNextDaily } from '../game/daily';
import {
  RODADAS_DIARIA,
  acertos,
  computeMMStats,
  gradeMM,
  respostaCerta,
  sequencia,
  temaAleatorio,
  temaDoDia,
  terminou,
  type MMAndamento,
  type MMItem,
  type Palpite,
} from '../game/maiormenor';
import { shareMMText } from '../game/share';
import { saveStore, type Store } from '../game/storage';
import { esc, shareOrCopy } from './html';

export interface MaiorMenorOptions {
  mode: 'diaria' | 'livre';
  /** Data de hoje em America/Sao_Paulo (AAAA-MM-DD). */
  today: string;
}

/** Tempo mostrando o valor revelado antes de passar para a próxima comparação. */
const PAUSA_MS = 1100;

/**
 * Monta o modo "Maior ou menor" (diário ou livre). O estado fica em
 * `store.maiorMenor`, então recarregar a página não perde a partida.
 * Retorna uma função de limpeza (timers e atalhos de teclado).
 */
export function mountMaiorMenor(root: HTMLElement, store: Store, opts: MaiorMenorOptions): () => void {
  const { mode, today } = opts;
  const mm = store.maiorMenor;
  let timer: number | undefined;
  let pausa: number | undefined;
  /** Comparação que acabou de ser respondida e está sendo revelada (trava novos cliques). */
  let revelando = false;

  const limparTimers = () => {
    if (timer !== undefined) window.clearInterval(timer);
    if (pausa !== undefined) window.clearTimeout(pausa);
    timer = pausa = undefined;
  };
  const persist = () => saveStore(store);

  function partida(): MMAndamento {
    if (mode === 'diaria') {
      const feito = mm.dailies[today];
      if (feito && mmTemaById.has(feito.temaId)) return feito;
      if (!mm.daily || mm.daily.key !== today || !mmTemaById.has(mm.daily.temaId)) {
        mm.daily = { key: today, temaId: temaDoDia(today).id, palpites: [] };
        persist();
      }
      return mm.daily;
    }
    if (!mm.livre || !mmTemaById.has(mm.livre.temaId)) novaLivre();
    return mm.livre!;
  }

  function novaLivre() {
    mm.livre = { key: String(Date.now()), temaId: temaAleatorio(mmTemas, mm.livre?.temaId).id, palpites: [] };
    persist();
  }

  const seqDe = (jogo: MMAndamento, tema: MMTema) =>
    sequencia(tema, jogo.key, mode === 'diaria' ? RODADAS_DIARIA + 1 : Infinity);

  function cartao(item: MMItem, tema: MMTema, opts2: { valor: boolean; estado?: 'certo' | 'errado'; rotulo: string }): string {
    const [nome, time, valor] = item;
    return `<div class="mm-card${opts2.estado ? ` mm-${opts2.estado}` : ''}">
      <span class="mm-rotulo">${esc(opts2.rotulo)}</span>
      <span class="mm-nome">${esc(nome)}</span>
      <span class="mm-time">${esc(time)}</span>
      <span class="mm-valor${opts2.valor ? '' : ' mm-oculto'}"${opts2.valor ? '' : ' aria-label="valor escondido"'}>${
        opts2.valor ? esc(mmFormata(tema.metrica, valor)) : '?'
      }</span>
      <span class="mm-metrica">${esc(MM_ROTULO[tema.metrica])}</span>
    </div>`;
  }

  function render(focar?: string) {
    limparTimers();
    revelando = false;
    const jogo = partida();
    const tema = mmTemaById.get(jogo.temaId)!;
    const seq = seqDe(jogo, tema);
    const total = seq.length - 1;
    const certos = acertos(seq, jogo.palpites);
    const fim = terminou(seq, jogo.palpites);
    const m = METRICAS[tema.metrica];
    const eyebrow =
      mode === 'diaria' ? `Maior ou menor #${dailyNumber(today)} · ${formatDateBR(today)}` : 'Maior ou menor · modo livre';
    const progresso =
      mode === 'diaria'
        ? `<ol class="dots mm-dots" aria-label="Progresso: ${certos} de ${total}">${Array.from({ length: total }, (_, i) => {
            const cls = i < certos ? 'mm-dot-ok' : fim && i === certos && certos < total ? 'mm-dot-bad' : i === certos && !fim ? 'now' : '';
            return `<li class="dot ${cls}"></li>`;
          }).join('')}</ol>`
        : `<p class="mm-placar">Sequência: <b>${certos}</b> · Recorde: <b>${Math.max(mm.livreBest, certos)}</b></p>`;

    root.innerHTML = `
      <section class="card jd mm">
        <div class="jd-top">
          <p class="eyebrow">${eyebrow}</p>
          <nav class="jd-tabs" aria-label="Modo">
            <a href="#/maior-ou-menor"${mode === 'diaria' ? ' aria-current="page"' : ''}>Diário</a>
            <a href="#/maior-ou-menor/livre"${mode === 'livre' ? ' aria-current="page"' : ''}>Modo livre</a></nav>
        </div>
        <p class="t5-evento">${esc(tema.evento)}</p>
        <h1 class="jd-title">${esc(MM_ROTULO[tema.metrica])}: maior ou menor?</h1>
        <p class="lead">${
          mode === 'diaria'
            ? `<b>${total} comparações</b> de ${esc(m.explica)}. Errou, acabou — a sequência é a mesma para todo mundo hoje.`
            : `Compare ${esc(m.explica)} até errar. Quantos você acerta em sequência?`
        }</p>
        ${progresso}
        ${fim ? fimHtml(tema, seq, jogo.palpites, certos) : jogoHtml(tema, seq, certos)}
        <p class="fine">Fonte: estatísticas do evento no VLR.gg (jogadores com ${MIN_ROUNDS_MM} rounds ou mais). A sigla é o
          time do jogador naquele evento. <a href="#/como-jogar">Como funciona →</a></p>
      </section>`;

    if (fim) wireFim(certos, certos < jogo.palpites.length);
    else wireJogo(jogo, tema, seq);
    if (focar) root.querySelector<HTMLElement>(focar)?.focus({ preventScroll: true });
  }

  // ------------------------------------------------------------ jogo

  function jogoHtml(tema: MMTema, seq: MMItem[], i: number): string {
    return `
      <div class="mm-duelo" data-duelo>
        ${cartao(seq[i], tema, { valor: true, rotulo: 'Referência' })}
        <span class="mm-vs" aria-hidden="true">vs</span>
        <div data-alvo>${cartao(seq[i + 1], tema, { valor: false, rotulo: 'E este?' })}</div>
      </div>
      <p class="mm-pergunta">${esc(seq[i + 1][0])} teve ${esc(MM_ROTULO[tema.metrica])} <b>maior</b> ou <b>menor</b> que
        ${esc(seq[i][0])} (${esc(mmFormata(tema.metrica, seq[i][2]))})?</p>
      <div class="mm-botoes">
        <button class="btn big mm-btn mm-maior" data-palpite="maior"><span aria-hidden="true">▲</span> Maior</button>
        <button class="btn big mm-btn mm-menor" data-palpite="menor"><span aria-hidden="true">▼</span> Menor</button>
      </div>
      <p class="feedback" role="status" aria-live="polite" data-fb></p>
      <p class="fine mm-dica">No teclado: <b>↑</b> para maior, <b>↓</b> para menor.</p>`;
  }

  function responder(jogo: MMAndamento, tema: MMTema, seq: MMItem[], palpite: Palpite) {
    if (revelando) return;
    revelando = true;
    const i = jogo.palpites.length;
    const certo = palpite === respostaCerta(seq, i);
    jogo.palpites.push(palpite);
    const acabou = terminou(seq, jogo.palpites);
    if (acabou) {
      const score = acertos(seq, jogo.palpites);
      if (mode === 'diaria') {
        mm.dailies[today] = { key: today, temaId: jogo.temaId, palpites: [...jogo.palpites], score, finishedAt: Date.now() };
        mm.daily = null;
      } else {
        mm.livrePlayed++;
        mm.livreBest = Math.max(mm.livreBest, score);
      }
    }
    persist();

    // Revela o valor no lugar, espera um instante e segue (ou mostra o resultado).
    const alvo = root.querySelector<HTMLElement>('[data-alvo]')!;
    alvo.innerHTML = cartao(seq[i + 1], tema, { valor: true, estado: certo ? 'certo' : 'errado', rotulo: certo ? 'Acertou!' : 'Errou' });
    root.querySelectorAll<HTMLButtonElement>('[data-palpite]').forEach((b) => (b.disabled = true));
    root.querySelector<HTMLElement>('[data-fb]')!.innerHTML = `<span class="${certo ? 'mm-ok' : 'bad'}">${
      certo ? 'Certo' : 'Errado'
    }: ${esc(seq[i + 1][0])} teve ${esc(mmFormata(tema.metrica, seq[i + 1][2]))}.</span>`;
    const reduz = matchMedia('(prefers-reduced-motion: reduce)').matches;
    pausa = window.setTimeout(
      () => render(acabou ? '[data-end]' : `[data-palpite="${palpite}"]`),
      certo ? (reduz ? 700 : PAUSA_MS) : PAUSA_MS + 400,
    );
  }

  function wireJogo(jogo: MMAndamento, tema: MMTema, seq: MMItem[]) {
    root.querySelectorAll<HTMLButtonElement>('[data-palpite]').forEach((b) =>
      b.addEventListener('click', () => responder(jogo, tema, seq, b.dataset.palpite as Palpite)),
    );
  }

  // Atalhos ↑/↓ (só quando o foco não está em um campo de texto).
  const onKey = (e: KeyboardEvent) => {
    if (e.key !== 'ArrowUp' && e.key !== 'ArrowDown') return;
    if (e.altKey || e.ctrlKey || e.metaKey || (e.target as HTMLElement)?.closest?.('input, textarea, select')) return;
    const btn = root.querySelector<HTMLButtonElement>(`[data-palpite="${e.key === 'ArrowUp' ? 'maior' : 'menor'}"]:not(:disabled)`);
    if (!btn) return;
    e.preventDefault();
    btn.click();
  };
  window.addEventListener('keydown', onKey);

  // ------------------------------------------------------------ fim de jogo

  function textoShare(certos: number, errou: boolean): string {
    return shareMMText({ mode, key: today, score: certos, max: RODADAS_DIARIA, grid: gradeMM(certos, errou) });
  }

  function fimHtml(tema: MMTema, seq: MMItem[], palpites: Palpite[], certos: number): string {
    const errou = certos < palpites.length;
    const total = seq.length - 1;
    const titulo = !errou
      ? mode === 'diaria'
        ? `Perfeito: ${certos}/${total}!`
        : `Zerou a lista: ${certos} seguidos!`
      : mode === 'diaria'
        ? `Você acertou ${certos} de ${total}`
        : `Sequência de ${certos}`;
    const lista = seq
      .slice(0, Math.min(seq.length, palpites.length + 1))
      .map((item, i) => {
        const estado = i === 0 ? '' : i <= certos ? 'mm-li-ok' : 'mm-li-bad';
        const marca = i === 0 ? '' : i <= certos ? '🟩' : '🟥';
        return `<li class="${estado}"><span class="mm-li-marca" aria-hidden="true">${marca}</span>
          <span class="mm-li-nome">${esc(item[0])} <small>${esc(item[1])}</small></span>
          <b>${esc(mmFormata(tema.metrica, item[2]))}</b></li>`;
      })
      .join('');
    const s = computeMMStats(mm, today);
    const maxD = Math.max(1, ...s.distribution);
    const stats =
      mode === 'diaria'
        ? `<div class="jd-stats">
            <div class="stat"><b>${s.played}</b><span>Jogos</span></div>
            <div class="stat"><b>${String(s.avg).replace('.', ',')}</b><span>Média</span></div>
            <div class="stat"><b>${s.perfect}</b><span>Perfeitos</span></div>
            <div class="stat"><b>🔥 ${s.currentStreak}</b><span>Dias seguidos</span></div>
          </div>
          <ul class="hist jd-hist" aria-label="Dias por número de acertos">${s.distribution
            .map(
              (q, i) => `<li${i === certos ? ' class="jd-meu"' : ''}><span class="h-label">${i}</span>
                <span class="h-bar"><span style="width:${(q / maxD) * 100}%"></span></span><span class="h-n">${q}</span></li>`,
            )
            .join('')}</ul>`
        : `<p class="fine">Modo livre: recorde de ${mm.livreBest} seguido${mm.livreBest === 1 ? '' : 's'} em ${mm.livrePlayed} partida${
            mm.livrePlayed === 1 ? '' : 's'
          }.</p>`;
    return `
      <div class="reveal jd-end ${errou ? 'miss' : 'jd-win'}" role="status" tabindex="-1" data-end>
        <p class="reveal-label">${mode === 'diaria' ? 'Resultado de hoje' : 'Fim da partida'}</p>
        <p class="reveal-answer">${esc(titulo)}</p>
        <ol class="mm-lista" aria-label="Sequência com os valores">${lista}</ol>
        ${stats}
        <div class="share">
          <pre class="share-text" aria-label="Texto para compartilhar">${esc(textoShare(certos, errou))}</pre>
          <button class="btn primary" data-act="share">Compartilhar resultado</button>
          <p class="fine" role="status" data-share-status>O card não mostra os nomes nem a estatística — sem spoiler.</p>
        </div>
        <div class="hero-actions">
          <button class="btn" data-act="again">${mode === 'livre' ? 'Jogar de novo' : 'Jogar de novo (modo livre)'}</button>
          ${mode === 'diaria' ? '<span class="jd-next">Próxima sequência em <b data-countdown>--:--:--</b></span>' : '<a class="btn" href="#/maior-ou-menor">Sequência do dia</a>'}
        </div>
      </div>`;
  }

  function wireFim(certos: number, errou: boolean) {
    root.querySelector('[data-act="share"]')!.addEventListener('click', () => {
      void shareOrCopy(textoShare(certos, errou), root.querySelector<HTMLElement>('[data-share-status]')!);
    });
    root.querySelector('[data-act="again"]')!.addEventListener('click', () => {
      novaLivre();
      if (mode === 'livre') render('[data-palpite="maior"]');
      else location.hash = '#/maior-ou-menor/livre';
    });
    const cd = root.querySelector<HTMLElement>('[data-countdown]');
    if (cd) {
      const tick = () => {
        const ms = msUntilNextDaily();
        const parts = [Math.floor(ms / 3600000), Math.floor((ms % 3600000) / 60000), Math.floor((ms % 60000) / 1000)];
        cd.textContent = parts.map((x) => String(x).padStart(2, '0')).join(':');
      };
      tick();
      timer = window.setInterval(tick, 1000);
    }
  }

  render();
  return () => {
    limparTimers();
    window.removeEventListener('keydown', onKey);
  };
}
