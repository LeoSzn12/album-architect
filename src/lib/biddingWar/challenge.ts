/**
 * A result link: the same songs in the same order, the same computer rival and
 * a number to beat. The match follows from the seed, so the link only needs the
 * seed and the songs the sender won, with what they paid. Their sales are
 * worked out again from those songs, so a link can't claim a number that the
 * songs and the money can't give.
 */
import type { ArtistCatalog } from '../artistMode/types.ts';
import { BUDGET, SPOTS, albumSales, isOver, songSales, startMatch, tierOf, type Match } from './rules.ts';
import type { Level } from './rival.ts';

export interface Challenge {
  catalog: ArtistCatalog;
  level: Level;
  seed: string;
  name: string;
  units: number;
  /** Which go this was for the sender. */
  tries: number;
  /** The link's own words, so a saved match can carry them. */
  search: string;
}

const PARAM = 'b';
const LEVELS: Level[] = ['easy', 'normal', 'hard'];

const cleanName = (name: string | null) => (name ?? '').replace(/[^\p{L}\p{N} '’.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);

/** The link for a finished match against the computer. Seat 0 is the player. */
export function challengeUrl(base: string, match: Match, level: Level, name: string, tries = 1): string | null {
  const album = match.seats[0].album;
  if (!isOver(match) || match.seats.length !== 2 || album.length === 0) return null;
  const picks = album.map((win) => match.drops.findIndex((song) => song.id === win.song.id).toString(36)).join('');
  const paid = album.map((win) => win.price.toString(36)).join('');
  const params = new URLSearchParams({ [PARAM]: ['2', match.artist.id, level, match.seed, picks, paid, Math.min(99, tries)].join('.') });
  const from = cleanName(name);
  if (from) params.set('n', from);
  return `${base}/bid/?${params}`;
}

export function readChallenge(search: string, catalogs: ArtistCatalog[]): Challenge | null {
  const params = new URLSearchParams(search);
  const [version, artist, level, seed, picks, paid, tries, extra] = (params.get(PARAM) ?? '').split('.');
  const catalog = catalogs.find((entry) => entry.id === artist);
  if (version !== '2' || extra !== undefined || !catalog || !LEVELS.includes(level as Level)) return null;
  if (!/^[a-z0-9-]{4,40}$/.test(seed) || !/^[0-9a-z]{1,5}$/.test(picks) || !/^[1-9a-z]{1,5}$/.test(paid) || picks.length !== paid.length || !/^[1-9]\d?$/.test(tries)) return null;
  const match = startMatch(catalog, ['', ''], seed);
  const at = [...picks].map((char) => parseInt(char, 36));
  if (new Set(at).size !== at.length || at.length > SPOTS || at.some((index) => index >= match.drops.length)) return null;
  const prices = [...paid].map((char) => parseInt(char, 36));
  if (prices.reduce((sum, price) => sum + price, 0) > BUDGET) return null;
  const seat = { name: '', cash: 0, album: at.map((index) => ({ song: match.drops[index], price: 1, byEar: false })) };
  return { catalog, level: level as Level, seed, name: cleanName(params.get('n')) || 'Your friend', units: albumSales(match, seat), tries: Number(tries), search };
}

/** 1.04M, 603K. */
export const units = (value: number) => (value >= 999_500 ? `${(value / 1e6).toFixed(2).replace(/0$/, '').replace(/\.0$/, '')}M` : `${Math.round(value / 1000)}K`);

/** The dare that goes with the link: the number, the real one, and the best buy. */
export function dare(match: Match): string {
  const { artist, record, seats } = match;
  const mine = albumSales(match, seats[0]);
  const album = [...seats[0].album].sort((a, b) => songSales(match, b.song) / b.price - songSales(match, a.song) / a.price);
  const steal = album.find((win) => tierOf(match, win.song) === 'smash');
  const buy = steal ? ` I got ${steal.song.title} for $${steal.price}.` : '';
  return mine >= record.units
    ? `I outsold ${artist.name}. My ${seats[0].album.length} songs did ${units(mine)}, their real best week is ${units(record.units)}.${buy} Your turn.`
    : `${units(record.units - mine)} short of outselling ${artist.name}.${buy} Bet you can't do it.`;
}
