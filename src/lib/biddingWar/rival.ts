/**
 * How the computer bids. It prices a song the way a good fantasy-auction
 * player does: how much better is this than what I could get cheaply later,
 * times the going rate for sales in the room. Then it adds what people have:
 * a taste of its own, a couple of songs it can't resist, and the odd bluff.
 */
import { createSeededRandom } from '../seededRandom.ts';
import type { ArtistSong } from '../artistMode/types.ts';
import { isFull, maxBid, openSlots, openingFor, songOf, songSales, songsLeft, suits, type BidMatch, type BidSeat } from './auction.ts';

export type BidLevel = 'easy' | 'normal' | 'hard';

interface Temper {
  /** 0 to 1: how much it goes by how famous a song is and what it has to spend, the way most people do. */
  gut: number;
  /** Below 1 it lets go of a song a little early. */
  nerve: number;
  /** How far its idea of a song's worth can be off, each way. */
  taste: number;
  /** Extra it pays for a song it loves. */
  crush: number;
  /** Chance it pushes a price it has no wish to pay. */
  bluff: number;
}

const TEMPER: Record<BidLevel, Temper> = {
  easy: { gut: 1, nerve: 0.85, taste: 0.45, crush: 1.6, bluff: 0 },
  normal: { gut: 0.9, nerve: 0.9, taste: 0.38, crush: 1.35, bluff: 0.12 },
  hard: { gut: 0.6, nerve: 0.96, taste: 0.25, crush: 1.15, bluff: 0.2 },
};

const bestIn = (song: ArtistSong, seat: BidSeat) => Math.max(0, ...openSlots(seat).map((slot) => songSales(song, slot)));

/** A fair price for this song for this seat, from what is left on the board and in everyone's pockets. */
export function fairPrice(match: BidMatch, seatIndex: number, song: ArtistSong): number {
  const seat = match.seats[seatIndex];
  if (isFull(seat)) return 0;
  const left = [...songsLeft(match).filter((entry) => entry.id !== song.id), song];
  const needed = match.seats.reduce((sum, entry) => sum + openSlots(entry).length, 0);
  const spare = match.seats.reduce((sum, entry) => sum + Math.max(0, entry.cash - openSlots(entry).length), 0);
  const ranked = left.map((entry) => bestIn(entry, seat)).sort((a, b) => b - a);
  // What is left over once everyone has filled up: the song you'd get for a dollar.
  const floor = ranked[Math.min(needed, ranked.length) - 1] ?? 0;
  const above = ranked.slice(0, needed).reduce((sum, value) => sum + value - floor, 0);
  const rate = above > 0 ? spare / above : 0;
  return 1 + Math.max(0, bestIn(song, seat) - floor) * rate;
}

/** What someone going by feel would pay: famous songs get more of the money, songs with no place for them get less. */
export function gutPrice(seat: BidSeat, song: ArtistSong): number {
  const open = openSlots(seat);
  if (open.length === 0) return 0;
  return (seat.cash / open.length) * (song.fame / 75) ** 1.6 * (open.some((slot) => suits(song, slot)) ? 1.1 : 0.75);
}

/** Songs this seat can't resist this match. People have favorites; so does the computer. */
export function crushes(match: BidMatch, seat: number): string[] {
  const random = createSeededRandom(`${match.seed}::crush::${seat}`);
  const pool = match.board.filter((song) => song.fame >= 60 || song.acclaim >= 84);
  const from = pool.length >= 2 ? pool : match.board;
  const first = Math.floor(random() * from.length);
  const second = (first + 1 + Math.floor(random() * (from.length - 1))) % from.length;
  return [from[first].id, from[second].id];
}

/** The most the computer will pay for the song on the block. The same every time it is asked. */
export function bidLimit(match: BidMatch, seatIndex: number, level: BidLevel): number {
  if (!match.lot) return 0;
  const song = songOf(match, match.lot.songId);
  const seat = match.seats[seatIndex];
  const temper = TEMPER[level];
  const random = createSeededRandom(`${match.seed}::limit::${seatIndex}::${song.id}`);
  let value = fairPrice(match, seatIndex, song) * (1 - temper.gut) + gutPrice(seat, song) * temper.gut;
  value *= temper.nerve * (1 + (random() * 2 - 1) * temper.taste);
  if (crushes(match, seatIndex).includes(song.id)) value *= temper.crush;
  // With money to burn and few slots left, unspent cash is worth nothing, so it loosens up.
  const open = openSlots(seat).length;
  if (open === 1) value = Math.max(value, seat.cash * 0.8);
  else if (open === 2) value = Math.max(value, value * 0.6 + (seat.cash / open) * 0.4);
  // Once the others are nearly full, this is the last song worth fighting for: after it, money buys nothing extra.
  const othersOpen = match.seats.reduce((sum, entry, index) => sum + (index === seatIndex ? 0 : openSlots(entry).length), 0);
  const better = songsLeft(match).filter((entry) => bestIn(entry, seat) > bestIn(song, seat)).length;
  if (othersOpen <= match.seats.length - 1 && better < open) value = Math.max(value, maxBid(seat) * 0.6 * temper.nerve);
  if (random() < temper.bluff) {
    // Pushes the price toward what the others would pay, and risks being stuck with it.
    const theirs = Math.max(...match.seats.map((_, index) => (index === seatIndex ? 0 : Math.min(maxBid(match.seats[index]), fairPrice(match, index, song)))));
    value = Math.max(value, theirs * 0.75);
  }
  return Math.max(0, Math.min(maxBid(seat), Math.round(value)));
}

/** The song the computer puts up: usually one it wants, sometimes bait to drain the others. */
export function chooseNomination(match: BidMatch, seatIndex: number, level: BidLevel): string {
  const left = songsLeft(match);
  const seat = match.seats[seatIndex];
  const random = createSeededRandom(`${match.seed}::nominate::${seatIndex}::${match.sales.length}`);
  const loved = crushes(match, seatIndex);
  const opening = (song: ArtistSong) => openingFor(match, seatIndex, song);
  const scored = left.map((song) => {
    const mine = fairPrice(match, seatIndex, song) * (loved.includes(song.id) ? TEMPER[level].crush : 1);
    const theirs = Math.max(0, ...match.seats.map((other, index) => (index === seatIndex || isFull(other) ? 0 : fairPrice(match, index, song))));
    // Bait only counts when being stuck with the song would not hurt.
    const bait = level !== 'easy' && theirs > mine && mine >= opening(song) ? (theirs - mine) * 0.8 : 0;
    return { song, score: mine - opening(song) + bait + random() * (level === 'hard' ? 1 : 3) };
  });
  // Alone at the table, just take the best song it can pay for.
  const alone = match.seats.every((other, index) => index === seatIndex || isFull(other));
  if (alone) return left.reduce((best, song) => (bestIn(song, seat) > bestIn(best, seat) ? song : best)).id;
  return scored.sort((a, b) => b.score - a.score)[0].song.id;
}

/** How long it thinks before a bid. It slows down as the price nears its limit, which is a tell. */
export function thinkingTime(price: number, limit: number, random: () => number): number {
  const strain = limit > 0 ? Math.min(1, price / limit) : 1;
  return Math.round(550 + random() * 450 + strain ** 2 * 900);
}

/** The slot it uses for a song it won: where it sells most, keeping rare slots for later when equal. */
export function chooseSlot(match: BidMatch, seatIndex: number, song: ArtistSong) {
  return openSlots(match.seats[seatIndex]).reduce((best, slot) => (songSales(song, slot) > songSales(song, best) ? slot : best));
}
