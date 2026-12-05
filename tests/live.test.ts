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
