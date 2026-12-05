import { describe, expect, it } from 'vitest';
import {
  cleanVoteText,
  overlayUrl,
  palpiteInviteText,
  palpiteUrl,
  parseOverlayParams,
  pct,
  streamUrl,
  streamWsUrl,
  voteKey,
  type PublicView,
  type TallyMsg,
} from '../src/online/stream';
import { revealHtml, tallyBarsHtml, viewerMainHtml } from '../src/ui/stream-viewer';
import { overlayHtml } from '../src/ui/stream-overlay';
import { moderationHtml } from '../src/ui/stream-host';

const SECRET = 'RespostaSecretaXYZ';
const RARE = 'OutraRespostaRara';

/** Estado público de mentira com o round em `phase`. `leak` = um servidor com bug mandando o gabarito antes da hora. */
function view(phase: PublicView['phase'], closed: boolean, leak = false): PublicView {
  const round: any = {
    n: 2,
    closed,
    prompt: { id: 'p1', question: 'Cite um agente sentinela', hint: '', categoryId: 'agentes', categoryName: 'Agentes', categoryEmoji: '🕵️', answerCount: 5 },
    team: { misses: 1, usedHint: false },
  };
  if (closed || leak) {
    round.team = { ...round.team, answer: { name: SECRET, rarity: 3 }, points: 950 };
    round.answers = [
      { id: 'a1', name: SECRET, rarity: 3 },
      { id: 'a2', name: RARE, rarity: 1 },
    ];
    round.stats = { topText: 'chute', topVotes: 4, topValid: false, voters: 10, correctVoters: 3, teamVoters: 2, firstRight: [] };
  }
  return {
    t: 'state',
    role: 'viewer',
    serverNow: 0,
    code: 'ABC234',
    mode: 'trivia',
    title: 'Live',
    host: 'Streamer',
    hostOnline: true,
    viewers: 12,
    phase,
    matchNo: 1,
    total: 7,
    score: 1200,
    countdownUntil: null,
    roundStart: 0,
    roundEnd: 30_000,
    options: { publicTally: false, minVotes: 2 },
    round,
    history: [],
    summary: null,
  };
}

const tally: TallyMsg = {
  t: 'tally',
  round: 2,
  viewers: 12,
  total: 10,
  top: [
    { text: 'Kay/O', key: 'kayo', n: 6 },
    { text: 'Sage', key: 'sage', n: 3 },
  ],
};
const local = { vote: 'kay o', verdict: null, tally };
const params = { pos: 'bottom' as const, tema: 'escuro' as const, qr: true };

describe('modo streamer: a tela nunca desenha o gabarito antes de o round fechar', () => {
  it('viewer com a pergunta aberta: enunciado e parcial, sem resposta (mesmo se o estado viesse com ela)', () => {
    for (const leak of [false, true]) {
      const html = viewerMainHtml(view('open', false, leak), local);
      expect(html).toContain('Cite um agente sentinela');
      expect(html).toContain('Kay/O');
      expect(html).not.toContain(SECRET);
      expect(html).not.toContain(RARE);
      expect(html).not.toContain('950');
      expect(html).toContain('O time já errou 1 tentativa');
    }
  });

  it('estado incoerente (fase de revelação com round aberto) também não mostra nada do gabarito', () => {
    for (const phase of ['reveal', 'finished'] as const) {
      expect(viewerMainHtml(view(phase, false, true), local)).not.toContain(SECRET);
      expect(overlayHtml(view(phase, false, true), tally, params, 'https://x/#/palpite/ABC234')).not.toContain(SECRET);
    }
    expect(revealHtml(view('open', false, true).round, 'viewer')).toBe('');
  });

  it('overlay com a pergunta aberta: pergunta, tempo e top 3, sem resposta', () => {
    for (const leak of [false, true]) {
      const html = overlayHtml(view('open', false, leak), tally, params, 'https://triviavlr.com.br/#/palpite/ABC234');
      expect(html).toContain('Cite um agente sentinela');
      expect(html).toContain('votação aberta');
      expect(html).toContain('triviavlr.com.br/#/palpite/ABC234');
      expect(html).not.toContain(SECRET);
      expect(html).not.toContain(RARE);
    }
  });

  it('com o round fechado: resposta do time, pontos e gabarito (o overlay só as mais raras)', () => {
    const v = viewerMainHtml(view('reveal', true), { ...local, verdict: { round: 2, vote: 'kay o', valid: false } });
    expect(v).toContain(SECRET);
    expect(v).toContain(RARE);
    expect(v).toContain('não valia ✗');
    expect(v).toContain('30%'); // 3 de 10 votaram numa resposta válida
    const o = overlayHtml({ ...view('reveal', true), role: 'overlay' }, null, params, 'u');
    expect(o).toContain(SECRET);
  });
});

describe('modo streamer: parcial e moderação', () => {
  it('barras com % e destaque do meu voto (pelo texto normalizado)', () => {
    const html = tallyBarsHtml(tally, { mine: 'KAY-O' });
    expect(html).toContain('60%');
    expect(html).toContain('seu voto');
    expect(tallyBarsHtml({ ...tally, top: null })).toContain('Vote para ver a parcial');
    expect(tallyBarsHtml(null)).toBe('');
    // Texto ocultado pelo host nunca aparece nas barras.
    expect(tallyBarsHtml({ ...tally, top: [{ text: 'feio', key: 'feio', n: 9, hidden: true }] })).not.toContain('feio');
  });

  it('textos dos viewers são escapados (sem HTML injetado na live)', () => {
    const evil: TallyMsg = { ...tally, top: [{ text: '<img src=x onerror=alert(1)>', key: 'imgsrcx', n: 3 }] };
    expect(tallyBarsHtml(evil)).not.toContain('<img');
    const withWho: TallyMsg = { ...tally, top: [{ text: 'ok', key: 'ok', n: 1, who: [{ vid: 'abc12345', nick: '<b>x</b>' }] }] };
    expect(moderationHtml(withWho, true)).not.toContain('<b>x</b>');
  });

  it('moderação: ocultar/mostrar e banir; sem "mostrar nomes", o host vê só um id curto', () => {
    const t: TallyMsg = { ...tally, top: [{ text: 'spam', key: 'spam', n: 1, who: [{ vid: 'abcd1234xyz', nick: 'Fulano' }] }, { text: 'oculto', key: 'oculto', n: 2, hidden: true, who: [] }] };
    const html = moderationHtml(t, false);
    expect(html).toContain('data-hide="spam"');
    expect(html).toContain('data-unhide="oculto"');
    expect(html).toContain('Banir #abcd');
    expect(html).not.toContain('Fulano');
    expect(moderationHtml(t, true)).toContain('Banir Fulano');
  });
});

describe('modo streamer: links e textos', () => {
  it('URLs: o link leva só o código (nunca o ingresso)', () => {
    const href = 'https://triviavlr.com.br/#/1x1';
    expect(streamUrl('ABC234', href)).toBe('https://triviavlr.com.br/#/stream/ABC234');
    expect(palpiteUrl('ABC234', href)).toBe('https://triviavlr.com.br/#/palpite/ABC234');
    expect(overlayUrl('ABC234', {}, href)).toBe('https://triviavlr.com.br/#/overlay/ABC234');
    expect(overlayUrl('ABC234', { pos: 'top', tema: 'claro', qr: false }, href)).toBe('https://triviavlr.com.br/#/overlay/ABC234?pos=top&tema=claro&qr=0');
    expect(streamWsUrl('https://api.x.dev', 'ABC234', 'v.a+b')).toBe('wss://api.x.dev/api/stream/rooms/ABC234/ws?ticket=v.a%2Bb');
    expect(palpiteInviteText('Ana', 'U').split('\n').at(-1)).toBe('U');
  });

  it('parâmetros do overlay', () => {
    expect(parseOverlayParams('')).toEqual({ pos: 'bottom', tema: 'escuro', qr: true });
    expect(parseOverlayParams('?pos=top&tema=claro&qr=0')).toEqual({ pos: 'top', tema: 'claro', qr: false });
    expect(parseOverlayParams('pos=lado&tema=rosa')).toEqual({ pos: 'bottom', tema: 'escuro', qr: true });
  });

  it('voto no cliente: mesma limpeza e normalização do servidor', () => {
    expect(cleanVoteText('  Kay/O \n')).toBe('Kay/O');
    expect(cleanVoteText('   ')).toBeNull();
    expect(cleanVoteText('???')).toBeNull();
    expect(cleanVoteText('x'.repeat(61))).toBeNull();
    expect(voteKey('Ômen')).toBe(voteKey('omen'));
    expect(pct(1, 3)).toBe('33%');
    expect(pct(0, 0)).toBe('0%');
  });
});
