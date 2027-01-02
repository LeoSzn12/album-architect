/**
 * Bidding war, sold by ear. Songs by one artist come up one at a time, and
 * you hear each one before you see its name. The first bid is $1, every bid
 * after it is $1 more, and the last bid takes the song. Your best five songs
 * are your album, so a full album can still bid: a bigger song pushes the
 * smallest one out, and the fight goes on to the last song. The number to beat
 * is real: the artist's own biggest first week.
 *
 * One song late in the match is the gold record. Everyone can see where it is
 * from the start, and it sells double, so there is something to save for.
 *
 * The match is plain data and every step is a pure function. The clock lives
 * in the screen, so the rules can be tested without one.
 */
import { createSeededRandom, seededShuffle } from '../seededRandom.ts';
import { FIRST_WEEK_RECORDS, type FirstWeekRecord } from '../../data/firstWeekRecords.ts';
import type { ArtistCatalog, ArtistSong } from '../artistMode/types.ts';

export const SPOTS = 5;
export const BUDGET = 20;
export const MIN_PLAYERS = 2;
export const MAX_PLAYERS = 4;
/** Songs that come up beyond the ones everyone needs, so you can let some go. */
export const SPARE_SONGS = 2;
/** How many times over the gold record sells. */
export const GOLD_TIMES = 2;

export interface Win {
  song: ArtistSong;
  price: number;
  /** This seat was bidding before a single letter of the name showed. */
  byEar: boolean;
}

export interface Seat {
  name: string;
  cash: number;
  /** The best five songs it has bought. */
  album: Win[];
}

export interface Lot {
  /** 0 until someone bids. */
  price: number;
  holder: number | null;
  /** Seats that were bidding before the first letter showed. */
  ears: number[];
}

/** One song that has been and gone. Nobody took it when holder is null. */
export interface Sale {
  holder: number | null;
  price: number;
  byEar: boolean;
}

export interface Match {
  artist: { id: string; name: string };
  record: FirstWeekRecord;
  /** Sales a song brings for each point of pull, so a great album lands near the record. */
  perPoint: number;
  seed: string;
  seats: Seat[];
  /** Every song in this match, in the order they come up. */
  drops: ArtistSong[];
  sales: Sale[];
  lot: Lot;
  /** Which drop is the gold record. Null in a match from a link or a save made before there was one. */
  gold: number | null;
}

/* ---------- What a song sells ---------- */

/** How hard a song pulls: mostly how big it is, partly how much fans love it. */
export const pull = (song: Pick<ArtistSong, 'fame' | 'acclaim'>) => (song.fame / 100) ** 4 + 0.3 * (song.acclaim / 100) ** 4;

/** An album beats the record when its songs average better than this share of the artist's list. */
export const RECORD_BAR = 0.86;

/** With a gold record in the match an album needs this many songs' worth more, so the record is as hard to beat as before. */
export const GOLD_EXTRA = 0.5;

/** What a record-breaking album needs from each of its songs, in sales. */
export const perSong = ({ record, gold }: Pick<Match, 'record' | 'gold'>) => record.units / (SPOTS + (gold === null ? 0 : GOLD_EXTRA));

export function salesPerPoint(songs: ArtistSong[], record: FirstWeekRecord, gold = false): number {
  const ranked = songs.map(pull).sort((a, b) => a - b);
  const bar = ranked[Math.min(ranked.length - 1, Math.floor(ranked.length * RECORD_BAR))] ?? 1;
  return record.units / (bar * (SPOTS + (gold ? GOLD_EXTRA : 0)));
}

type Scored = Pick<Match, 'perPoint' | 'gold' | 'drops'>;
export const isGold = (match: Pick<Match, 'gold' | 'drops'>, song: Pick<ArtistSong, 'id'>) => match.gold !== null && match.drops[match.gold]?.id === song.id;
/** A song's pull in this match: double for the gold record. */
export const weight = (match: Pick<Match, 'gold' | 'drops'>, song: ArtistSong) => pull(song) * (isGold(match, song) ? GOLD_TIMES : 1);
export const songSales = (match: Scored, song: ArtistSong) => Math.round(weight(match, song) * match.perPoint);
export const albumSales = (match: Scored, seat: Seat) => seat.album.reduce((sum, win) => sum + songSales(match, win.song), 0);

export type Tier = 'smash' | 'hit' | 'deep';
/** How big a song is next to what a record-breaking album needs from each of its five. */
export function tierOf(match: Match, song: ArtistSong): Tier {
  const share = songSales(match, song) / perSong(match);
  return share >= 1 ? 'smash' : share >= 0.6 ? 'hit' : 'deep';
}

/* ---------- The songs ---------- */

export const dropCount = (players: number) => players * SPOTS + SPARE_SONGS;

/** A few smashes, plenty of hits and some deep cuts, from as many albums as possible. */
export function dealDrops(songs: ArtistSong[], players: number, seed: string): ArtistSong[] {
  const size = Math.min(dropCount(players), songs.length);
  const ranked = [...songs].sort((a, b) => pull(b) - pull(a));
  const third = (from: number, to: number) => ranked.slice(Math.floor(ranked.length * from), Math.floor(ranked.length * to));
  const picked = new Set<ArtistSong>();
  const albums = new Map<string, number>();
  const take = (pool: ArtistSong[], count: number, key: string) => {
    const deck = seededShuffle(pool, `${seed}::deal::${key}`);
    for (const perAlbum of [1, 2, 99]) {
      for (const song of deck) {
        if (count <= 0) return;
        if (picked.has(song) || (albums.get(song.album) ?? 0) >= perAlbum) continue;
        picked.add(song);
        albums.set(song.album, (albums.get(song.album) ?? 0) + 1);
        count -= 1;
      }
    }
  };
  take(third(0, 0.16), Math.round(size * 0.42), 'smash');
  take(third(0.16, 0.6), Math.round(size * 0.33), 'hit');
  take(third(0.6, 1), size - picked.size, 'deep');
  take(ranked, size - picked.size, 'rest');
  return seededShuffle([...picked], `${seed}::order`);
}

/** The gold record is between these places in the match's songs, biggest first. */
const GOLD_FROM = 2;
const GOLD_TO = 5;

/**
 * Where the gold record comes up: in the last third, but never the last song,
 * and always a song people know. A dud there would be a let-down.
 */
export function placeGold(drops: ArtistSong[], seed: string): { drops: ArtistSong[]; gold: number } {
  const random = createSeededRandom(`${seed}::gold`);
  const from = Math.floor(drops.length * 0.6);
  const gold = from + Math.floor(random() * Math.max(1, drops.length - 1 - from));
  const ranked = [...drops].sort((a, b) => pull(b) - pull(a));
  // Not one of the two biggest: doubled, they would decide the match by themselves.
  const fit = ranked.slice(GOLD_FROM, GOLD_TO);
  if (fit.includes(drops[gold])) return { drops, gold };
  const swap = drops.indexOf(fit[Math.floor(random() * fit.length)]);
  const next = [...drops];
  [next[gold], next[swap]] = [next[swap], next[gold]];
  return { drops: next, gold };
}

/* ---------- The match ---------- */

const freshLot = (): Lot => ({ price: 0, holder: null, ears: [] });

/** money: what each seat starts with, when it isn't the same for everyone. golden: false plays by the rules from before the gold record. */
export function startMatch(catalog: ArtistCatalog, names: string[], seed: string, money: number[] = [], golden = true): Match {
  const count = Math.min(MAX_PLAYERS, Math.max(MIN_PLAYERS, names.length));
  const record = FIRST_WEEK_RECORDS[catalog.id];
  const dealt = dealDrops(catalog.songs, count, seed);
  const { drops, gold } = golden ? placeGold(dealt, seed) : { drops: dealt, gold: null };
  return {
    artist: { id: catalog.id, name: catalog.name },
    record,
    perPoint: salesPerPoint(catalog.songs, record, golden),
    seed,
    seats: Array.from({ length: count }, (_, index) => ({ name: names[index] ?? `Player ${index + 1}`, cash: money[index] ?? BUDGET, album: [] })),
    drops,
    gold,
    sales: [],
    lot: freshLot(),
  };
}

export const openSpots = (seat: Seat) => SPOTS - seat.album.length;
export const isFull = (seat: Seat) => openSpots(seat) <= 0;
export const dropsLeft = (match: Match) => match.drops.length - match.sales.length;
/** The most a seat can bid and still have $1 for every other spot. */
export const maxBid = (seat: Seat) => (isFull(seat) ? seat.cash : seat.cash - (openSpots(seat) - 1));
export const isOver = (match: Match) => dropsLeft(match) === 0 || match.seats.every((seat) => maxBid(seat) < 1);
/** The song playing now. */
export const current = (match: Match): ArtistSong | null => (isOver(match) ? null : match.drops[match.sales.length]);
/** The song that makes room when a full album gets a bigger one. */
export const smallest = (match: Match, seat: Seat): Win | null => (seat.album.length ? seat.album.reduce((low, win) => (weight(match, win.song) < weight(match, low.song) ? win : low)) : null);

/** An album with one more song bought: the best five stay. */
export function addTo(match: Match, seat: Seat, win: Win): Win[] {
  if (!isFull(seat)) return [...seat.album, win];
  const out = smallest(match, seat)!;
  return weight(match, win.song) > weight(match, out.song) ? seat.album.map((entry) => (entry === out ? win : entry)) : seat.album;
}

/** What this song would add to a seat's sales: all of it, or what it beats the smallest by in a full album. */
export function wouldAdd(match: Match, index: number, song: ArtistSong): number {
  const seat = match.seats[index];
  const out = isFull(seat) ? songSales(match, smallest(match, seat)!.song) : 0;
  return Math.max(0, songSales(match, song) - out);
}

export const canBid = (match: Match, index: number) =>
  !isOver(match) && Boolean(match.seats[index]) && match.lot.holder !== index && maxBid(match.seats[index]) > match.lot.price;

/** $1 more, or $1 to start. blind: no letter of the name was showing. */
export function bid(match: Match, index: number, blind: boolean): Match {
  if (!canBid(match, index)) return match;
  const { price, ears } = match.lot;
  return { ...match, lot: { price: price + 1, holder: index, ears: blind && !ears.includes(index) ? [...ears, index] : ears } };
}

/** What knowing a song by ear gives back. The price never goes under $1. */
export const EAR_BACK = 1;
/** What the holder pays. heard: the real clip played, so a bid before the name was a bid by ear and not a guess. */
export const toPay = ({ price, holder, ears }: Lot, heard: boolean) => (heard && holder !== null && ears.includes(holder) ? Math.max(1, price - EAR_BACK) : price);

/** The clock ran out. The song goes to whoever holds it, or to nobody, and the next one comes up. */
export function hammer(match: Match, heard = false): Match {
  const song = current(match);
  if (!song) return match;
  const { holder } = match.lot;
  const price = toPay(match.lot, heard);
  const byEar = holder !== null && match.lot.ears.includes(holder);
  const seats = match.seats.map((seat, index) => (index === holder ? { ...seat, cash: seat.cash - price, album: addTo(match, seat, { song, price, byEar }) } : seat));
  return { ...match, seats, sales: [...match.sales, { holder, price: holder === null ? 0 : price, byEar }], lot: freshLot() };
}

/** Plays finished sales again on a fresh match, checking each one could have happened. */
export function replay(match: Match, sales: Sale[]): Match | null {
  let now = match;
  for (const sale of sales) {
    if (isOver(now)) return null;
    if (sale.holder !== null) {
      const seat = now.seats[sale.holder];
      if (!seat || !Number.isInteger(sale.price) || sale.price < 1 || sale.price > maxBid(seat)) return null;
      now = { ...now, lot: { price: sale.price, holder: sale.holder, ears: sale.byEar === true ? [sale.holder] : [] } };
    }
    now = hammer(now);
  }
  return now;
}

/* ---------- The result ---------- */

export interface Standing {
  seat: number;
  name: string;
  units: number;
  place: number;
}

export function standings(match: Match): Standing[] {
  const list = match.seats.map((seat, index) => ({ seat: index, name: seat.name, units: albumSales(match, seat) }));
  return list
    .map((entry) => ({ ...entry, place: 1 + list.filter((other) => other.units > entry.units).length }))
    .sort((a, b) => a.place - b.place || a.seat - b.seat);
}

/** The biggest song this seat let get away, and who has it. */
export function gotAway(match: Match, index: number): { song: ArtistSong; sale: Sale } | null {
  const missed = match.sales.flatMap((sale, at) => (sale.holder === index ? [] : [{ song: match.drops[at], sale }]));
  return missed.length ? missed.reduce((best, entry) => (weight(match, entry.song) > weight(match, best.song) ? entry : best)) : null;
}

/** An album in the order it is revealed: the smallest song first, so the biggest decides it. */
export const revealOrder = (match: Match, seat: Seat): Win[] => [...seat.album].sort((a, b) => weight(match, a.song) - weight(match, b.song));

/** A number between 0 and 1 that is always the same for this song in this match. */
export const luck = (match: Pick<Match, 'seed'>, key: string) => createSeededRandom(`${match.seed}::${key}`)();
