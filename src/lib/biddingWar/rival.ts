/**
 * How the computer bids. It hears the song too. For the first seconds it
 * doesn't know what is playing, so it stays out or throws in a dollar. Once it
 * recognises the song it makes up its mind: what is this worth to me, with the
 * money and the spots I have left? A quicker ear than its own gets songs cheap.
 */
import type { ArtistSong } from '../artistMode/types.ts';
import { BUDGET, bid, current, dropsLeft, hammer, isFull, isOver, luck, maxBid, openSpots, pull, type Match } from './rules.ts';

export type Level = 'easy' | 'normal' | 'hard';

/** The money each side starts with. The hard computer brings more, and you can see it. */
export const startingMoney = (level: Level) => [BUDGET, level === 'hard' ? 26 : BUDGET];

interface Ear {
  /** Seconds before it knows the song: the best and the worst it does. */
  hears: [number, number];
  /** How far its idea of a price can be off, each way. */
  taste: number;
  /** How strongly it saves its money for the big songs. */
  focus: number;
}

const EARS: Record<Level, Ear> = {
  easy: { hears: [4, 7], taste: 0.5, focus: 1.5 },
  normal: { hears: [2.2, 4.4], taste: 0.25, focus: 2.2 },
  hard: { hears: [0.7, 2], taste: 0.05, focus: 2.4 },
};

/** Seconds into the song when the computer knows what it is. Famous songs come quicker. */
export function hearsAt(match: Match, song: ArtistSong, level: Level): number {
  const [fast, slow] = EARS[level].hears;
  return fast + (slow - fast) * (0.6 * luck(match, `ear::${song.id}`) + 0.4 * (1 - song.fame / 100));
}

/** What it pays for a song it hasn't placed yet: sometimes a hopeful dollar or two, so tapping everything blind doesn't go free. */
export function hunch(match: Match, song: ArtistSong): number {
  const mood = luck(match, `hunch::${song.id}`);
  return mood < 0.25 ? 2 : mood < 0.5 ? 1 : 0;
}

/** The most it pays for a song it knows. The same every time it is asked. */
export function limitFor(match: Match, index: number, song: ArtistSong, level: Level): number {
  const seat = match.seats[index];
  if (isFull(seat)) return 0;
  const { taste, focus } = EARS[level];
  const typical = match.drops.reduce((sum, drop) => sum + pull(drop), 0) / match.drops.length;
  const open = openSpots(seat);
  const share = seat.cash / open;
  let value = share * (pull(song) / typical) ** focus * 0.9 * (1 + (luck(match, `limit::${song.id}`) * 2 - 1) * taste);
  // Fewer songs left than it can be choosy about.
  const slack = dropsLeft(match) - open;
  if (slack <= 1) value = Math.max(value, 2);
  // Money left over is worth nothing, so its last spot gets most of it.
  if (open === 1 && pull(song) > typical * 0.9) value = Math.max(value, seat.cash * 0.75);
  return Math.max(0, Math.min(maxBid(seat), Math.round(value)));
}

/** Seconds it takes to answer a bid. It slows down as the price nears its limit, which is a tell. */
export function thinkingTime(price: number, limit: number, random: () => number): number {
  const strain = limit > 0 ? Math.min(1, price / limit) : 1;
  return 0.5 + random() * 0.45 + strain ** 2 * 0.9;
}

/** You are done and it isn't: it takes the best of what is left, a dollar each. */
export function finishAlone(match: Match, index: number): Match {
  let now = match;
  while (!isOver(now)) {
    const song = current(now)!;
    const left = now.drops.slice(now.sales.length);
    const better = left.filter((other) => pull(other) > pull(song)).length;
    now = hammer(better < openSpots(now.seats[index]) ? bid(now, index, false) : now);
  }
  return now;
}
