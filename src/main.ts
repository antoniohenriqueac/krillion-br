import './style.css';
import { allPrompts, categories, getCategory, promptById } from './data';
import {
  archiveDates,
  dailyNumber,
  dateKeyInSaoPaulo,
  formatDateBR,
  LAUNCH_DATE,
  msUntilNextDaily,
  pickDaily,
  hashString,
} from './game/daily';
import { MAX_POINTS_PER_GAME, PROMPTS_PER_GAME, SECONDS_PER_PROMPT, formatPoints, tierFor } from './game/scoring';
import { MAX_PALPITES } from './game/jogador';
import { computeJogadorStats, computeStats, loadStore, saveStore, type GameRecord, type Store } from './game/storage';
import { shareText } from './game/share';
import { mountGame, squares } from './ui/game';
import { answersTable, esc, reportLink, shareOrCopy, zonesLegend } from './ui/html';
import { mountJogador } from './ui/jogador';
import { modesMenu } from './ui/modes';

const main = document.getElementById('main')!;
let store: Store = loadStore();
let cleanup: (() => void) | null = null;
/** Última partida extra (ilimitado/categoria) para mostrar o resultado. */
let lastExtra: GameRecord | null = null;

const today = () => dateKeyInSaoPaulo();
const dailyIds = (key: string) => pickDaily(key, allPrompts, PROMPTS_PER_GAME).map((p) => p.id);

function setTitle(t: string) {
  document.title = t ? `${t} · Trivia VLR` : 'Trivia VLR — trivia de respostas raras de Valorant';
}

function go(hash: string) {
  if (location.hash === hash) route();
  else location.hash = hash;
}

// ---------------------------------------------------------------- Início

function viewHome() {
  setTitle('');
  const t = today();
  const done = store.dailies[t];
  const stats = computeStats(store, t);
  const inProg = store.inProgress;
  const resume =
    inProg && inProg.mode !== 'diaria'
      ? `<a class="resume" href="${resumeHref(inProg.mode, inProg.key)}">
          <span class="resume-dot" aria-hidden="true"></span>
          Partida em andamento · round ${inProg.results.length + 1} de ${inProg.promptIds.length}
          <span class="resume-go">Continuar →</span></a>`
      : '';
  main.innerHTML = `
    <section class="hero">
      <p class="pill"><span class="pill-dot" aria-hidden="true"></span>Diária #${dailyNumber(t)} · ${formatDateBR(t)}</p>
      <h1>Pense no que <em>ninguém</em> pensou.</h1>
      <p class="lead">${PROMPTS_PER_GAME} rounds de ${SECONDS_PER_PROMPT} segundos. Qualquer resposta certa vale —
        mas as mais raras valem muito mais.</p>
      <div class="hero-actions">
        <a class="btn primary big" href="#/diaria">${done ? 'Ver meu resultado de hoje' : 'Jogar a diária'} <span aria-hidden="true">→</span></a>
        <a class="btn big" href="#/ilimitado">Modo ilimitado</a>
      </div>
      ${resume}
      ${modesMenu(store, t)}
      <div class="tiles">
        ${
          done
            ? `<div class="tile tile-accent"><span class="tile-label">Hoje</span><b>${formatPoints(done.score)}</b>
                <span class="tile-sub">${squares(done)}</span></div>`
            : `<div class="tile"><span class="tile-label">Máximo</span><b>${formatPoints(MAX_POINTS_PER_GAME)}</b>
                <span class="tile-sub">pontos por partida</span></div>`
        }
        <div class="tile"><span class="tile-label">🔥 Sequência</span><b>${stats.currentStreak}</b>
          <span class="tile-sub">recorde: ${stats.bestStreak}</span></div>
        <div class="tile"><span class="tile-label">Próxima diária</span><b data-countdown>--:--:--</b>
          <span class="tile-sub">meia-noite de Brasília</span></div>
      </div>
    </section>

    <section class="section">
      <div class="section-head">
        <h2>Zonas de pontuação</h2>
        <p>Raridade = % estimada de jogadores que dariam aquela resposta. Menor %, mais pontos.
          <a href="#/como-jogar">Regras completas →</a></p>
      </div>
      ${zonesLegend()}
    </section>

    <section class="section">
      <div class="section-head">
        <h2>Jogar por categoria</h2>
        <p>${categories.length} categorias · ${allPrompts.length} rounds no total</p>
      </div>
      <div class="cat-grid">
        ${categories
          .map(
            (c) => `<a class="cat" href="#/categoria/${esc(c.id)}" style="--hue:${hashString(c.id) % 360}">
              <span class="cat-emoji" aria-hidden="true">${esc(c.emoji)}</span>
              <span class="cat-name">${esc(c.name)}</span>
              <span class="cat-desc">${esc(c.description)}</span>
              <span class="cat-foot"><span class="cat-count">${c.prompts.length} rounds</span><span class="cat-go" aria-hidden="true">→</span></span>
            </a>`,
          )
          .join('')}
      </div>
    </section>`;

  const cd = main.querySelector<HTMLElement>('[data-countdown]')!;
  const tick = () => {
    const ms = msUntilNextDaily();
    const h = Math.floor(ms / 3600000);
    const m = Math.floor((ms % 3600000) / 60000);
    const sec = Math.floor((ms % 60000) / 1000);
    cd.textContent = [h, m, sec].map((n) => String(n).padStart(2, '0')).join(':');
    if (ms <= 1000) window.setTimeout(route, 1500);
  };
  tick();
  const id = window.setInterval(tick, 1000);
  cleanup = () => window.clearInterval(id);
}

function resumeHref(mode: string, key: string): string {
  if (mode === 'arquivo') return `#/arquivo/${key}`;
  if (mode === 'categoria') return `#/categoria/${key}`;
  if (mode === 'ilimitado') return '#/ilimitado';
  return '#/diaria';
}

// ---------------------------------------------------------------- Partidas

function startDaily() {
  const t = today();
  if (store.dailies[t]) return viewResult(store.dailies[t]);
  setTitle(`Diária #${dailyNumber(t)}`);
  cleanup = mountGame(main, store, {
    mode: 'diaria',
    key: t,
    title: `Diária #${dailyNumber(t)}`,
    subtitle: `${formatDateBR(t)} · a mesma para todo mundo hoje`,
    promptIds: dailyIds(t),
    onFinish: (rec) => viewResult(rec),
  });
}

function startArchive(key: string) {
  const t = today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key < LAUNCH_DATE || key > t) return viewNotFound();
  if (key === t) return go('#/diaria');
  const played = store.archive[key] ?? store.dailies[key];
  if (played) return viewResult(played);
  setTitle(`Arquivo #${dailyNumber(key)}`);
  cleanup = mountGame(main, store, {
    mode: 'arquivo',
    key,
    title: `Diária #${dailyNumber(key)} (arquivo)`,
    subtitle: `${formatDateBR(key)} · não conta para a sequência`,
    promptIds: dailyIds(key),
    onFinish: (rec) => viewResult(rec),
  });
}

function pickRandom(pool: typeof allPrompts, n: number): string[] {
  const recent = new Set(store.recent);
  const fresh = pool.filter((p) => !recent.has(p.id));
  const base = fresh.length >= n ? fresh : pool;
  const shuffled = [...base].sort(() => Math.random() - 0.5);
  // Prefere categorias diferentes quando houver várias.
  const picked: typeof allPrompts = [];
  const cats = new Set<string>();
  for (const p of shuffled) if (picked.length < n && !cats.has(p.categoryId)) (picked.push(p), cats.add(p.categoryId));
  for (const p of shuffled) if (picked.length < n && !picked.includes(p)) picked.push(p);
  return picked.map((p) => p.id);
}

function startUnlimited() {
  setTitle('Ilimitado');
  const ip = store.inProgress;
  const resuming = ip?.mode === 'ilimitado';
  cleanup = mountGame(main, store, {
    mode: 'ilimitado',
    key: resuming ? ip!.key : String(Date.now()),
    title: 'Modo ilimitado',
    subtitle: 'Rounds aleatórios de todas as categorias',
    promptIds: resuming ? ip!.promptIds : pickRandom(allPrompts, PROMPTS_PER_GAME),
    onFinish: (rec) => {
      lastExtra = rec;
      viewResult(rec);
    },
  });
}

function startCategory(id: string) {
  const cat = getCategory(id);
  if (!cat) return viewNotFound();
  setTitle(cat.name);
  const ip = store.inProgress;
  const resuming = ip?.mode === 'categoria' && ip.key === id;
  const pool = allPrompts.filter((p) => p.categoryId === id);
  cleanup = mountGame(main, store, {
    mode: 'categoria',
    key: id,
    title: `${cat.emoji} ${cat.name}`,
    subtitle: cat.description,
    promptIds: resuming ? ip!.promptIds : pickRandom(pool, Math.min(PROMPTS_PER_GAME, pool.length)),
    onFinish: (rec) => {
      lastExtra = rec;
      viewResult(rec);
    },
  });
}

// ---------------------------------------------------------------- Resultado

function modeLabel(rec: GameRecord): string {
  if (rec.mode === 'diaria') return `Diária #${dailyNumber(rec.key)} · ${formatDateBR(rec.key)}`;
  if (rec.mode === 'arquivo') return `Arquivo · Diária #${dailyNumber(rec.key)} · ${formatDateBR(rec.key)}`;
  if (rec.mode === 'categoria') return `Categoria · ${getCategory(rec.key)?.name ?? rec.key}`;
  return 'Modo ilimitado';
}

function verdict(score: number): string {
  const pct = score / MAX_POINTS_PER_GAME;
  if (pct >= 0.8) return 'Radiante. Ninguém pensou nisso.';
  if (pct >= 0.6) return 'Imortal! Respostas fora da curva.';
  if (pct >= 0.4) return 'Diamante. Bom faro para o raro.';
  if (pct >= 0.2) return 'Ouro. Dá para arriscar mais!';
  return 'Ferro… mas amanhã tem mais.';
}

function viewResult(rec: GameRecord) {
  cleanup?.();
  cleanup = null;
  store = loadStore();
  setTitle('Resultado');
  const catName = rec.mode === 'categoria' ? getCategory(rec.key)?.name : undefined;
  const text = shareText(rec, catName);
  const hits = rec.results.filter((r) => r.answerId).length;
  const rows = rec.results
    .map((r, i) => {
      const p = promptById.get(r.promptId);
      if (!p) return '';
      const a = p.answers.find((x) => x.id === r.answerId);
      const t = r.rarity !== null ? tierFor(r.rarity) : null;
      return `<li class="res-row">
        <div class="res-top">
          <span class="res-n">${i + 1}</span>
          <span class="res-q">${esc(p.question)}</span>
          <span class="res-pts">${formatPoints(r.points)}</span>
        </div>
        <div class="res-a">${
          a && t
            ? `${esc(a.name)} <span class="tier tier-${t.id}">${t.name}</span>${r.usedHint ? ' <span class="chip">💡 dica</span>' : ''}`
            : '<span class="muted">Sem acerto</span>'
        }</div>
        ${answersTable(p, r.answerId)}
        ${reportLink(p, r.guesses ?? [])}
      </li>`;
    })
    .join('');

  const again =
    rec.mode === 'categoria'
      ? `<a class="btn" href="#/categoria/${esc(rec.key)}" data-new>Jogar de novo</a>`
      : `<a class="btn" href="#/ilimitado" data-new>${rec.mode === 'ilimitado' ? 'Jogar de novo' : 'Modo ilimitado'}</a>`;

  main.innerHTML = `
    <section class="card result">
      <p class="eyebrow">${esc(modeLabel(rec))}</p>
      <p class="big-score"><b>${formatPoints(rec.score)}</b> <span>/ ${formatPoints(MAX_POINTS_PER_GAME)}</span></p>
      <p class="squares" aria-label="${hits} de ${rec.results.length} acertos">${squares(rec)}</p>
      <p class="lead">${verdict(rec.score)} ${hits}/${rec.results.length} acertos.</p>
      <div class="share">
        <pre class="share-text" aria-label="Texto para compartilhar">${esc(text)}</pre>
        <button class="btn primary" data-act="share">Compartilhar resultado</button>
        <p class="fine" role="status" data-share-status>O card não mostra as respostas — sem spoiler.</p>
      </div>
      <div class="hero-actions">${again}<a class="btn" href="#/arquivo">Arquivo</a><a class="btn" href="#/estatisticas">Estatísticas</a></div>
    </section>
    <section class="card">
      <h2>Suas respostas</h2>
      <ol class="res-list">${rows}</ol>
    </section>`;

  main.querySelector('[data-act="share"]')!.addEventListener('click', () => {
    void shareOrCopy(text, main.querySelector<HTMLElement>('[data-share-status]')!);
  });
  // "Jogar de novo" precisa forçar uma partida nova mesmo com o mesmo hash.
  main.querySelector('[data-new]')?.addEventListener('click', (e) => {
    const href = (e.currentTarget as HTMLAnchorElement).getAttribute('href')!;
    if (location.hash === href) {
      e.preventDefault();
      route();
    }
  });
  main.focus();
}

// ---------------------------------------------------------------- Jogador do dia

function startJogador(mode: 'diaria' | 'livre') {
  const t = today();
  setTitle(mode === 'diaria' ? `Jogador do dia #${dailyNumber(t)}` : 'Jogador do dia · modo livre');
  cleanup = mountJogador(main, store, { mode, today: t });
}

// ---------------------------------------------------------------- Arquivo

function viewArchive() {
  setTitle('Arquivo');
  const t = today();
  const dates = archiveDates(t);
  const list = dates.length
    ? dates
        .map((k) => {
          const rec = store.dailies[k] ?? store.archive[k];
          const status = rec
            ? `<span class="arc-score">${formatPoints(rec.score)} pts</span> <span class="arc-sq">${squares(rec)}</span>`
            : '<span class="muted">Não jogada</span>';
          const revealed = store.revealed.includes(k);
          return `<li class="arc-row">
            <div><b>#${dailyNumber(k)}</b> · ${formatDateBR(k)}</div>
            <div class="arc-status">${status}</div>
            <div class="arc-actions">
              <a class="btn small${rec ? '' : ' primary'}" href="#/arquivo/${k}">${rec ? 'Ver' : 'Jogar'}</a>
              ${rec || revealed ? '' : `<a class="btn small ghost" href="#/arquivo/${k}/respostas">Respostas</a>`}
            </div>
          </li>`;
        })
        .join('')
    : '<li class="muted">Ainda não há dailies anteriores — o Trivia VLR começou hoje! Volte amanhã.</li>';
  main.innerHTML = `<section class="card">
    <h1>Arquivo de dailies</h1>
    <p>Jogue as diárias que você perdeu. Partidas do arquivo entram nas estatísticas, mas <b>não contam
      para a sequência</b>. A diária de hoje (#${dailyNumber(t)}) não aparece aqui para não dar spoiler.</p>
    <ul class="arc-list">${list}</ul>
  </section>`;
}

function viewArchiveAnswers(key: string) {
  const t = today();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(key) || key < LAUNCH_DATE || key >= t) return viewNotFound();
  const played = store.archive[key] ?? store.dailies[key];
  if (played) return viewResult(played);
  setTitle(`Respostas #${dailyNumber(key)}`);
  if (!store.revealed.includes(key)) {
    main.innerHTML = `<section class="card">
      <h1>Ver respostas da diária #${dailyNumber(key)}?</h1>
      <p>Você ainda não jogou essa diária. Se revelar as respostas agora, a partida fica sem graça.</p>
      <div class="hero-actions">
        <a class="btn primary" href="#/arquivo/${key}">Jogar antes</a>
        <button class="btn ghost" data-act="reveal">Revelar mesmo assim</button>
      </div>
    </section>`;
    main.querySelector('[data-act="reveal"]')!.addEventListener('click', () => {
      store.revealed.push(key);
      saveStore(store);
      viewArchiveAnswers(key);
    });
    return;
  }
  const items = dailyIds(key)
    .map((id) => promptById.get(id)!)
    .map((p, i) => `<li class="res-row"><div class="res-top"><span class="res-n">${i + 1}</span>
      <span class="res-q">${esc(p.question)}</span></div>${answersTable(p, null, true)}</li>`)
    .join('');
  main.innerHTML = `<section class="card"><h1>Respostas · Diária #${dailyNumber(key)} (${formatDateBR(key)})</h1>
    <ol class="res-list">${items}</ol>
    <a class="btn" href="#/arquivo">← Voltar ao arquivo</a></section>`;
}

// ---------------------------------------------------------------- Estatísticas

function viewStats() {
  setTitle('Estatísticas');
  const s = computeStats(store, today());
  const maxH = Math.max(1, ...s.histogram);
  const hist = s.histogram
    .map(
      (n, i) => `<li><span class="h-label">${i}–${i + 1} mil</span>
      <span class="h-bar"><span style="width:${(n / maxH) * 100}%"></span></span><span class="h-n">${n}</span></li>`,
    )
    .join('');
  const pct = s.totalPrompts ? Math.round((s.totalCorrect / s.totalPrompts) * 100) : 0;
  const j = computeJogadorStats(store.jogador, today(), MAX_PALPITES);
  const maxJ = Math.max(1, ...j.distribution);
  const histJ = j.distribution
    .map(
      (n, i) => `<li><span class="h-label">${i + 1} palpite${i ? 's' : ''}</span>
      <span class="h-bar"><span style="width:${(n / maxJ) * 100}%"></span></span><span class="h-n">${n}</span></li>`,
    )
    .join('');
  main.innerHTML = `<section class="card">
    <h1>Estatísticas</h1>
    <h2>Trivia</h2>
    <div class="stat-grid">
      <div class="stat"><b>${s.currentStreak}</b><span>Sequência atual</span></div>
      <div class="stat"><b>${s.bestStreak}</b><span>Maior sequência</span></div>
      <div class="stat"><b>${s.dailyPlayed}</b><span>Diárias jogadas</span></div>
      <div class="stat"><b>${formatPoints(s.avgDaily)}</b><span>Média na diária</span></div>
      <div class="stat"><b>${formatPoints(s.bestDaily)}</b><span>Melhor diária</span></div>
      <div class="stat"><b>${s.totalGames}</b><span>Partidas no total</span></div>
      <div class="stat"><b>${pct}%</b><span>Rounds vencidos</span></div>
      <div class="stat"><b>${s.legendaries}</b><span>Respostas lendárias</span></div>
    </div>
    <h2>Distribuição das diárias</h2>
    <ul class="hist">${hist}</ul>
    <h2>Jogador do dia</h2>
    <div class="stat-grid">
      <div class="stat"><b>${j.currentStreak}</b><span>Sequência de vitórias</span></div>
      <div class="stat"><b>${j.bestStreak}</b><span>Maior sequência</span></div>
      <div class="stat"><b>${j.played}</b><span>Dias jogados</span></div>
      <div class="stat"><b>${j.played ? Math.round((j.won / j.played) * 100) : 0}%</b><span>Vitórias</span></div>
      <div class="stat"><b>${store.jogador.livreWon}/${store.jogador.livrePlayed}</b><span>Modo livre (vitórias/partidas)</span></div>
    </div>
    <h2>Vitórias por número de palpites</h2>
    <ul class="hist">${histJ}</ul>
    <p class="fine">Tudo fica salvo só neste navegador (localStorage). Limpar os dados do site apaga as estatísticas.</p>
    <button class="btn ghost small" data-act="reset">Apagar meus dados</button>
  </section>`;
  main.querySelector('[data-act="reset"]')!.addEventListener('click', () => {
    if (!confirm('Apagar todas as estatísticas, sequências e partidas salvas?')) return;
    try {
      localStorage.removeItem('krillion-br:v1');
    } catch {
      /* ignore */
    }
    store = loadStore();
    viewStats();
  });
}

// ---------------------------------------------------------------- Como jogar

function viewHelp() {
  setTitle('Como jogar');
  main.innerHTML = `<section class="card prose">
    <h1>Como jogar</h1>
    <ol>
      <li>Cada partida tem <b>${PROMPTS_PER_GAME} rounds</b>, com <b>${SECONDS_PER_PROMPT} segundos</b> cada.</li>
      <li>Digite uma resposta válida. Errou? <b>Tente de novo</b> — o turno só acaba quando você acerta,
        desiste ou o tempo acaba.</li>
      <li>Quanto <b>mais rara</b> a resposta aceita, mais pontos: até <b>1.000</b> por round e
        <b>${formatPoints(MAX_POINTS_PER_GAME)}</b> na partida.</li>
      <li>Erros de digitação leves são perdoados, e se você chegar perto aparece um <b>“Você quis dizer…?”</b>.
        Apelidos e abreviações da comunidade também valem (KJ, Op, Sherif…).</li>
      <li>Travou? Use a <b>💡 Dica</b> — ela custa 20% dos pontos daquele round.</li>
    </ol>
    <h2>Zonas de pontuação</h2>
    <p>A raridade é a porcentagem <b>estimada</b> de jogadores que dariam aquela resposta. Dentro de cada zona, os
      pontos caem linearmente conforme a % sobe.</p>
    ${zonesLegend()}
    <p class="fine">As porcentagens são estimativas editoriais calibradas pelo que é óbvio ou obscuro para um
      jogador brasileiro — não vêm de um banco de dados real de respostas.</p>
    <h2>Modos</h2>
    <ul>
      <li><b>Diária:</b> a mesma partida para todo mundo, definida pela data no horário de Brasília
        (America/Sao_Paulo). Vira à meia-noite. Jogar todo dia aumenta sua 🔥 sequência.</li>
      <li><b>Ilimitado:</b> partidas aleatórias, quantas quiser.</li>
      <li><b>Por categoria:</b> 7 rounds de uma categoria só.</li>
      <li><b>Arquivo:</b> jogue diárias anteriores (não contam para a sequência).</li>
    </ul>
    <h2>Jogador do dia</h2>
    <p>Um segundo modo, no estilo Wordle: descubra o <b>pro player secreto</b> do VCT em até
      <b>${MAX_PALPITES} palpites</b>. Digite um nick, escolha na lista e veja as pistas de cada atributo:</p>
    <ul>
      <li><b>🟩 Verde:</b> igual ao do jogador secreto. <b>🟨 Amarelo:</b> quase. <b>⬛ Cinza:</b> diferente.</li>
      <li><b>Time:</b> amarelo = outro time da mesma liga. <b>Região:</b> Américas, EMEA, Pacífico ou China.</li>
      <li><b>País:</b> amarelo = mesmo continente. <b>Função</b> (a de 2026, pela classe dos agentes que o jogador mais usou): amarelo = um dos dois é Flex (joga em mais de uma função).</li>
      <li><b>Agente</b> (o mais jogado em 2026): amarelo = agente da mesma classe.</li>
      <li><b>Idade:</b> amarelo = até 2 anos de diferença. <b>Liga desde</b> (primeiro ano nas ligas de franquia do
        VCT, que começaram em 2023 — China em 2024; não é o começo da carreira): amarelo = 1 ano de diferença.
        As setas <b>↑ ↓</b> dizem se o valor certo é maior ou menor.</li>
      <li>O jogador do dia é o mesmo para todo mundo e vira à meia-noite de Brasília. No <b>modo livre</b> o jogador é
        aleatório e não conta para a sequência.</li>
    </ul>
    <a class="btn" href="#/jogador">Jogar o Jogador do dia</a>
    <h2>Compartilhar</h2>
    <p>No fim, o card de compartilhamento mostra pontuação, acertos e quadradinhos de raridade
      (🟨 lendária, 🟪 rara, 🟦 incomum, 🟩 comum, ⬛ sem acerto) — nunca as respostas.</p>
    <a class="btn primary" href="#/diaria">Jogar a diária</a>
  </section>`;
}

function viewNotFound() {
  setTitle('Não encontrado');
  main.innerHTML = `<section class="card"><h1>Página não encontrada</h1><p><a href="#/">Voltar ao início</a></p></section>`;
}

// ---------------------------------------------------------------- Roteador (hash)

function route() {
  cleanup?.();
  cleanup = null;
  store = loadStore();
  const parts = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean).map(decodeURIComponent);
  const [a, b, c] = parts;
  document.querySelectorAll<HTMLAnchorElement>('.nav a').forEach((el) => {
    el.toggleAttribute('aria-current', el.getAttribute('href') === `#/${a ?? ''}`);
  });
  if (!a) viewHome();
  else if (a === 'diaria') startDaily();
  else if (a === 'ilimitado') {
    if (lastExtra && store.inProgress?.mode !== 'ilimitado') lastExtra = null;
    startUnlimited();
  } else if (a === 'categoria' && b) startCategory(b);
  else if (a === 'jogador' && !b) startJogador('diaria');
  else if (a === 'jogador' && b === 'livre' && !c) startJogador('livre');
  else if (a === 'arquivo' && b && c === 'respostas') viewArchiveAnswers(b);
  else if (a === 'arquivo' && b) startArchive(b);
  else if (a === 'arquivo') viewArchive();
  else if (a === 'estatisticas') viewStats();
  else if (a === 'como-jogar') viewHelp();
  else viewNotFound();
  window.scrollTo(0, 0);
}

window.addEventListener('hashchange', route);
route();
