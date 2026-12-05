/**
 * Ranking (código puro). Recebe a soma de pontos por jogador e devolve as
 * posições com "ranking de competição": empatados dividem a posição (1, 2, 2, 4).
 * Desempate só para a ORDEM de exibição: quem tem mais dias jogados, depois o apelido.
 */
export interface Standing {
  playerId: string;
  nickname: string;
  score: number;
  days: number;
}

export interface RankedStanding extends Standing {
  rank: number;
}

export const LEADERBOARD_SIZE = 100;

export function rankStandings(rows: Standing[]): RankedStanding[] {
  const sorted = [...rows].sort(
    (a, b) => b.score - a.score || b.days - a.days || a.nickname.localeCompare(b.nickname, 'pt-BR') || a.playerId.localeCompare(b.playerId),
  );
  let rank = 0;
  return sorted.map((r, i) => {
    if (i === 0 || r.score !== sorted[i - 1].score) rank = i + 1;
    return { ...r, rank };
  });
}

export function leaderboardView(rows: Standing[], meId: string | null, size = LEADERBOARD_SIZE) {
  const ranked = rankStandings(rows);
  const me = meId ? ranked.find((r) => r.playerId === meId) ?? null : null;
  return { entries: ranked.slice(0, size), me, totalPlayers: ranked.length };
}
