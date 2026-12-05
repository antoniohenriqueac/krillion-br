import { addDays, dateKeyInSaoPaulo, LAUNCH_DATE, msUntilNextDaily } from '../../../src/game/daily';

/**
 * Datas sempre no "dia brasileiro" (America/Sao_Paulo), igual ao site.
 *
 * Janela de envio: a partida de HOJE, ou a de ONTEM até GRACE_HOURS depois da
 * meia-noite de Brasília (quem terminou 23h58 e mandou 00h03 não perde o dia).
 * Depois disso o dia "fecha": a raridade real congela e a pontuação vira final.
 */
export const GRACE_HOURS = 2;

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

export function isDateKey(s: string): boolean {
  if (!DATE_RE.test(s)) return false;
  const [y, m, d] = s.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, d));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === d;
}

export const todayBRT = (now: Date) => dateKeyInSaoPaulo(now);

/** Milissegundos desde a meia-noite de Brasília. */
export const msSinceMidnightBRT = (now: Date) => 86_400_000 - msUntilNextDaily(now);

export type DateCheck = { ok: true } | { ok: false; error: string };

/** A data pode receber envios agora? */
export function acceptsSubmissions(date: string, now: Date): DateCheck {
  if (!isDateKey(date)) return { ok: false, error: 'data inválida' };
  const today = todayBRT(now);
  if (date === today) return { ok: true };
  if (date > today) return { ok: false, error: 'essa diária ainda não começou' };
  if (date === addDays(today, -1) && msSinceMidnightBRT(now) < GRACE_HOURS * 3_600_000) return { ok: true };
  return { ok: false, error: 'o prazo para enviar essa diária acabou' };
}

/** O dia já fechou (não aceita mais envios)? */
export function isClosed(date: string, now: Date): boolean {
  return date < todayBRT(now) && !acceptsSubmissions(date, now).ok;
}

/** Semana de segunda a domingo que contém `date`. */
export function weekRange(date: string): { from: string; to: string } {
  const [y, m, d] = date.split('-').map(Number);
  const dow = new Date(Date.UTC(y, m - 1, d)).getUTCDay(); // 0 = domingo
  const from = addDays(date, -((dow + 6) % 7));
  return { from, to: addDays(from, 6) };
}

export type Period = 'day' | 'week' | 'all';

export function periodRange(period: Period, date: string): { from: string; to: string } {
  if (period === 'day') return { from: date, to: date };
  if (period === 'week') return weekRange(date);
  return { from: LAUNCH_DATE, to: date };
}
