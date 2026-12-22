/**
 * How the computer bids. It looks ahead: how does the match end if I win this
 * song at this price, and how if I let them have it? Where both come out the
 * same, it walks away. Then it adds what people have: a gut feeling, a taste
 * of its own and a couple of songs it can't resist.
 */
import { createSeededRandom } from '../seededRandom.ts';
import type { ArtistSong } from '../artistMode/types.ts';
import { albumSales, isFull, isOver, maxBid, openSlots, openingBid, openingFor, songOf, songSales, songsLeft, suits, type BidMatch, type BidSeat } from './auction.ts';

export type BidLevel = 'easy' | 'normal' | 'hard';

interface Temper {
  /** 0 to 1: how much it goes by how famous a song is and what it has to spend, the way most people do. */
  gut: number;
  /** Below 1 it lets go of a song a little early, above 1 it hangs on. */
  nerve: number;
  /** How far its idea of a price can be off, each way. */
  taste: number;
  /** Extra it pays for a song it loves. */
  crush: number;
}

const TEMPER: Record<BidLevel, Temper> = {
  easy: { gut: 0.65, nerve: 0.9, taste: 0.4, crush: 1.4 },
  normal: { gut: 0.3, nerve: 1.03, taste: 0.22, crush: 1.25 },
  hard: { gut: 0, nerve: 1.05, taste: 0.06, crush: 1.05 },
};

/**
 * What the computer knows about a song. The mystery song it sees the way you
 * do: its slots and its opening bid, never its name.
 */
export function asSeen(match: BidMatch, song: ArtistSong): ArtistSong {
  if (song.id !== match.mysteryId || match.sales.some((sale) => sale.songId === song.id)) return song;
  const alike = match.board.filter((entry) => entry.id !== song.id && openingBid(entry) === openingBid(song));
  const average = (pick: (entry: ArtistSong) => number) => alike.reduce((sum, entry) => sum + pick(entry), 0) / Math.max(1, alike.length) || 70;
  return { ...song, fame: average((entry) => entry.fame), acclaim: average((entry) => entry.acclaim) };
}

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

/** The match after a seat buys a song and puts it where it sells most. */
function award(match: BidMatch, index: number, song: ArtistSong, price: number): BidMatch {
  const slot = openSlots(match.seats[index]).reduce((best, id) => (songSales(song, id) > songSales(song, best) ? id : best));
  const seats = match.seats.map((seat, at) => (at === index ? { ...seat, cash: seat.cash - price, album: { ...seat.album, [slot]: { song, price } } } : seat));
  return { ...match, lot: null, seats, sales: [...match.sales, { songId: song.id, price, holder: index, by: index, raises: 0, slot }] };
}

/** The lead a seat ends with if everyone pays fair prices from here on. A quick look ahead, not a promise. */
function lookAhead(match: BidMatch, seatIndex: number): number {
  let now = match;
  while (!isOver(now)) {
    // The song worth most to anyone still buying goes next, for just over what the runner-up would pay.
    const buyers = now.seats.map((_, index) => index).filter((index) => !isFull(now.seats[index]));
    const worth = (song: ArtistSong) => Math.max(...buyers.map((index) => bestIn(song, now.seats[index])));
    const song = songsLeft(now).reduce((best, entry) => (worth(entry) > worth(best) ? entry : best));
    const bids = buyers
      .map((index) => ({ index, limit: Math.min(maxBid(now.seats[index]), fairPrice(now, index, song)) }))
      .sort((a, b) => b.limit - a.limit);
    const most = maxBid(now.seats[bids[0].index]);
    const price = Math.max(Math.min(openingBid(song), most), Math.min(most, Math.round(bids[1]?.limit ?? 1)));
    now = award(now, bids[0].index, song, price);
  }
  return albumSales(now.seats[seatIndex]) - Math.max(...now.seats.map((seat, index) => (index === seatIndex ? 0 : albumSales(seat))));
}

/**
 * The price where winning this song and losing it come out the same. It
 * covers both what the song is worth and what letting them have it costs.
 */
export function walkAwayPrice(match: BidMatch, seatIndex: number, song: ArtistSong): number {
  const most = maxBid(match.seats[seatIndex]);
  const others = match.seats.map((_, index) => index).filter((index) => index !== seatIndex && !isFull(match.seats[index]));
  if (others.length === 0) return most;
  const taker = others.reduce((best, index) => (maxBid(match.seats[index]) > maxBid(match.seats[best]) ? index : best));
  let low = 0;
  let high = most;
  while (low < high) {
    const price = Math.ceil((low + high) / 2);
    const theirs = Math.max(1, Math.min(price - 1, maxBid(match.seats[taker])));
    if (lookAhead(award(match, seatIndex, song, price), seatIndex) >= lookAhead(award(match, taker, song, theirs), seatIndex)) low = price;
    else high = price - 1;
  }
  return low;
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

/** The most the computer will pay for this song. The same every time it is asked, whatever the bid is now. */
export function bidLimit(match: BidMatch, seatIndex: number, level: BidLevel): number {
  if (!match.lot) return 0;
  const song = asSeen(match, songOf(match, match.lot.songId));
  const seat = match.seats[seatIndex];
  if (isFull(seat)) return 0;
  const temper = TEMPER[level];
  const random = createSeededRandom(`${match.seed}::limit::${seatIndex}::${song.id}`);
  let value = walkAwayPrice({ ...match, lot: null }, seatIndex, song) * (1 - temper.gut) + gutPrice(seat, song) * temper.gut;
  value *= temper.nerve * (1 + (random() * 2 - 1) * temper.taste);
  if (crushes(match, seatIndex).includes(song.id)) value *= temper.crush;
  // Money left over is worth nothing, so on its last song it goes most of the way.
  if (openSlots(seat).length === 1) value = Math.max(value, seat.cash * 0.8);
  return Math.max(0, Math.min(maxBid(seat), Math.round(value)));
}

/** The song the computer puts up: usually one it wants, sometimes bait to drain the others. */
export function chooseNomination(match: BidMatch, seatIndex: number, level: BidLevel): string {
  const left = songsLeft(match).map((song) => asSeen(match, song));
  const seat = match.seats[seatIndex];
  // Alone at the table, just take the best song it can pay for.
  if (match.seats.every((other, index) => index === seatIndex || isFull(other))) {
    return left.reduce((best, song) => (bestIn(song, seat) > bestIn(best, seat) ? song : best)).id;
  }
  const random = createSeededRandom(`${match.seed}::nominate::${seatIndex}::${match.sales.length}`);
  const loved = crushes(match, seatIndex);
  const scored = left.map((song) => {
    const opening = openingFor(match, seatIndex, song);
    const mine = fairPrice(match, seatIndex, song) * (loved.includes(song.id) ? TEMPER[level].crush : 1);
    const theirs = Math.max(0, ...match.seats.map((other, index) => (index === seatIndex || isFull(other) ? 0 : fairPrice(match, index, song))));
    // Bait only counts when being stuck with the song would not hurt.
    const bait = level !== 'easy' && theirs > mine && mine >= opening ? (theirs - mine) * 0.8 : 0;
    return { song, score: mine - opening + bait + random() * (level === 'hard' ? 1 : 3) };
  });
  return scored.reduce((best, entry) => (entry.score > best.score ? entry : best)).song.id;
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
