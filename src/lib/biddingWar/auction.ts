/**
 * Bidding war: one artist, one shared board of songs, the same money for
 * everyone. Players take turns putting a song up. Whoever puts it up opens at
 * its opening bid, anyone can go $1 higher, and the last bid wins the song.
 * First to nothing: the match ends when every album has five songs.
 *
 * The match is plain data and every step is a pure function. The clock lives
 * in the screen, so the rules can be tested without one.
 */
import { createSeededRandom, seededShuffle } from '../seededRandom.ts';
import type { ArtistCatalog, ArtistRoleId, ArtistSong } from '../artistMode/types.ts';

export type BidSlotId = Extract<ArtistRoleId, 'intro' | 'lead' | 'banger' | 'slow' | 'outro'>;

export const BID_SLOTS: { id: BidSlotId; name: string }[] = [
  { id: 'intro', name: 'Opener' },
  { id: 'lead', name: 'Single' },
  { id: 'banger', name: 'Banger' },
  { id: 'slow', name: 'Slow one' },
  { id: 'outro', name: 'Closer' },
];

export const BID_BUDGET = 30;
export const BID_MIN_PLAYERS = 2;
export const BID_MAX_PLAYERS = 4;
/** Songs on the board that nobody will buy, so there is something to choose to the end. */
export const SPARE_SONGS = 6;

export interface BidWin {
  song: ArtistSong;
  price: number;
}

export interface BidSeat {
  name: string;
  cash: number;
  album: Partial<Record<BidSlotId, BidWin>>;
}

export interface BidLot {
  songId: string;
  /** The bid to beat. */
  price: number;
  /** Seat holding the bid. */
  holder: number;
  /** Seat that put the song up. */
  by: number;
  /** Raises made after the opening bid. */
  raises: number;
}

export interface BidSale extends BidLot {
  slot: BidSlotId;
}

export interface BidMatch {
  catalog: Pick<ArtistCatalog, 'id' | 'name'>;
  seed: string;
  seats: BidSeat[];
  /** Every song in this match, in board order. */
  board: ArtistSong[];
  /** Sold by ear: its name stays hidden until it is won. */
  mysteryId: string;
  /** Seat that puts up the next song. */
  turn: number;
  lot: BidLot | null;
  /** A won song waiting for its slot. */
  placing: BidLot | null;
  sales: BidSale[];
}

/* ---------- What a song is worth ---------- */

/** The song suits this slot. */
export const suits = (song: ArtistSong, slot: BidSlotId) => song.roles.includes(slot);
export const slotsFor = (song: ArtistSong) => BID_SLOTS.filter((slot) => suits(song, slot.id)).map((slot) => slot.id);

/**
 * First-week sales one song brings, in game numbers. A hit sells wherever it
 * sits. A song fans love sells only when it sits where it belongs.
 */
export function songSales(song: ArtistSong, slot: BidSlotId): number {
  const hit = 62_000 * (song.fame / 100) ** 2.5;
  const love = 62_000 * (song.acclaim / 100) ** 3 * (suits(song, slot) ? 1 : 0.4);
  return Math.round(hit + love);
}

export const albumSales = (seat: BidSeat) =>
  BID_SLOTS.reduce((sum, slot) => sum + (seat.album[slot.id] ? songSales(seat.album[slot.id]!.song, slot.id) : 0), 0);

/** Bigger songs open higher, so nobody steals a smash for a dollar by waiting. */
export function openingBid(song: ArtistSong): number {
  if (song.fame >= 88) return 3;
  if (song.fame >= 72) return 2;
  return 1;
}

/* ---------- The board ---------- */

export const boardSize = (players: number) => players * BID_SLOTS.length + SPARE_SONGS;

const isHuge = (song: ArtistSong) => song.fame >= 85;
const isLoved = (song: ArtistSong) => song.fame < 65 && song.acclaim >= 84;
const isSolid = (song: ArtistSong) => song.fame >= 65 && song.fame < 85;

/**
 * A few smashes, some solid songs, some songs only fans know and some filler.
 * Every slot has more songs that suit it than one player needs, and covers
 * repeat as little as the artist's albums allow.
 */
export function dealBoard(songs: ArtistSong[], players: number, seed: string): ArtistSong[] {
  const size = boardSize(players);
  const quota = { huge: Math.round(size * 0.25), solid: Math.round(size * 0.32), loved: Math.round(size * 0.22) };
  const usable = songs.filter((song) => slotsFor(song).length > 0);
  let best: ArtistSong[] = [];
  let bestScore = -Infinity;
  for (let attempt = 0; attempt < 40; attempt += 1) {
    const deck = seededShuffle(usable, `${seed}::board::${attempt}`);
    const picked = new Set<ArtistSong>();
    const albums = new Map<string, number>();
    const take = (pool: ArtistSong[], count: number) => {
      for (const perAlbum of [1, 2, 99]) {
        for (const song of pool) {
          if (count <= 0) return;
          if (picked.has(song) || (albums.get(song.album) ?? 0) >= perAlbum) continue;
          picked.add(song);
          albums.set(song.album, (albums.get(song.album) ?? 0) + 1);
          count -= 1;
        }
      }
    };
    // Openers and closers are rare, so they are dealt first.
    take(deck.filter((song) => suits(song, 'intro')), players);
    take(deck.filter((song) => suits(song, 'outro')), players);
    const missing = (test: (song: ArtistSong) => boolean, want: number) => Math.max(0, want - [...picked].filter(test).length);
    take(deck.filter(isHuge), missing(isHuge, quota.huge));
    take(deck.filter(isSolid), missing(isSolid, quota.solid));
    take(deck.filter(isLoved), missing(isLoved, quota.loved));
    take(deck.filter((song) => !isHuge(song)), size - picked.size);
    take(deck, size - picked.size);
    const board = [...picked].slice(0, size);
    const supply = BID_SLOTS.map((slot) => board.filter((song) => suits(song, slot.id)).length);
    const score = Math.min(...supply.map((count) => Math.min(count, players + 1))) * 10 + new Set(board.map((song) => song.album)).size;
    if (score > bestScore) {
      best = board;
      bestScore = score;
    }
  }
  return seededShuffle(best, `${seed}::order`);
}

/* ---------- The match ---------- */

export const openSlots = (seat: BidSeat) => BID_SLOTS.map((slot) => slot.id).filter((id) => !seat.album[id]);
export const isFull = (seat: BidSeat) => openSlots(seat).length === 0;
/** The most a seat can bid and still have $1 for every other open slot. */
export const maxBid = (seat: BidSeat) => (isFull(seat) ? 0 : seat.cash - (openSlots(seat).length - 1));
export const isOver = (match: BidMatch) => match.seats.every(isFull);
export const songOf = (match: BidMatch, id: string) => match.board.find((song) => song.id === id)!;
export const songsLeft = (match: BidMatch) => {
  const gone = new Set([...match.sales, ...(match.lot ? [match.lot] : []), ...(match.placing ? [match.placing] : [])].map((lot) => lot.songId));
  return match.board.filter((song) => !gone.has(song.id));
};

export function startBidMatch(catalog: ArtistCatalog, names: string[], seed: string, first = 0): BidMatch {
  const count = Math.min(BID_MAX_PLAYERS, Math.max(BID_MIN_PLAYERS, names.length));
  const seats = Array.from({ length: count }, (_, index) => ({ name: names[index] ?? `Player ${index + 1}`, cash: BID_BUDGET, album: {} }));
  const board = dealBoard(catalog.songs, count, seed);
  const random = createSeededRandom(`${seed}::mystery`);
  // Worth guessing: known well enough to recognise by ear.
  const known = board.filter((song) => song.fame >= 60);
  const mystery = (known.length ? known : board)[Math.floor(random() * (known.length || board.length))];
  return {
    catalog: { id: catalog.id, name: catalog.name },
    seed,
    seats,
    board,
    mysteryId: mystery.id,
    turn: ((first % count) + count) % count,
    lot: null,
    placing: null,
    sales: [],
  };
}

/** What a seat pays to put a song up. A player who is nearly broke opens with what they can. */
export const openingFor = (match: BidMatch, seat: number, song: ArtistSong) => Math.min(openingBid(song), maxBid(match.seats[seat]));

/** The seat whose turn it is puts a song up and holds the opening bid. */
export function nominate(match: BidMatch, songId: string): BidMatch {
  if (match.lot || match.placing || isOver(match)) return match;
  const song = songsLeft(match).find((entry) => entry.id === songId);
  if (!song) return match;
  return { ...match, lot: { songId, price: openingFor(match, match.turn, song), holder: match.turn, by: match.turn, raises: 0 } };
}

export function canRaise(match: BidMatch, seat: number): boolean {
  return Boolean(match.lot && match.lot.holder !== seat && match.seats[seat] && maxBid(match.seats[seat]) > match.lot.price);
}

/** $1 more. Out-of-turn, over-budget and own-bid raises change nothing. */
export function raise(match: BidMatch, seat: number): BidMatch {
  if (!match.lot || !canRaise(match, seat)) return match;
  return { ...match, lot: { ...match.lot, price: match.lot.price + 1, holder: seat, raises: match.lot.raises + 1 } };
}

/** Nobody else has the money or the room, so there is nothing to wait for. */
export const isUncontested = (match: BidMatch) => Boolean(match.lot) && !match.seats.some((_, seat) => canRaise(match, seat));

/** Slots the winner can choose from: open ones the song suits, or any open one if it suits none. */
export function slotChoices(match: BidMatch): BidSlotId[] {
  if (!match.placing) return [];
  const open = openSlots(match.seats[match.placing.holder]);
  const song = songOf(match, match.placing.songId);
  const good = open.filter((slot) => suits(song, slot));
  return good.length ? good : open;
}

/** Sold. The song waits for its slot, or goes straight in when there is only one place for it. */
export function hammer(match: BidMatch): BidMatch {
  if (!match.lot) return match;
  const next: BidMatch = { ...match, lot: null, placing: match.lot };
  const choices = slotChoices(next);
  return choices.length === 1 ? place(next, choices[0]) : next;
}

export function place(match: BidMatch, slot: BidSlotId): BidMatch {
  const won = match.placing;
  if (!won || !openSlots(match.seats[won.holder]).includes(slot)) return match;
  const song = songOf(match, won.songId);
  const seats = match.seats.map((seat, index) =>
    index === won.holder ? { ...seat, cash: seat.cash - won.price, album: { ...seat.album, [slot]: { song, price: won.price } } } : seat,
  );
  // The turn passes round the table, skipping full albums.
  let turn = won.by;
  for (let step = 0; step < seats.length; step += 1) {
    turn = (turn + 1) % seats.length;
    if (!isFull(seats[turn])) break;
  }
  return { ...match, seats, placing: null, sales: [...match.sales, { ...won, slot }], turn };
}

/** The only seat still buying, once everyone else is full. It takes its last songs without an auction. */
export function lastBuyer(match: BidMatch): number | null {
  const open = match.seats.flatMap((seat, index) => (isFull(seat) ? [] : [index]));
  return open.length === 1 ? open[0] : null;
}

/** Sells a song to the last buyer at its opening bid and puts it where it sells most. */
export function takeAlone(match: BidMatch, songId: string): BidMatch {
  if (lastBuyer(match) !== match.turn) return match;
  const sold = hammer(nominate(match, songId));
  if (!sold.placing) return sold;
  const song = songOf(sold, songId);
  return place(sold, openSlots(sold.seats[sold.placing.holder]).reduce((best, slot) => (songSales(song, slot) > songSales(song, best) ? slot : best)));
}

/** Plays finished sales again on a fresh match, checking each one could have happened. */
export function replaySales(match: BidMatch, sales: Pick<BidSale, 'songId' | 'holder' | 'price' | 'slot'>[]): BidMatch | null {
  let now = match;
  for (const sale of sales) {
    const up = nominate(now, sale.songId);
    const seat = now.seats[sale.holder];
    if (!up.lot || !seat || !Number.isInteger(sale.price) || sale.price < up.lot.price || sale.price > maxBid(seat)) return null;
    if (sale.price === up.lot.price && sale.holder !== up.lot.holder) return null;
    now = place({ ...up, lot: null, placing: { ...up.lot, holder: sale.holder, price: sale.price } }, sale.slot);
    if (now.placing) return null;
  }
  return now;
}

/** What a song would sell in this seat's best open slot, and whether it belongs in one of them. */
export function worthTo(seat: BidSeat, song: ArtistSong): { sales: number; suits: boolean } {
  const open = openSlots(seat);
  return { sales: Math.max(0, ...open.map((slot) => songSales(song, slot))), suits: open.some((slot) => suits(song, slot)) };
}

/* ---------- The result ---------- */

export interface BidStanding {
  seat: number;
  name: string;
  units: number;
  place: number;
}

export function standings(match: BidMatch): BidStanding[] {
  const list = match.seats.map((seat, index) => ({ seat: index, name: seat.name, units: albumSales(seat) }));
  return list
    .map((entry) => ({ ...entry, place: 1 + list.filter((other) => other.units > entry.units).length }))
    .sort((a, b) => a.place - b.place || a.seat - b.seat);
}

/** The sale that got the most for its money, and the one that got the least. */
export function talkingPoints(match: BidMatch): { steal: BidSale; overpay: BidSale | null } | null {
  if (match.sales.length === 0) return null;
  const worth = (sale: BidSale) => songSales(songOf(match, sale.songId), sale.slot) / sale.price;
  const ranked = [...match.sales].sort((a, b) => worth(b) - worth(a));
  const last = [...ranked].reverse().find((sale) => sale.price >= 5) ?? null;
  return { steal: ranked[0], overpay: last };
}
