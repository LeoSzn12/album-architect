/**
 * A result link: the same songs, the same computer rival and a number to
 * beat. The whole match follows from the seed, so the link only needs the
 * seed and the five songs the sender won. Their sales are worked out again
 * from those songs, so a link can't claim a number the board can't give.
 */
import type { ArtistCatalog } from '../artistMode/types.ts';
import { BID_SLOTS, albumSales, isOver, startBidMatch, type BidMatch, type BidSeat } from './auction.ts';
import type { BidLevel } from './rival.ts';

export interface BidChallenge {
  catalog: ArtistCatalog;
  level: BidLevel;
  /** Seat that put the first song up. */
  first: number;
  seed: string;
  name: string;
  units: number;
}

const PARAM = 'b';
const LEVELS: BidLevel[] = ['easy', 'normal', 'hard'];

const cleanName = (name: string | null) => (name ?? '').replace(/[^\p{L}\p{N} '’.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);

/** The link for a finished match against the computer. Seat 0 is the player. */
export function bidChallengeUrl(base: string, match: BidMatch, level: BidLevel, first: number, name: string): string | null {
  if (!isOver(match) || match.seats.length !== 2) return null;
  const picks = BID_SLOTS.map((slot) => match.board.findIndex((song) => song.id === match.seats[0].album[slot.id]!.song.id).toString(36)).join('');
  const params = new URLSearchParams({ [PARAM]: ['1', match.catalog.id, level, first, match.seed, picks].join('.') });
  const from = cleanName(name);
  if (from) params.set('n', from);
  return `${base}/bid/?${params}`;
}

export function readBidChallenge(search: string, catalogs: ArtistCatalog[]): BidChallenge | null {
  const params = new URLSearchParams(search);
  const [version, artist, level, first, seed, picks, extra] = (params.get(PARAM) ?? '').split('.');
  const catalog = catalogs.find((entry) => entry.id === artist);
  if (version !== '1' || extra !== undefined || !catalog || !LEVELS.includes(level as BidLevel)) return null;
  if (!/^[01]$/.test(first) || !/^[a-z0-9-]{4,40}$/.test(seed) || !/^[0-9a-f]{5}$/.test(picks)) return null;
  const { board } = startBidMatch(catalog, ['', ''], seed);
  const at = [...picks].map((char) => parseInt(char, 36));
  if (new Set(at).size !== at.length || at.some((index) => index >= board.length)) return null;
  const seat: BidSeat = { name: '', cash: 0, album: Object.fromEntries(BID_SLOTS.map((slot, index) => [slot.id, { song: board[at[index]], price: 0 }])) };
  return { catalog, level: level as BidLevel, first: Number(first), seed, name: cleanName(params.get('n')) || 'Your friend', units: albumSales(seat) };
}
