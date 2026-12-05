import { addDays } from '../../../src/game/daily';
import type { PublicStatsRaw } from '../db';
import { MODES } from './modes';

/**
 * Contador público de crescimento (GET /api/stats/public). Só agregados, nenhum
 * apelido ou id. Só conta o que chegou ao servidor: diárias enviadas por quem tem
 * apelido e duelos do 1x1 ao vivo (um duelo = uma partida).
 */
export const STATS_DAYS = 30;

export interface DayPoint {
  date: string;
  daily: number;
  duels: number;
  total: number;
}

export interface PublicStats {
  today: string;
  generatedAt: string;
  totals: { matches: number; dailyMatches: number; duels: number; players: number };
  activePlayers: { today: number; last7Days: number };
  record: { date: string; players: number } | null;
  todayByMode: Record<string, number>;
  matchesPerDay: DayPoint[];
}

/** Janela dos últimos 7 dias (com hoje) e dos últimos 30 dias (com hoje). */
export const statsRanges = (today: string) => ({ weekFrom: addDays(today, -6), monthFrom: addDays(today, -(STATS_DAYS - 1)) });

export function buildPublicStats(raw: PublicStatsRaw, today: string, now: Date): PublicStats {
  const { monthFrom } = statsRanges(today);
  const daily = new Map(raw.daily.map((d) => [d.date, d.n]));
  const duels = new Map(raw.duelsByDay.map((d) => [d.date, d.n]));
  const matchesPerDay: DayPoint[] = [];
  for (let i = 0; i < STATS_DAYS; i++) {
    const date = addDays(monthFrom, i);
    const d = daily.get(date) ?? 0;
    const x = duels.get(date) ?? 0;
    matchesPerDay.push({ date, daily: d, duels: x, total: d + x });
  }
  const todayByMode: Record<string, number> = Object.fromEntries(MODES.map((m) => [m, 0]));
  for (const r of raw.todayByMode) if (r.mode in todayByMode) todayByMode[r.mode] = r.n;
  return {
    today,
    generatedAt: now.toISOString(),
    totals: { matches: raw.dailyMatches + raw.duels, dailyMatches: raw.dailyMatches, duels: raw.duels, players: raw.players },
    activePlayers: { today: raw.activeToday, last7Days: raw.active7d },
    record: raw.record && raw.record.players > 0 ? raw.record : null,
    todayByMode,
    matchesPerDay,
  };
}
