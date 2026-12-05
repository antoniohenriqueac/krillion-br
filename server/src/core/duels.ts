/**
 * Ranking do 1x1 (código puro). Ordem: mais vitórias; depois maior taxa de
 * vitória; depois menos partidas (mesmas vitórias com menos jogos); depois o apelido.
 * Empatados em vitórias E taxa dividem a posição (1, 2, 2, 4).
 */
export interface DuelStanding {
  playerId: string;
  nickname: string;
  wins: number;
  losses: number;
  draws: number;
  played: number;
}

export interface RankedDuel extends DuelStanding {
  rank: number;
  /** 0–100, uma casa decimal. */
  winRate: number;
}

export const winRate = (s: Pick<DuelStanding, 'wins' | 'played'>) => (s.played ? Math.round((1000 * s.wins) / s.played) / 10 : 0);

export function rankDuels(rows: DuelStanding[]): RankedDuel[] {
  const withRate = rows.map((r) => ({ ...r, winRate: winRate(r) }));
  const sorted = withRate.sort(
    (a, b) =>
      b.wins - a.wins ||
      b.winRate - a.winRate ||
      a.played - b.played ||
      a.nickname.localeCompare(b.nickname, 'pt-BR') ||
      a.playerId.localeCompare(b.playerId),
  );
  let rank = 0;
  return sorted.map((r, i) => {
    const prev = sorted[i - 1];
    if (i === 0 || r.wins !== prev.wins || r.winRate !== prev.winRate) rank = i + 1;
    return { ...r, rank };
  });
}

export function duelBoardView(rows: DuelStanding[], meId: string | null, size = 100) {
  const ranked = rankDuels(rows);
  const me = meId ? ranked.find((r) => r.playerId === meId) ?? null : null;
  return { entries: ranked.slice(0, size), me, totalPlayers: ranked.length };
}
