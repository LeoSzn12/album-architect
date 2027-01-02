/**
 * A result link: the same songs in the same order, the same computer rival and
 * a number to beat. The match follows from the seed, so the link only needs the
 * seed and the songs the sender won, with what they paid. Their sales are
 * worked out again from those songs, so a link can't claim a number that the
 * songs and the money can't give.
 *
 * A link that is sent on also carries the results before it, so a group chat
 * gets one table. Those are worked out from their songs in the same way.
 */
import type { ArtistCatalog } from '../artistMode/types.ts';
import { BUDGET, SPOTS, albumSales, isOver, songSales, startMatch, tierOf, type Match } from './rules.ts';
import type { Level } from './rival.ts';

/** One player's result at these songs. */
export interface Entry {
  name: string;
  units: number;
  /** Which go this was for them. */
  tries: number;
  /** The songs they won and what they paid, as the link writes them. */
  picks: string;
  paid: string;
}

export interface Challenge extends Entry {
  catalog: ArtistCatalog;
  level: Level;
  seed: string;
  /** False for a link from before the gold record: it plays and counts by the rules it was made with. */
  golden: boolean;
  /** Everyone who played these songs before the sender, best first. */
  others: Entry[];
  /** The link's own words, so a saved match can carry them. */
  search: string;
}

const PARAM = 'b';
const GROUP = 'g';
/** The most earlier results a link carries. */
export const GROUP_MAX = 6;
const LEVELS: Level[] = ['easy', 'normal', 'hard'];
const NOBODY = 'Your friend';

export const cleanName = (name: string | null) => (name ?? '').replace(/[^\p{L}\p{N} '’.-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 16);
/** Dots and underscores separate the parts of a group, so names there go without. */
const groupName = (name: string) => cleanName(name).replace(/\./g, '');

const triesOf = (tries: number) => Math.min(99, Math.max(1, Math.round(tries)));

/** A finished match as a result to compare. Seat 0 is the player. */
export function entryOf(match: Match, name: string, tries = 1): Entry {
  const album = match.seats[0].album;
  return {
    name: cleanName(name),
    units: albumSales(match, match.seats[0]),
    tries: triesOf(tries),
    picks: album.map((win) => match.drops.findIndex((song) => song.id === win.song.id).toString(36)).join(''),
    paid: album.map((win) => win.price.toString(36)).join(''),
  };
}

/** A result worked out again from its songs, or null when the songs and the money couldn't give one. */
function readEntry(match: Match, name: string, picks: string, paid: string, tries: string): Entry | null {
  if (!/^[0-9a-z]{1,5}$/.test(picks) || !/^[1-9a-z]{1,5}$/.test(paid) || picks.length !== paid.length || !/^[1-9]\d?$/.test(tries)) return null;
  const at = [...picks].map((char) => parseInt(char, 36));
  if (new Set(at).size !== at.length || at.length > SPOTS || at.some((index) => index >= match.drops.length)) return null;
  const prices = [...paid].map((char) => parseInt(char, 36));
  if (prices.reduce((sum, price) => sum + price, 0) > BUDGET) return null;
  const seat = { name: '', cash: 0, album: at.map((index) => ({ song: match.drops[index], price: 1, byEar: false })) };
  return { name: cleanName(name) || NOBODY, units: albumSales(match, seat), tries: Number(tries), picks, paid };
}

/** Best first. A name appears once, with its best result. */
export function ranked<T extends Entry>(entries: T[]): T[] {
  const best = [...entries].sort((a, b) => b.units - a.units || a.tries - b.tries);
  return best.filter((entry, at) => entry.name === NOBODY || best.findIndex((other) => other.name.toLowerCase() === entry.name.toLowerCase()) === at);
}

/** Everyone in a friend's link: the sender and the ones before them. */
export const groupOf = (challenge: Challenge): Entry[] => {
  const { name, units, tries, picks, paid, others } = challenge;
  return ranked([{ name, units, tries, picks, paid }, ...others]);
};

/** The link for a finished match against the computer. before: who played these songs already. */
export function challengeUrl(base: string, match: Match, level: Level, name: string, tries = 1, before: Entry[] = []): string | null {
  if (!isOver(match) || match.seats.length !== 2 || match.seats[0].album.length === 0) return null;
  const mine = entryOf(match, name, tries);
  const params = new URLSearchParams({ [PARAM]: [match.gold === null ? '2' : '3', match.artist.id, level, match.seed, mine.picks, mine.paid, mine.tries].join('.') });
  if (mine.name) params.set('n', mine.name);
  const group = ranked(before).filter((entry) => !mine.name || entry.name.toLowerCase() !== mine.name.toLowerCase()).slice(0, GROUP_MAX);
  if (group.length) params.set(GROUP, group.map((entry) => [entry.name === NOBODY ? '' : groupName(entry.name), entry.picks, entry.paid, entry.tries].join('.')).join('_'));
  return `${base}/outsell/${match.artist.id}/?${params}`;
}

export function readChallenge(search: string, catalogs: ArtistCatalog[]): Challenge | null {
  const params = new URLSearchParams(search);
  const [version, artist, level, seed, picks = '', paid = '', tries = '', extra] = (params.get(PARAM) ?? '').split('.');
  const catalog = catalogs.find((entry) => entry.id === artist);
  if (!['2', '3'].includes(version) || extra !== undefined || !catalog || !LEVELS.includes(level as Level) || !/^[a-z0-9-]{4,40}$/.test(seed)) return null;
  const match = startMatch(catalog, ['', ''], seed, [], version === '3');
  const sender = readEntry(match, params.get('n') ?? '', picks, paid, tries);
  if (!sender) return null;
  // A damaged group is left out. The dare itself still works.
  const others = (params.get(GROUP) ?? '').split('_').slice(0, GROUP_MAX).flatMap((part) => {
    const [name = '', theirs = '', cost = '', go = ''] = part.split('.');
    const entry = readEntry(match, name, theirs, cost, go);
    return entry ? [entry] : [];
  });
  return { ...sender, catalog, level: level as Level, seed, golden: version === '3', others: ranked(others), search };
}

/** 1.04M, 603K. */
export const units = (value: number) => (value >= 999_500 ? `${(value / 1e6).toFixed(2).replace(/0$/, '').replace(/\.0$/, '')}M` : `${Math.round(value / 1000)}K`);

/** What goes with a link that answers a friend's. */
export function reply(match: Match, toBeat: Challenge): string {
  const mine = albumSales(match, match.seats[0]);
  const { artist } = match;
  if (mine > toBeat.units) return `Beat your ${units(toBeat.units)} on ${artist.name} with ${units(mine)}. Same songs. Your move.`;
  if (mine === toBeat.units) return `Dead even on ${artist.name}: ${units(mine)} each. Same songs. Break the tie.`;
  return `You still have me on ${artist.name}: ${units(toBeat.units)} to my ${units(mine)}. Who else wants it?`;
}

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
