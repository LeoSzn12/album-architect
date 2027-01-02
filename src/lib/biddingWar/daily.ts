/**
 * Daily Outsell: one artist a day, and the same songs in the same order for
 * everyone. There is no server. The artist and the songs come from the date
 * alone, and players compare by sharing. The first go is the one that counts,
 * so a daily number means the same thing for everybody.
 */
import { dailyArtist, dailyKey, dailyStreak } from '../artistMode/daily.ts';
import type { ArtistCatalog } from '../artistMode/types.ts';
import { BUDGET, SPOTS, albumSales, revealOrder, tierOf, type Match } from './rules.ts';

/** Daily number 1. */
const FIRST_DAY = '2026-12-24';
const PREFIX = 'outsell-';
const KEY = 'first-week-outsell-daily-v1';
const KEEP = 400;

/**
 * Days when the artist is chosen by hand, for a week when everyone is talking
 * about them: { '2027-01-22': 'drake' }. Add a day before it starts anywhere,
 * so nobody's daily changes under them.
 */
export const DAILY_PINS: Record<string, string> = {};

const isDay = (key: string) => /^\d{4}-\d{2}-\d{2}$/.test(key) && !Number.isNaN(Date.parse(`${key}T00:00:00Z`));

export const todayKey = () => dailyKey(new Date());
export const outsellSeed = (key: string) => `${PREFIX}${key}`;
/** The day a match belongs to, or null when it isn't a daily. */
export function dayOf(seed: string): string | null {
  const key = seed.startsWith(PREFIX) ? seed.slice(PREFIX.length) : '';
  return isDay(key) ? key : null;
}
/** "#12", the same everywhere, so two people can tell they mean the same puzzle. */
export const dailyNumber = (key: string) => Math.max(1, Math.round((Date.parse(`${key}T00:00:00Z`) - Date.parse(`${FIRST_DAY}T00:00:00Z`)) / 86_400_000) + 1);

export function outsellArtist(catalogs: ArtistCatalog[], key: string, pins = DAILY_PINS): ArtistCatalog {
  return catalogs.find((catalog) => catalog.id === pins[key]) ?? dailyArtist(catalogs, key);
}

export interface DailyResult {
  units: number;
  /** True when it outsold the artist. */
  beat: boolean;
  marks: string;
}
export type DailyLog = Record<string, DailyResult>;

const MARKS = { smash: '🟨', hit: '🟩', deep: '🟫' } as const;
/** Five squares, biggest song first, that give no song away. */
export function marksOf(match: Match): string {
  const squares = revealOrder(match, match.seats[0]).reverse().map((win) => MARKS[tierOf(match, win.song)]);
  return [...squares, ...Array.from({ length: SPOTS - squares.length }, () => '⬜')].join('');
}

/** Only a daily played on its day counts, or one that ran past midnight: an old link can't fill in a missed day. */
export function countsToday(key: string, today: string): boolean {
  const days = (Date.parse(today) - Date.parse(key)) / 86_400_000;
  return days === 0 || days === 1;
}

/** The first go is kept. Later ones don't change it. */
export function logDaily(log: DailyLog, key: string, result: DailyResult): DailyLog {
  if (log[key]) return log;
  const next = { ...log, [key]: result };
  return Object.fromEntries(Object.keys(next).sort().slice(-KEEP).map((day) => [day, next[day]]));
}

export const resultOf = (match: Match): DailyResult => {
  const units = albumSales(match, match.seats[0]);
  return { units, beat: units >= match.record.units, marks: marksOf(match) };
};

/** Days in a row played, up to today or yesterday. */
export const streakOf = (log: DailyLog, today: string) => dailyStreak({ best: Object.fromEntries(Object.keys(log).map((day) => [day, 1])) }, today);

export function readLog(raw: string | null): DailyLog {
  try {
    const data = JSON.parse(raw ?? '{}') as Record<string, Partial<DailyResult>>;
    if (!data || typeof data !== 'object') return {};
    return Object.fromEntries(
      Object.entries(data).flatMap(([day, entry]) =>
        isDay(day) && Number.isFinite(entry?.units) ? [[day, { units: Number(entry.units), beat: entry.beat === true, marks: String(entry.marks ?? '').slice(0, 20) }]] : [],
      ),
    );
  } catch {
    return {};
  }
}

export function loadLog(): DailyLog {
  try {
    return readLog(localStorage.getItem(KEY));
  } catch {
    return {};
  }
}

export function saveLog(log: DailyLog): void {
  try {
    localStorage.setItem(KEY, JSON.stringify(log));
  } catch {
    // Private mode or full storage: the streak just isn't kept.
  }
}

const spent = (match: Match) => match.sales.reduce((sum, sale) => sum + (sale.holder === 0 ? sale.price : 0), 0);

/** The result for a group chat. It names the artist and no songs. */
export function dailyText(match: Match, key: string, tries: number, units: (value: number) => string): string {
  const { units: mine, beat, marks } = resultOf(match);
  return [
    `Outsell #${dailyNumber(key)} · ${match.artist.name}`,
    `${units(mine)} vs ${units(match.record.units)} ${beat ? '✅' : '❌'}${tries > 1 ? ` (try ${tries})` : ''}`,
    `${marks} $${spent(match)} of $${BUDGET}`,
  ].join('\n');
}
