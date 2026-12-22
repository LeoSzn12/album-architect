import { createSeededRandom } from '../seededRandom.ts';
import type { ArtistCatalog } from './types.ts';

/**
 * Daily artist: everyone gets the same artist each day, with the same match
 * seed, so the first hand and this week's market match for every player.
 * No server: the artist comes from the date alone, and players compare by
 * sharing their score.
 */

/** Local calendar day, e.g. 2026-12-18, so the daily artist changes at the player's midnight. */
export function dailyKey(date: Date): string {
  const pad = (value: number) => String(value).padStart(2, '0');
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/** Days since 1970-01-01 for a day key, the same on every device. */
function dayNumber(key: string): number {
  const [year, month, day] = key.split('-').map(Number);
  return Math.floor(Date.UTC(year, month - 1, day) / 86_400_000);
}

/**
 * The day's artist. Artists come in a fixed shuffled order, one per day, so
 * nobody gets the same artist two days running and every artist comes round
 * once every few weeks.
 */
export function dailyArtist<T extends Pick<ArtistCatalog, 'id'>>(catalogs: T[], key: string): T {
  const order = [...catalogs].sort((a, b) => (a.id < b.id ? -1 : 1));
  const random = createSeededRandom('first-week-daily-artists-v1');
  for (let index = order.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [order[index], order[swap]] = [order[swap], order[index]];
  }
  const at = ((dayNumber(key) % order.length) + order.length) % order.length;
  return order[at];
}

/** Everyone playing today's artist uses this seed. */
export const dailySeed = (key: string) => `daily-${key}`;

/** "Dec 18". */
export function dailyLabel(key: string): string {
  const [year, month, day] = key.split('-').map(Number);
  return new Date(Date.UTC(year, month - 1, day)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export interface DailyRecord {
  /** Best first-week units per day key. */
  best: Record<string, number>;
}

/** Saves a score if it beats today's best. Returns the updated record. */
export function recordDaily(record: DailyRecord, key: string, units: number): DailyRecord {
  const previous = record.best[key] ?? 0;
  if (units <= previous) return record;
  const best = { ...record.best, [key]: units };
  // Keep a bit over a year, so a long streak still counts in full.
  const keep = Object.keys(best).sort().slice(-400);
  return { best: Object.fromEntries(keep.map((day) => [day, best[day]])) };
}

/** Days in a row, ending today or yesterday, with a daily played. */
export function dailyStreak(record: DailyRecord, todayKey: string): number {
  const played = new Set(Object.keys(record.best).map(dayNumber));
  let day = dayNumber(todayKey);
  if (!played.has(day)) day -= 1;
  let streak = 0;
  while (played.has(day)) {
    streak += 1;
    day -= 1;
  }
  return streak;
}

const STORAGE_KEY = 'first-week-daily-v1';

export function loadDailyRecord(): DailyRecord {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Partial<DailyRecord>) : null;
    if (parsed && parsed.best && typeof parsed.best === 'object') {
      const best: Record<string, number> = {};
      for (const [day, value] of Object.entries(parsed.best)) {
        if (/^\d{4}-\d{2}-\d{2}$/.test(day) && typeof value === 'number' && Number.isFinite(value)) best[day] = value;
      }
      return { best };
    }
  } catch {
    // Private mode or a bad value: start fresh.
  }
  return { best: {} };
}

export function saveDailyRecord(record: DailyRecord): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(record));
  } catch {
    // Storage full or blocked: the score just isn't kept.
  }
}
