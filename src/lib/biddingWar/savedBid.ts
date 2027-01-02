/**
 * Keeps a bidding war on this device, so a reload, a call or the Back button
 * never loses it. Only the seed and the sales are stored. The match is played
 * again from them, so a damaged save can't open a broken game.
 */
import type { ArtistCatalog } from '../artistMode/types.ts';
import { readChallenge, type Challenge } from './challenge.ts';
import { startingMoney, type Level } from './rival.ts';
import { MAX_PLAYERS, MIN_PLAYERS, replay, startMatch, type Match } from './rules.ts';

const KEY = 'first-week-bid-v2';
const TRIES_KEY = 'first-week-bid-tries-v1';

export interface SavedBid {
  match: Match;
  mode: 'computer' | 'table';
  level: Level;
  slow: boolean;
  /** The number a friend sent, when these are their songs. */
  toBeat: Challenge | null;
  /** Which go this is at a friend's songs. */
  tries: number;
}

export function packBid({ match, mode, level, slow, toBeat, tries }: SavedBid): string {
  return JSON.stringify({
    v: match.gold === null ? 2 : 3,
    artist: match.artist.id,
    seed: match.seed,
    names: match.seats.map((seat) => seat.name),
    mode,
    level,
    slow,
    tries,
    from: toBeat?.search ?? null,
    sales: match.sales.map(({ holder, price, byEar }) => [holder ?? -1, price, byEar ? 1 : 0]),
  });
}

export function unpackBid(raw: string | null, catalogs: ArtistCatalog[]): SavedBid | null {
  try {
    const data = JSON.parse(raw ?? 'null');
    const catalog = catalogs.find((entry) => entry.id === data?.artist);
    if (![2, 3].includes(data?.v) || !catalog || typeof data.seed !== 'string' || !Array.isArray(data.names) || !Array.isArray(data.sales)) return null;
    if (!['computer', 'table'].includes(data.mode) || !['easy', 'normal', 'hard'].includes(data.level)) return null;
    const names = data.names.map((name: unknown) => String(name).slice(0, 24));
    if (names.length < MIN_PLAYERS || names.length > MAX_PLAYERS || (data.mode === 'computer' && names.length !== 2)) return null;
    const match = replay(
      startMatch(catalog, names, data.seed, data.mode === 'computer' ? startingMoney(data.level) : [], data.v === 3),
      data.sales.map(([holder, price, byEar]: number[]) => ({ holder: holder === -1 ? null : holder, price, byEar: byEar === 1 })),
    );
    if (!match) return null;
    return {
      match,
      mode: data.mode,
      level: data.level,
      slow: data.slow === true,
      toBeat: data.from ? readChallenge(String(data.from), catalogs) : null,
      tries: Number.isInteger(data.tries) && data.tries > 0 ? data.tries : 1,
    };
  } catch {
    return null;
  }
}

export function storeBid(game: SavedBid | null): void {
  try {
    if (game) localStorage.setItem(KEY, packBid(game));
    else localStorage.removeItem(KEY);
  } catch {
    // Private mode or full storage: the match just isn't kept.
  }
}

export function loadBid(catalogs: ArtistCatalog[]): SavedBid | null {
  try {
    return unpackBid(localStorage.getItem(KEY), catalogs);
  } catch {
    return null;
  }
}

/** Counts tries at one friend's songs, so a win on the third go says so. Returns this try's number. */
export function countTry(seed: string): number {
  try {
    const tries = JSON.parse(localStorage.getItem(TRIES_KEY) ?? '{}') as Record<string, unknown>;
    const next = (Number(tries[seed]) || 0) + 1;
    const recent = Object.entries(tries).filter(([key]) => key !== seed).slice(-19);
    localStorage.setItem(TRIES_KEY, JSON.stringify(Object.fromEntries([...recent, [seed, next]])));
    return next;
  } catch {
    return 1;
  }
}
