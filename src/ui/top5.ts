import { METRICAS, MIN_ROUNDS, top5ById, top5Rounds, type Top5Round } from '../data/top5';
import { dailyNumber, formatDateBR, msUntilNextDaily } from '../game/daily';
import { EMOJI_COR, type Cor } from '../game/jogador';
import { shareTop5Text } from '../game/share';
import { computeJogadorStats, saveStore, type JogadorAndamento, type Store } from '../game/storage';
import {
  MAX_TENTATIVAS,
  avaliarOrdem,
  codificar,
  decodificar,
  gradeTop5,
  ordemCerta,
  ordemInicial,
  posicoesTravadas,
  top5Aleatorio,
  top5DoDia,
  trocar,
  vizinhoLivre,
  type Ordem,
} from '../game/top5';
import { esc, shareOrCopy } from './html';
import { mountRankingPanel } from './ranking';
import { liveInviteBox } from './live';
import { queueResult } from '../online/api';
import { guessPayload } from '../online/payload';

export interface Top5Options {
  mode: 'diaria' | 'livre';
  /** Data de hoje em America/Sao_Paulo (AAAA-MM-DD). */
  today: string;
}

const COR_TEXTO: Record<Cor, string> = {
  certo: 'posição certa',
  parcial: 'a uma posição de distância',
  errado: 'longe da posição certa',
};

/**
 * Monta o modo "Top 5" (diário ou livre). O estado fica em `store.top5`
 * (as tentativas enviadas sobrevivem a recarregar a página).
 * Retorna uma função de limpeza (timers e listeners globais).
 */
export function mountTop5(root: HTMLElement, store: Store, opts: Top5Options): () => void {
  const { mode, today } = opts;
  const t5 = store.top5;
  let timer: number | undefined;
  /** Arrumação atual na tela (ainda não enviada). */
  let ordem: Ordem = [];
  /** Posição selecionada para trocar (toque/clique), ou null. */
  let selecionada: number | null = null;
  let aviso = '';
  let soltarArrasto: (() => void) | null = null;

  const stopTimer = () => {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
  };
  const persist = () => saveStore(store);

  function partida(): JogadorAndamento {
    if (mode === 'diaria') {
      const feito = t5.dailies[today];
      if (feito && top5ById.has(feito.secretId)) return feito;
      if (!t5.daily || t5.daily.key !== today || !top5ById.has(t5.daily.secretId)) {
        t5.daily = { key: today, secretId: top5DoDia(today).id, guesses: [] };
        persist();
      }
      return t5.daily;
    }
    if (!t5.livre || !top5ById.has(t5.livre.secretId)) novaLivre();
    return t5.livre!;
  }

  function novaLivre() {
    t5.livre = { key: String(Date.now()), secretId: top5Aleatorio(top5Rounds, t5.livre?.secretId).id, guesses: [] };
    persist();
  }

  const tentativasDe = (jogo: JogadorAndamento) => jogo.guesses.map(decodificar).filter(Boolean) as Ordem[];

  function render(reiniciarOrdem: boolean, focar?: string) {
    stopTimer();
    soltarArrasto?.();
    const jogo = partida();
    const round = top5ById.get(jogo.secretId)!;
    const tentativas = tentativasDe(jogo);
    const venceu = tentativas.some(ordemCerta);
    const fim = venceu || tentativas.length >= MAX_TENTATIVAS;
    if (reiniciarOrdem || ordem.length === 0) {
      ordem = tentativas.length ? [...tentativas[tentativas.length - 1]] : ordemInicial(round.id, jogo.key);
      selecionada = null;
      aviso = '';
    }
    const m = METRICAS[round.metrica];
    const eyebrow = mode === 'diaria' ? `Top 5 #${dailyNumber(today)} · ${formatDateBR(today)}` : 'Top 5 · modo livre';

    root.innerHTML = `
      <section class="card jd t5">
        <div class="jd-top">
          <p class="eyebrow">${eyebrow}</p>
          <nav class="jd-tabs" aria-label="Modo">
            <a href="#/top5"${mode === 'diaria' ? ' aria-current="page"' : ''}>Diário</a>
            <a href="#/top5/livre"${mode === 'livre' ? ' aria-current="page"' : ''}>Modo livre</a></nav>
        </div>
        <p class="t5-evento">${esc(round.evento)}</p>
        <h1 class="jd-title">${esc(m.titulo)}</h1>
        <p class="lead">Estes são os 5 primeiros em <b>${esc(m.explica)}</b>. Coloque na ordem certa, do
          <b>1º</b> ao <b>5º</b>. Você tem <b>${MAX_TENTATIVAS} tentativas</b>.</p>
        ${fim ? fimHtml(round, venceu, tentativas) : jogoHtml(round, tentativas)}
        ${historicoHtml(tentativas)}
        <ul class="jd-legend" aria-label="Legenda">
          <li><span class="jd-dot jd-certo"></span>Posição certa (trava)</li>
          <li><span class="jd-dot jd-parcial"></span>A uma posição de distância</li>
          <li><span class="jd-dot jd-errado"></span>Mais longe</li>
        </ul>
        <p class="fine">Fonte: estatísticas do evento no VLR.gg${
          m.media ? ` (só quem jogou ${MIN_ROUNDS} rounds ou mais)` : ''
        }. A sigla é o time do jogador naquele evento. <a href="#/como-jogar">Como funciona →</a></p>
      </section>`;

    if (fim) wireFim(venceu, tentativas);
    else wireJogo(jogo, tentativas);
    // `focar` pode trazer alternativas separadas por " || ": vale a primeira que existir.
    for (const sel of focar?.split(' || ') ?? []) {
      const el = root.querySelector<HTMLElement>(sel);
      if (el) {
        el.focus({ preventScroll: true });
        break;
      }
    }
  }

  // ------------------------------------------------------------ jogo

  function jogoHtml(round: Top5Round, tentativas: Ordem[]): string {
    const travadas = posicoesTravadas(tentativas);
    const ultima = tentativas[tentativas.length - 1];
    const cores = ultima ? avaliarOrdem(ultima) : null;
    const itens = ordem
      .map((real, pos) => {
        const [nome, time] = round.itens[real];
        const travada = travadas.has(pos);
        // A cor da última tentativa só vale enquanto o item não saiu do lugar.
        const cor = travada ? 'certo' : cores && ultima[pos] === real ? cores[pos] : null;
        const sel = selecionada === pos;
        const sobe = !travada && vizinhoLivre(pos, -1, travadas) !== null;
        const desce = !travada && vizinhoLivre(pos, 1, travadas) !== null;
        return `<li class="t5-item${cor ? ` t5-${cor}` : ''}${travada ? ' t5-lock' : ''}${sel ? ' t5-sel' : ''}" data-pos="${pos}">
          <span class="t5-rank" aria-hidden="true">${pos + 1}º</span>
          <button type="button" class="t5-pick" data-pick="${pos}" ${travada ? 'disabled' : `aria-pressed="${sel}"`}
            aria-label="${pos + 1}º: ${esc(nome)} (${esc(time)})${cor ? ` — ${COR_TEXTO[cor]}` : ''}${
              travada ? '' : sel ? '. Selecionado: escolha outro para trocar' : '. Toque para selecionar e trocar'
            }">
            <span class="t5-nome">${esc(nome)}</span><span class="t5-time">${esc(time)}</span>
          </button>
          ${
            travada
              ? '<span class="t5-ok" aria-hidden="true">✓</span>'
              : `<span class="t5-moves">
                  <button type="button" class="t5-mv" data-mv="-1" data-from="${pos}" ${sobe ? '' : 'disabled'} aria-label="Subir ${esc(nome)}">↑</button>
                  <button type="button" class="t5-mv" data-mv="1" data-from="${pos}" ${desce ? '' : 'disabled'} aria-label="Descer ${esc(nome)}">↓</button>
                  <span class="t5-grip" data-grip="${pos}" aria-hidden="true" title="Arraste para trocar">⠿</span>
                </span>`
          }
        </li>`;
      })
      .join('');
    return `
      <ol class="t5-list" aria-label="Sua ordem, do 1º ao 5º">${itens}</ol>
      <p class="feedback" role="status" aria-live="polite" data-fb>${aviso ? `<span class="bad">${esc(aviso)}</span>` : ''}</p>
      <div class="actions">
        <button class="btn primary big" data-act="conferir">Conferir ordem
          <span class="t5-tent">${tentativas.length + 1}/${MAX_TENTATIVAS}</span></button>
      </div>
      <p class="fine t5-dica">Toque em dois jogadores para trocá-los de lugar, use as setas ou arraste pelo ⠿.</p>`;
  }

  function historicoHtml(tentativas: Ordem[]): string {
    if (!tentativas.length) return '';
    return `<ol class="t5-hist" aria-label="Tentativas anteriores">${tentativas
      .map((t, i) => {
        const cores = avaliarOrdem(t);
        const certos = cores.filter((c) => c === 'certo').length;
        return `<li><span class="t5-hist-n">Tentativa ${i + 1}</span>
          <span class="t5-hist-sq" aria-label="${certos} de 5 na posição certa">${cores.map((c) => EMOJI_COR[c]).join('')}</span></li>`;
      })
      .join('')}</ol>`;
  }

  function mover(a: number, b: number, focar?: string) {
    ordem = trocar(ordem, a, b);
    selecionada = null;
    aviso = '';
    render(false, focar);
  }

  function wireJogo(jogo: JogadorAndamento, tentativas: Ordem[]) {
    const travadas = posicoesTravadas(tentativas);
    const list = root.querySelector<HTMLElement>('.t5-list')!;

    list.addEventListener('click', (e) => {
      const alvo = e.target as HTMLElement;
      const mv = alvo.closest<HTMLElement>('[data-mv]');
      if (mv) {
        const de = Number(mv.dataset.from);
        const dir = Number(mv.dataset.mv) as -1 | 1;
        const para = vizinhoLivre(de, dir, travadas);
        // O foco acompanha o jogador que foi movido.
        if (para !== null) mover(de, para, `[data-mv="${dir}"][data-from="${para}"]:not(:disabled) || [data-pick="${para}"]`);
        return;
      }
      const pick = alvo.closest<HTMLElement>('[data-pick]');
      if (!pick) return;
      const pos = Number(pick.dataset.pick);
      if (selecionada === null) {
        selecionada = pos;
        render(false, `[data-pick="${pos}"]`);
      } else if (selecionada === pos) {
        selecionada = null;
        render(false, `[data-pick="${pos}"]`);
      } else mover(selecionada, pos, `[data-pick="${pos}"]`);
    });

    // Arrastar pelo ⠿ (mouse ou dedo): solta em cima de outro jogador para trocar os dois.
    list.addEventListener('pointerdown', (e) => {
      const grip = (e.target as HTMLElement).closest<HTMLElement>('[data-grip]');
      if (!grip) return;
      e.preventDefault();
      const de = Number(grip.dataset.grip);
      const item = grip.closest<HTMLElement>('.t5-item')!;
      const y0 = e.clientY;
      let alvo: number | null = null;
      const livres = [...list.querySelectorAll<HTMLElement>('.t5-item:not(.t5-lock)')];
      item.classList.add('t5-drag');
      const onMove = (ev: PointerEvent) => {
        item.style.transform = `translateY(${ev.clientY - y0}px)`;
        alvo = null;
        for (const li of livres) {
          if (li === item) continue;
          const r = li.getBoundingClientRect();
          const dentro = ev.clientY >= r.top && ev.clientY <= r.bottom;
          li.classList.toggle('t5-alvo', dentro);
          if (dentro) alvo = Number(li.dataset.pos);
        }
      };
      const fim = () => {
        window.removeEventListener('pointermove', onMove);
        window.removeEventListener('pointerup', onUp);
        window.removeEventListener('pointercancel', fim);
        soltarArrasto = null;
        item.classList.remove('t5-drag');
        item.style.transform = '';
        livres.forEach((li) => li.classList.remove('t5-alvo'));
      };
      const onUp = () => {
        const para = alvo;
        fim();
        if (para !== null) mover(de, para);
      };
      window.addEventListener('pointermove', onMove);
      window.addEventListener('pointerup', onUp);
      window.addEventListener('pointercancel', fim);
      soltarArrasto = fim;
    });

    root.querySelector('[data-act="conferir"]')!.addEventListener('click', () => {
      const cod = codificar(ordem);
      if (jogo.guesses.includes(cod)) {
        aviso = 'Você já tentou essa ordem. Troque alguém de lugar.';
        return render(false, '[data-act="conferir"]');
      }
      jogo.guesses.push(cod);
      const venceu = ordemCerta(ordem);
      const acabou = venceu || jogo.guesses.length >= MAX_TENTATIVAS;
      if (acabou) {
        if (mode === 'diaria') {
          t5.dailies[today] = { ...jogo, guesses: [...jogo.guesses], won: venceu, finishedAt: Date.now() };
          t5.daily = null;
          queueResult(today, guessPayload('top5', t5.dailies[today]));
        } else {
          jogo.won = venceu;
          t5.livrePlayed++;
          if (venceu) t5.livreWon++;
        }
      }
      persist();
      render(true, acabou ? '[data-end]' : '[data-act="conferir"]');
    });
  }

  // ------------------------------------------------------------ fim de jogo

  function textoShare(venceu: boolean, tentativas: Ordem[]): string {
    return shareTop5Text({
      mode,
      key: today,
      won: venceu,
      guesses: tentativas.length,
      max: MAX_TENTATIVAS,
      grid: gradeTop5(tentativas),
    });
  }

  function fimHtml(round: Top5Round, venceu: boolean, tentativas: Ordem[]): string {
    const n = tentativas.length;
    const m = METRICAS[round.metrica];
    const s = computeJogadorStats(t5, today, MAX_TENTATIVAS);
    const maxD = Math.max(1, ...s.distribution);
    const ultima = tentativas[n - 1];
    const resposta = round.itens
      .map(([nome, time, valor], real) => {
        const acertou = ultima[real] === real;
        return `<li class="t5-item ${acertou ? 't5-certo' : 't5-errado'}">
          <span class="t5-rank" aria-hidden="true">${real + 1}º</span>
          <span class="t5-pick"><span class="t5-nome">${esc(nome)}</span><span class="t5-time">${esc(time)}</span></span>
          <b class="t5-valor">${esc(m.formata(valor))}</b></li>`;
      })
      .join('');
    const stats =
      mode === 'diaria'
        ? `<div class="jd-stats">
            <div class="stat"><b>${s.played}</b><span>Jogos</span></div>
            <div class="stat"><b>${s.played ? Math.round((s.won / s.played) * 100) : 0}%</b><span>Vitórias</span></div>
            <div class="stat"><b>🔥 ${s.currentStreak}</b><span>Sequência</span></div>
            <div class="stat"><b>${s.bestStreak}</b><span>Recorde</span></div>
          </div>
          <ul class="hist jd-hist" aria-label="Vitórias por número de tentativas">${s.distribution
            .map(
              (q, i) => `<li${venceu && i === n - 1 ? ' class="jd-meu"' : ''}><span class="h-label">${i + 1}</span>
                <span class="h-bar"><span style="width:${(q / maxD) * 100}%"></span></span><span class="h-n">${q}</span></li>`,
            )
            .join('')}</ul>`
        : `<p class="fine">Modo livre: ${t5.livreWon} vitória${t5.livreWon === 1 ? '' : 's'} em ${t5.livrePlayed} partida${
            t5.livrePlayed === 1 ? '' : 's'
          } (não conta para a sequência).</p>`;
    return `
      <div class="reveal jd-end ${venceu ? 'jd-win' : 'miss'}" role="status" tabindex="-1" data-end>
        <p class="reveal-label">${
          venceu ? (n === 1 ? 'De primeira!' : `Acertou na ${n}ª tentativa!`) : 'Não foi dessa vez — a ordem certa era'
        }</p>
        <ol class="t5-list t5-resposta" aria-label="Ordem certa, com os valores">${resposta}</ol>
        ${stats}
        <div class="share">
          <pre class="share-text" aria-label="Texto para compartilhar">${esc(textoShare(venceu, tentativas))}</pre>
          <button class="btn primary" data-act="share">Compartilhar resultado</button>
          <p class="fine" role="status" data-share-status>O card não mostra os nomes nem a pergunta — sem spoiler.</p>
        </div>
        ${mode === 'diaria' ? '<div data-rk-panel></div>' : ''}
        ${liveInviteBox('top5')}
        <div class="hero-actions">
          <button class="btn" data-act="again">${mode === 'livre' ? 'Jogar de novo' : 'Jogar de novo (modo livre)'}</button>
          ${mode === 'diaria' ? '<span class="jd-next">Próximo Top 5 em <b data-countdown>--:--:--</b></span>' : '<a class="btn" href="#/top5">Top 5 do dia</a>'}
        </div>
      </div>`;
  }

  function wireFim(venceu: boolean, tentativas: Ordem[]) {
    root.querySelector('[data-act="share"]')!.addEventListener('click', () => {
      void shareOrCopy(textoShare(venceu, tentativas), root.querySelector<HTMLElement>('[data-share-status]')!);
    });
    root.querySelector('[data-act="again"]')!.addEventListener('click', () => {
      novaLivre();
      if (mode === 'livre') render(true, '[data-act="conferir"]');
      else location.hash = '#/top5/livre';
    });
    if (mode === 'diaria') {
      // Partida terminada ainda no prazo e não enviada (ex.: jogada antes de criar o apelido): entra na fila.
      const feito = t5.dailies[today];
      if (feito) queueResult(today, guessPayload('top5', feito));
      mountRankingPanel(root.querySelector('[data-rk-panel]'), 'top5', today);
    }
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

  render(true);
  return () => {
    stopTimer();
    soltarArrasto?.();
  };
}
