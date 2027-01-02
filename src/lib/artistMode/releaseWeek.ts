import type { ArtistScoreParts } from './scoring.ts';

/**
 * The first week, day by day. Nothing here is new luck: each part of the final
 * number just arrives at its own pace. Hits and promotion sell on Friday. A
 * well-built album grows as word gets around, and a hype card lands on Monday.
 * So an album full of hits can lead all weekend and still lose the week.
 */
export const WEEK_DAYS = ['Fri', 'Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu'] as const;

/** The share of each part that sells on each day. Each row adds up to 1. */
const PACE: Record<keyof ArtistScoreParts | 'hype', number[]> = {
  songs: [0.45, 0.2, 0.11, 0.08, 0.06, 0.05, 0.05],
  promo: [0.5, 0.25, 0.1, 0.05, 0.04, 0.03, 0.03],
  rest: [0.16, 0.16, 0.15, 0.14, 0.13, 0.13, 0.13],
  fit: [0.01, 0.04, 0.09, 0.15, 0.2, 0.24, 0.27],
  hype: [0, 0, 0, 0.4, 0.3, 0.2, 0.1],
};

/** Sales so far at the end of each day. The last one is the final number. */
export function salesByDay(parts: ArtistScoreParts, units: number, hype = 0): number[] {
  let sold = 0;
  const days = WEEK_DAYS.map((_, day) => {
    const today = parts.songs * PACE.songs[day] + parts.promo * PACE.promo[day] + parts.rest * PACE.rest[day] + parts.fit * PACE.fit[day] + hype * PACE.hype[day];
    // A bad hype card slows a day down. It can't take back what was sold.
    sold = Math.min(units, sold + Math.max(0, today));
    return Math.round(sold);
  });
  days[days.length - 1] = units;
  return days;
}

/** Sales at a moment in the week: 0 is release night, 7 is the end of Thursday. */
export function salesAt(days: number[], moment: number): number {
  const at = Math.max(0, Math.min(days.length, moment));
  const day = Math.min(days.length - 1, Math.floor(at));
  const before = day === 0 ? 0 : days[day - 1];
  return before + (days[day] - before) * (at - day);
}

/** Who leads at the end of a day, or null when the top two are level. */
export function leaderOn(week: number[][], day: number): number | null {
  const best = Math.max(...week.map((days) => days[day]));
  const leaders = week.flatMap((days, index) => (days[day] === best ? [index] : []));
  return leaders.length === 1 ? leaders[0] : null;
}
