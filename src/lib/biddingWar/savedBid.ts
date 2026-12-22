/**
 * Keeps a bidding war on this device, so a reload, a call or the Back button
 * never loses it. Only the seed and the sales are stored. The match is played
 * again from them, so a damaged save can't open a broken game.
 */
import type { ArtistCatalog } from '../artistMode/types.ts';
import { BID_MAX_PLAYERS, BID_MIN_PLAYERS, BID_SLOTS, replaySales, startBidMatch, type BidMatch } from './auction.ts';
import { readBidChallenge, type BidChallenge } from './challenge.ts';
import type { BidLevel } from './rival.ts';

const KEY = 'first-week-bid-v1';
const TRIES_KEY = 'first-week-bid-tries-v1';

export interface SavedBid {
  match: BidMatch;
  mode: 'computer' | 'table';
  level: BidLevel;
  first: number;
  slow: boolean;
  /** The number a friend sent, when this is their board. */
  toBeat: BidChallenge | null;
  /** Which go this is at a friend's board. */
  tries: number;
}

export function packBid(game: SavedBid): string {
  const { match, mode, level, first, slow, toBeat, tries } = game;
  return JSON.stringify({
    v: 1,
    artist: match.catalog.id,
    seed: match.seed,
    names: match.seats.map((seat) => seat.name),
    mode,
    level,
    first,
    slow,
    tries,
    from: toBeat?.search ?? null,
    sales: match.sales.map(({ songId, holder, price, slot }) => [match.board.findIndex((song) => song.id === songId), holder, price, BID_SLOTS.findIndex((entry) => entry.id === slot)]),
  });
}

export function unpackBid(raw: string | null, catalogs: ArtistCatalog[]): SavedBid | null {
  try {
    const data = JSON.parse(raw ?? 'null');
    const catalog = catalogs.find((entry) => entry.id === data?.artist);
    if (data?.v !== 1 || !catalog || typeof data.seed !== 'string' || !Array.isArray(data.names) || !Array.isArray(data.sales)) return null;
    if (!['computer', 'table'].includes(data.mode) || !['easy', 'normal', 'hard'].includes(data.level) || !Number.isInteger(data.first)) return null;
    const names = data.names.map((name: unknown) => String(name).slice(0, 24));
    if (names.length < BID_MIN_PLAYERS || names.length > BID_MAX_PLAYERS || (data.mode === 'computer' && names.length !== 2)) return null;
    const fresh = startBidMatch(catalog, names, data.seed, data.first);
    const match = replaySales(
      fresh,
      data.sales.map(([song, holder, price, slot]: number[]) => ({ songId: fresh.board[song].id, holder, price, slot: BID_SLOTS[slot].id })),
    );
    if (!match) return null;
    return { match, mode: data.mode, level: data.level, first: data.first, slow: data.slow === true, toBeat: data.from ? readBidChallenge(String(data.from), catalogs) : null, tries: Number.isInteger(data.tries) && data.tries > 0 ? data.tries : 1 };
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

/** Counts tries at one friend's board, so a win on the third go says so. Returns this try's number. */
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
