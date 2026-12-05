import { describe, expect, it } from 'vitest';
import { backoff, fmtClock, fmtDuration, isRoomCode, liveInviteText, normalizeCode, reasonText, roomUrl, wsUrl } from '../src/online/live';
import { duelBoardView, rankDuels, winRate } from '../server/src/core/duels';

describe('1x1 ao vivo: cliente', () => {
  it('código da sala: 6 caracteres sem ambíguos, aceita minúsculas e espaços colados', () => {
    expect(normalizeCode(' k7m-2qx ')).toBe('K7M2QX');
    expect(isRoomCode('K7M2QX')).toBe(true);
    for (const bad of ['K7M2Q', 'K7M2QXX', 'K0M2QX', 'KIM2QX', 'KLM2QX', 'k7m2qx']) expect(isRoomCode(bad), bad).toBe(false);
  });

  it('URL do WebSocket e link da sala', () => {
    expect(wsUrl('https://api.exemplo.dev', 'K7M2QX', 'a+b/c')).toBe('wss://api.exemplo.dev/api/live/rooms/K7M2QX/ws?ticket=a%2Bb%2Fc');
    expect(wsUrl('http://localhost:8787', 'K7M2QX', 't')).toBe('ws://localhost:8787/api/live/rooms/K7M2QX/ws?ticket=t');
    expect(roomUrl('K7M2QX', 'https://triviavlr.com.br/#/top5')).toBe('https://triviavlr.com.br/#/1x1/K7M2QX');
    expect(liveInviteText('Ana', 'top5', 'URL')).toContain('1x1 AO VIVO de Top 5');
  });

  it('reconexão com espera crescente e teto', () => {
    expect([0, 1, 2, 3, 4, 10].map(backoff)).toEqual([500, 1000, 2000, 4000, 8000, 8000]);
  });

  it('textos de tempo e do motivo do resultado', () => {
    expect(fmtClock(65_000)).toBe('1:05');
    expect(fmtClock(-5)).toBe('0:00');
    expect(fmtDuration(12_340)).toBe('12,3 s');
    expect(fmtDuration(125_000)).toBe('2 min 05 s');
    expect(reasonText('tentativas', 'jogador', 'Ana', 'Beto')).toBe('Os dois acertaram — Ana usou menos palpites.');
    expect(reasonText('tempo', 'top5', 'Ana', 'Beto')).toBe('Empate em tentativas — Ana foi mais rápido.');
    expect(reasonText('abandono', 'trivia', 'Ana', 'Beto')).toMatch(/^Beto saiu da partida/);
    expect(reasonText('empate', 'jogador', null, null)).toBe('Ninguém acertou — empate.');
  });
});

describe('ranking do 1x1 (vitórias e taxa de vitória)', () => {
  const row = (playerId: string, wins: number, played: number) => ({ playerId, nickname: playerId, wins, losses: played - wins, draws: 0, played });

  it('ordena por vitórias, depois taxa, depois menos partidas; empate divide a posição', () => {
    const r = rankDuels([row('c', 3, 10), row('a', 3, 4), row('b', 5, 9), row('d', 3, 4), row('e', 0, 2)]);
    expect(r.map((x) => [x.playerId, x.rank, x.winRate])).toEqual([
      ['b', 1, 55.6],
      ['a', 2, 75],
      ['d', 2, 75],
      ['c', 4, 30],
      ['e', 5, 0],
    ]);
    expect(winRate({ wins: 0, played: 0 })).toBe(0);
    const v = duelBoardView([row('a', 1, 1), row('b', 0, 1)], 'b', 1);
    expect(v.entries).toHaveLength(1);
    expect(v.me?.rank).toBe(2);
    expect(v.totalPlayers).toBe(2);
  });
});

describe('1x1 por link: cliente', () => {
  it('convite por link: provoca com o placar de quem já jogou, e avisa o prazo', async () => {
    const { linkInviteText, LINK_DAYS } = await import('../src/online/live');
    const withScore = linkInviteText('Ana', 'trivia', 'https://x/#/1x1/K7M2QX', '4.200 pts');
    expect(withScore.split('\n')).toEqual([
      '⏳ Ana te desafiou no 1x1 de Trivia do Trivia VLR!',
      'Meu resultado: 4.200 pts. Consegue me passar?',
      `Vale por ${LINK_DAYS} dias:`,
      'https://x/#/1x1/K7M2QX',
    ]);
    expect(linkInviteText('', 'top5', 'U')).toContain('Mesmo desafio para os dois');
    // O link vai sozinho na última linha (fácil de copiar).
    expect(withScore.split('\n').at(-1)).toBe('https://x/#/1x1/K7M2QX');
  });

  it('desempenho curto e sem spoiler de cada um', async () => {
    const { soloScoreText } = await import('../src/online/live');
    expect(soloScoreText('trivia', { status: 'done', score: 4200 })).toBe('4.200 pts');
    expect(soloScoreText('jogador', { status: 'done', solved: true, attempts: 1 })).toBe('acertou em 1 palpite');
    expect(soloScoreText('top5', { status: 'done', solved: true, attempts: 3 })).toBe('acertou em 3 tentativas');
    expect(soloScoreText('top5', { status: 'done', solved: false, score: 2 })).toBe('não acertou (2/5 no lugar)');
    expect(soloScoreText('jogador', { status: 'done', forfeited: true })).toBe('desistiu');
    expect(soloScoreText('jogador', { status: 'playing' })).toBe('');
  });

  it('prazo restante', async () => {
    const { fmtLeft } = await import('../src/online/live');
    expect(fmtLeft(6.5 * 86_400_000)).toBe('6 dias');
    expect(fmtLeft(30 * 3_600_000)).toBe('30 h');
    expect(fmtLeft(40 * 60_000)).toBe('40 min');
    expect(fmtLeft(0)).toBe('expirou');
  });

  it('"Meus desafios": de quem é a vez e quem ganhou', async () => {
    const { mineStatus } = await import('../src/ui/live');
    const base = { code: 'K7M2QX', mode: 'jogador' as const, kind: 'link' as const, phase: 'waiting' as const };
    expect(mineStatus({ ...base, phase: 'created', players: ['Ana'], played: [false] }, 'Ana')).toMatchObject({ text: 'Sua vez de jogar!', turn: true });
    expect(mineStatus({ ...base, phase: 'created', players: ['Ana'], played: [true] }, 'Ana').text).toMatch(/esperando alguém aceitar/);
    expect(mineStatus({ ...base, players: ['Ana', 'Beto'], played: [true, false] }, 'Ana').text).toBe('Você já jogou — esperando Beto');
    expect(mineStatus({ ...base, players: ['Ana', 'Beto'], played: [true, false] }, 'Beto')).toMatchObject({ text: 'Ana já jogou — sua vez!', turn: true });
    expect(mineStatus({ ...base, phase: 'finished', players: ['Ana', 'Beto'], played: [true, true], winner: 1 }, 'Beto')).toMatchObject({ text: 'Você venceu 🏆', done: true });
    expect(mineStatus({ ...base, phase: 'finished', players: ['Ana', 'Beto'], played: [true, true], winner: 1 }, 'Ana').text).toBe('Beto venceu');
    expect(mineStatus({ ...base, phase: 'finished', players: ['Ana', 'Beto'], played: [true, true], winner: null }, 'Ana').text).toBe('Empate');
    expect(mineStatus({ ...base, kind: 'live', phase: 'created', players: ['Ana'] }, 'Ana').text).toBe('Sala ao vivo esperando oponente');
  });

  it('"Copiar link": o link vai num campo próprio, escapado', async () => {
    const { copyLinkRow } = await import('../src/ui/html');
    const html = copyLinkRow('https://x/#/1x1/K7M2QX?a="b"&c');
    expect(html).toContain('value="https://x/#/1x1/K7M2QX?a=&quot;b&quot;&amp;c"');
    expect(html).toContain('readonly');
    expect(html).toContain('data-act="copy-link"');
    expect(html).toContain('>Copiar link</button>');
  });

  it('motivo da desistência dupla', () => {
    expect(reasonText('desistencia_dupla', 'top5', null, null)).toBe('Os dois desistiram — derrota para ambos.');
  });
});
