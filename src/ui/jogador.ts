import {
  AGENTES,
  FUNCOES,
  PAISES,
  playerById,
  players,
  REGIOES,
  TIMES,
  type ProPlayer,
} from '../data/players';
import { dailyNumber, formatDateBR, msUntilNextDaily } from '../game/daily';
import {
  ATRIBUTOS,
  MAX_PALPITES,
  acertou,
  buscarJogadores,
  compararPalpite,
  gradeEmoji,
  idadeEm,
  jogadorAleatorio,
  jogadorDoDia,
  jogadorExato,
  type Atributo,
  type Celula,
} from '../game/jogador';
import { shareJogadorText } from '../game/share';
import { computeJogadorStats, saveStore, type JogadorAndamento, type Store } from '../game/storage';
import { esc, shareOrCopy } from './html';
import { mountRankingPanel } from './ranking';
import { liveInviteBox } from './live';
import { queueResult } from '../online/api';
import { guessPayload } from '../online/payload';

export interface JogadorOptions {
  mode: 'diaria' | 'livre';
  /** Data de hoje em America/Sao_Paulo (AAAA-MM-DD). */
  today: string;
}

const ROTULOS: Record<Atributo, { nome: string; curto: string }> = {
  time: { nome: 'Time', curto: 'Time' },
  regiao: { nome: 'Região', curto: 'Região' },
  pais: { nome: 'País', curto: 'País' },
  funcao: { nome: 'Função em 2026', curto: 'Função' },
  agente: { nome: 'Agente mais jogado em 2026', curto: 'Agente' },
  idade: { nome: 'Idade', curto: 'Idade' },
  estreia: { nome: 'Na liga do VCT desde', curto: 'Liga desde' },
};
const COR_TEXTO = { certo: 'certo', parcial: 'quase', errado: 'errado' } as const;

/** "BR" → 🇧🇷 (indicadores regionais). Em sistemas sem emoji de bandeira aparece a sigla. */
export function bandeira(iso: string): string {
  return [...iso.toUpperCase()].map((c) => String.fromCodePoint(0x1f1e6 + c.charCodeAt(0) - 65)).join('');
}

function valorCelula(p: ProPlayer, attr: Atributo, hoje: string): { html: string; texto: string } {
  switch (attr) {
    case 'time':
      return { html: esc(TIMES[p.time].tag), texto: TIMES[p.time].nome };
    case 'regiao': {
      const r = REGIOES[TIMES[p.time].regiao];
      return { html: esc(r.curto), texto: r.nome };
    }
    case 'pais':
      return {
        html: `<span class="jd-flag" aria-hidden="true">${bandeira(p.pais)}</span><span class="jd-iso">${esc(p.pais.toUpperCase())}</span>`,
        texto: PAISES[p.pais].nome,
      };
    case 'funcao': {
      const f = FUNCOES[p.funcao];
      return { html: `<span class="jd-full">${esc(f.nome)}</span><span class="jd-short">${esc(f.curto)}</span>`, texto: f.nome };
    }
    case 'agente':
      return { html: esc(AGENTES[p.agente].nome), texto: AGENTES[p.agente].nome };
    case 'idade': {
      const n = idadeEm(p.nascimento, hoje);
      return { html: String(n), texto: `${n} anos` };
    }
    case 'estreia':
      return { html: String(p.estreia), texto: String(p.estreia) };
  }
}

export function linhaHtml(p: ProPlayer, celulas: Celula[], hoje: string, n: number, nova: boolean): string {
  const cells = celulas
    .map((c, i) => {
      const v = valorCelula(p, c.attr, hoje);
      const seta = c.seta === 'cima' ? '↑' : c.seta === 'baixo' ? '↓' : '';
      const dica = c.seta === 'cima' ? ', o certo é maior' : c.seta === 'baixo' ? ', o certo é menor' : '';
      return `<div class="jd-cell jd-${c.cor}" role="cell" style="--i:${i}"
        aria-label="${esc(ROTULOS[c.attr].nome)}: ${esc(v.texto)} — ${COR_TEXTO[c.cor]}${dica}" title="${esc(ROTULOS[c.attr].nome)}: ${esc(v.texto)}">
        <span class="jd-val">${v.html}</span>${seta ? `<span class="jd-seta" aria-hidden="true">${seta}</span>` : ''}</div>`;
    })
    .join('');
  return `<div class="jd-row${nova ? ' jd-nova' : ''}" role="row">
    <div class="jd-name" role="rowheader"><span class="jd-n">${n}</span>${esc(p.nome)}</div>${cells}</div>`;
}

export function resumoJogador(p: ProPlayer, hoje: string): string {
  const t = TIMES[p.time];
  return [
    t.nome,
    REGIOES[t.regiao].nome,
    PAISES[p.pais].nome,
    `${FUNCOES[p.funcao].nome} de ${AGENTES[p.agente].nome} em 2026`,
    `${idadeEm(p.nascimento, hoje)} anos`,
    `na liga do VCT desde ${p.estreia}`,
  ].join(' · ');
}

/**
 * Monta o modo "Jogador do dia" (diário ou livre). O estado fica em
 * `store.jogador`, então recarregar a página não perde os palpites.
 * Retorna uma função de limpeza (timers).
 */
export function mountJogador(root: HTMLElement, store: Store, opts: JogadorOptions): () => void {
  const { mode, today } = opts;
  const jd = store.jogador;
  let timer: number | undefined;
  /** Índice da opção destacada no autocomplete (-1 = nenhuma). */
  let ativo = -1;
  let sugestoes: ProPlayer[] = [];

  const stopTimer = () => {
    if (timer !== undefined) window.clearInterval(timer);
    timer = undefined;
  };
  const persist = () => saveStore(store);

  function partida(): JogadorAndamento {
    if (mode === 'diaria') {
      const feito = jd.dailies[today];
      if (feito && playerById.has(feito.secretId)) return feito;
      if (!jd.daily || jd.daily.key !== today || !playerById.has(jd.daily.secretId)) {
        jd.daily = { key: today, secretId: jogadorDoDia(today, players).id, guesses: [] };
        persist();
      }
      return jd.daily;
    }
    if (!jd.livre || !playerById.has(jd.livre.secretId)) novaLivre();
    return jd.livre!;
  }

  function novaLivre() {
    jd.livre = { key: String(Date.now()), secretId: jogadorAleatorio(players, jd.livre?.secretId).id, guesses: [] };
    persist();
  }

  function render(focar: boolean, novaLinha = false) {
    stopTimer();
    const jogo = partida();
    const secreto = playerById.get(jogo.secretId)!;
    const palpites = jogo.guesses.map((id) => playerById.get(id)).filter(Boolean) as ProPlayer[];
    const linhas = palpites.map((p) => compararPalpite(p, secreto, today));
    const venceu = linhas.some(acertou);
    const fim = venceu || palpites.length >= MAX_PALPITES;

    const eyebrow =
      mode === 'diaria' ? `Jogador do dia #${dailyNumber(today)} · ${formatDateBR(today)}` : 'Jogador do dia · modo livre';
    const tabs = `<nav class="jd-tabs" aria-label="Modo">
      <a href="#/jogador"${mode === 'diaria' ? ' aria-current="page"' : ''}>Diário</a>
      <a href="#/jogador/livre"${mode === 'livre' ? ' aria-current="page"' : ''}>Modo livre</a></nav>`;

    const board = palpites.length
      ? `<div class="jd-board" role="table" aria-label="Seus palpites">
          <div class="jd-head" role="row"><span class="jd-name" role="columnheader">Jogador</span>${ATRIBUTOS.map(
            (a) => `<span role="columnheader">${ROTULOS[a].curto}</span>`,
          ).join('')}</div>
          ${palpites
            .map((p, i) => linhaHtml(p, linhas[i], today, i + 1, novaLinha && i === palpites.length - 1))
            .reverse()
            .join('')}
        </div>`
      : `<p class="jd-empty">Comece por qualquer jogador — as cores mostram o quão perto você chegou.</p>`;

    const form = fim
      ? ''
      : `<form class="guess jd-form" autocomplete="off">
          <div class="jd-combo">
            <label class="sr-only" for="jd-input">Nome do jogador</label>
            <input id="jd-input" type="text" role="combobox" aria-expanded="false" aria-controls="jd-list"
              aria-autocomplete="list" placeholder="Digite o nick de um pro player…" autocapitalize="off"
              autocorrect="off" spellcheck="false" enterkeyhint="send" />
            <ul id="jd-list" class="jd-list" role="listbox" aria-label="Jogadores" hidden></ul>
          </div>
          <button class="btn primary" type="submit">Chutar</button>
        </form>
        <p class="feedback" role="status" aria-live="polite" data-fb></p>`;

    root.innerHTML = `
      <section class="card jd">
        <div class="jd-top">
          <p class="eyebrow">${eyebrow}</p>${tabs}
        </div>
        <h1 class="jd-title">Quem é o pro player?</h1>
        <p class="lead">${
          mode === 'diaria'
            ? `Um jogador secreto do VCT por dia, o mesmo para todo mundo. Você tem <b>${MAX_PALPITES} palpites</b>.`
            : `Jogador aleatório, quantas vezes quiser. Você tem <b>${MAX_PALPITES} palpites</b>.`
        }</p>
        ${fim ? fimHtml(secreto, venceu, palpites.length, linhas) : ''}
        ${form}
        ${fim ? '' : `<p class="jd-count">Palpite <b>${palpites.length + 1}</b> de ${MAX_PALPITES}</p>`}
        ${board}
        <ul class="jd-legend" aria-label="Legenda">
          <li><span class="jd-dot jd-certo"></span>Igual</li>
          <li><span class="jd-dot jd-parcial"></span>Quase (mesma liga, continente ou classe; valor próximo)</li>
          <li><span class="jd-dot jd-errado"></span>Diferente</li>
          <li><b>↑ ↓</b> o certo é maior / menor</li>
        </ul>
        <p class="fine">Time, função e agente consideram a temporada VCT 2026 (elenco e agente mais jogado até o fim do
          Stage 2) — quem mudou de função ao longo da carreira aparece com a de 2026. “Liga desde” é o primeiro ano do
          jogador nas ligas de franquia do VCT (criadas em 2023; China em 2024), não o começo da carreira.
          <a href="#/como-jogar">Como funciona →</a></p>
      </section>`;

    if (fim) wireFim(jogo, venceu, linhas);
    else wireForm(jogo, focar);
  }

  // ------------------------------------------------------------ fim de jogo

  function fimHtml(secreto: ProPlayer, venceu: boolean, n: number, linhas: Celula[][]): string {
    const s = computeJogadorStats(jd, today, MAX_PALPITES);
    const texto = shareJogadorText({
      mode,
      key: today,
      won: venceu,
      guesses: n,
      max: MAX_PALPITES,
      grid: gradeEmoji(linhas),
    });
    const maxD = Math.max(1, ...s.distribution);
    const stats =
      mode === 'diaria'
        ? `<div class="jd-stats">
            <div class="stat"><b>${s.played}</b><span>Jogos</span></div>
            <div class="stat"><b>${s.played ? Math.round((s.won / s.played) * 100) : 0}%</b><span>Vitórias</span></div>
            <div class="stat"><b>🔥 ${s.currentStreak}</b><span>Sequência</span></div>
            <div class="stat"><b>${s.bestStreak}</b><span>Recorde</span></div>
          </div>
          <ul class="hist jd-hist" aria-label="Vitórias por número de palpites">${s.distribution
            .map(
              (q, i) => `<li${venceu && i === n - 1 ? ' class="jd-meu"' : ''}><span class="h-label">${i + 1}</span>
                <span class="h-bar"><span style="width:${(q / maxD) * 100}%"></span></span><span class="h-n">${q}</span></li>`,
            )
            .join('')}</ul>`
        : `<p class="fine">Modo livre: ${jd.livreWon} vitória${jd.livreWon === 1 ? '' : 's'} em ${jd.livrePlayed} partida${
            jd.livrePlayed === 1 ? '' : 's'
          } (não conta para a sequência).</p>`;
    return `
      <div class="reveal jd-end ${venceu ? 'jd-win' : 'miss'}" role="status" tabindex="-1" data-end>
        <p class="reveal-label">${venceu ? (n === 1 ? 'De primeira!' : `Acertou em ${n} palpites!`) : 'Não foi dessa vez — era'}</p>
        <p class="reveal-answer"><span aria-hidden="true">${bandeira(secreto.pais)}</span> ${esc(secreto.nome)}</p>
        <p class="reveal-why">${esc(resumoJogador(secreto, today))}</p>
        ${stats}
        <div class="share">
          <pre class="share-text" aria-label="Texto para compartilhar">${esc(texto)}</pre>
          <button class="btn primary" data-act="share">Compartilhar resultado</button>
          <p class="fine" role="status" data-share-status>O card não mostra o nome do jogador — sem spoiler.</p>
        </div>
        ${mode === 'diaria' ? '<div data-rk-panel></div>' : ''}
        ${liveInviteBox('jogador')}
        <div class="hero-actions">
          <button class="btn" data-act="again">${mode === 'livre' ? 'Jogar de novo' : 'Jogar de novo (modo livre)'}</button>
          ${mode === 'diaria' ? '<span class="jd-next">Próximo jogador em <b data-countdown>--:--:--</b></span>' : '<a class="btn" href="#/jogador">Jogador do dia</a>'}
        </div>
      </div>`;
  }

  function wireFim(_jogo: JogadorAndamento, venceu: boolean, linhas: Celula[][]) {
    const texto = shareJogadorText({
      mode,
      key: today,
      won: venceu,
      guesses: linhas.length,
      max: MAX_PALPITES,
      grid: gradeEmoji(linhas),
    });
    root.querySelector('[data-act="share"]')!.addEventListener('click', () => {
      void shareOrCopy(texto, root.querySelector<HTMLElement>('[data-share-status]')!);
    });
    root.querySelector('[data-act="again"]')!.addEventListener('click', () => {
      novaLivre();
      if (mode === 'livre') render(true);
      else location.hash = '#/jogador/livre';
    });
    if (mode === 'diaria') {
      // Partida terminada ainda no prazo e não enviada (ex.: jogada antes de criar o apelido): entra na fila.
      const feito = jd.dailies[today];
      if (feito) queueResult(today, guessPayload('jogador_do_dia', feito));
      mountRankingPanel(root.querySelector('[data-rk-panel]'), 'jogador_do_dia', today);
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

  // ------------------------------------------------------------ palpites

  function chutar(jogo: JogadorAndamento, p: ProPlayer) {
    jogo.guesses.push(p.id);
    const venceu = p.id === jogo.secretId;
    if (venceu || jogo.guesses.length >= MAX_PALPITES) {
      if (mode === 'diaria') {
        jd.dailies[today] = { ...jogo, guesses: [...jogo.guesses], won: venceu, finishedAt: Date.now() };
        jd.daily = null;
        queueResult(today, guessPayload('jogador_do_dia', jd.dailies[today]));
      } else {
        jogo.won = venceu;
        jd.livrePlayed++;
        if (venceu) jd.livreWon++;
      }
    }
    persist();
    render(true, true);
    if (venceu || jogo.guesses.length >= MAX_PALPITES) root.querySelector<HTMLElement>('[data-end]')?.focus();
  }

  function wireForm(jogo: JogadorAndamento, focar: boolean) {
    const form = root.querySelector<HTMLFormElement>('.jd-form')!;
    const input = root.querySelector<HTMLInputElement>('#jd-input')!;
    const list = root.querySelector<HTMLUListElement>('#jd-list')!;
    const fb = root.querySelector<HTMLElement>('[data-fb]')!;

    const fechar = () => {
      list.hidden = true;
      input.setAttribute('aria-expanded', 'false');
      input.removeAttribute('aria-activedescendant');
      ativo = -1;
    };
    const marcar = () => {
      list.querySelectorAll('li').forEach((li, i) => li.setAttribute('aria-selected', String(i === ativo)));
      if (ativo >= 0) {
        input.setAttribute('aria-activedescendant', `jd-opt-${ativo}`);
        list.children[ativo]?.scrollIntoView({ block: 'nearest' });
      } else input.removeAttribute('aria-activedescendant');
    };
    const atualizar = () => {
      sugestoes = buscarJogadores(input.value, players, jogo.guesses);
      ativo = -1;
      if (!sugestoes.length) return fechar();
      list.innerHTML = sugestoes
        .map((p, i) => `<li id="jd-opt-${i}" role="option" aria-selected="false" data-id="${esc(p.id)}">${esc(p.nome)}</li>`)
        .join('');
      list.hidden = false;
      input.setAttribute('aria-expanded', 'true');
    };
    const erro = (msg: string) => {
      fb.innerHTML = `<span class="bad">${esc(msg)}</span>`;
      form.classList.remove('shake');
      void form.offsetWidth;
      form.classList.add('shake');
    };

    input.addEventListener('input', () => {
      fb.textContent = '';
      atualizar();
    });
    input.addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        if (list.hidden) atualizar();
        if (!sugestoes.length) return;
        e.preventDefault();
        const d = e.key === 'ArrowDown' ? 1 : -1;
        ativo = ativo === -1 && d === -1 ? sugestoes.length - 1 : (ativo + d + sugestoes.length) % sugestoes.length;
        marcar();
      } else if (e.key === 'Escape' && !list.hidden) {
        e.preventDefault();
        fechar();
      }
    });
    input.addEventListener('blur', () => window.setTimeout(fechar, 120));
    // mousedown (e não click) para escolher antes do blur fechar a lista.
    list.addEventListener('mousedown', (e) => {
      const li = (e.target as HTMLElement).closest<HTMLElement>('li[data-id]');
      if (!li) return;
      e.preventDefault();
      chutar(jogo, playerById.get(li.dataset.id!)!);
    });
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (ativo >= 0 && sugestoes[ativo]) return chutar(jogo, sugestoes[ativo]);
      const q = input.value.trim();
      if (!q) return erro('Digite o nick de um jogador.');
      const exato = jogadorExato(q, players);
      if (exato && jogo.guesses.includes(exato.id)) return erro(`Você já chutou ${exato.nome}.`);
      const atuais = buscarJogadores(q, players, jogo.guesses);
      const escolhido = exato ?? (atuais.length === 1 ? atuais[0] : undefined);
      if (escolhido) return chutar(jogo, escolhido);
      erro(atuais.length ? 'Escolha um jogador da lista.' : 'Esse jogador não está na lista.');
    });
    if (focar) input.focus({ preventScroll: true });
  }

  render(!matchMedia('(pointer: coarse)').matches);
  return stopTimer;
}
