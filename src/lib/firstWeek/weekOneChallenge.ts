/**
 * "Beat my week one" challenges. The link carries the draft seed (so a friend
 * drafts from the same song pool) and the sender's week-one units. Everything
 * lives in the link and on the friend's device: no sign-in, no server.
 */
const STORAGE_KEY = 'first-week:challenge-target';
const MAX_UNITS = 50_000_000;

export interface ChallengeTarget {
  seed: string;
  units: number;
  /** The challenger's name, when they set one. */
  from?: string;
}

/** The name the game uses until a player sets their own; never sent in a link. */
export const DEFAULT_PLAYER_NAME = 'Executive Architect';

/**
 * A player name that is safe to put in a link and show on a friend's screen:
 * letters, numbers, spaces and a few marks, at most 24 characters. Returns
 * undefined for an empty or default name.
 */
export function cleanChallengerName(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const cleaned = value
    .normalize('NFKC')
    .replace(/[^\p{L}\p{N} .'_-]/gu, '')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 24)
    .trim();
  if (!cleaned || cleaned === DEFAULT_PLAYER_NAME) return undefined;
  return cleaned;
}

/**
 * The message that goes with a "beat my week one" link. With an emoji row it
 * reads like a daily-game result in a group chat, without giving the songs away.
 */
export function friendChallengeMessage(input: { name?: string | null; unitsLabel: string; url: string; squares?: string | null }): string {
  const name = cleanChallengerName(input.name);
  const squares = input.squares?.trim();
  return `${name ?? 'I'} sold ${input.unitsLabel} in First Week${squares ? ` ${squares}` : ''}. Beat it with the same songs: ${input.url}`;
}

export function parseUnitsToBeat(value: string | null | undefined): number | undefined {
  if (!value || !/^\d{1,9}$/.test(value)) return undefined;
  const units = Number(value);
  return units > 0 && units <= MAX_UNITS ? units : undefined;
}

export function saveChallengeTarget(target: ChallengeTarget): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(target));
  } catch {
    // Storage can be blocked; the challenge still plays, just without the target.
  }
}

export function readChallengeTarget(seed: string | null | undefined): ChallengeTarget | null {
  if (!seed || typeof window === 'undefined') return null;
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ChallengeTarget>;
    const units = parseUnitsToBeat(String(parsed.units ?? ''));
    if (parsed.seed !== seed || !units) return null;
    const from = cleanChallengerName(parsed.from);
    return from ? { seed, units, from } : { seed, units };
  } catch {
    return null;
  }
}
