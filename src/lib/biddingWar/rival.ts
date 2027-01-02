/**
 * How the computer bids. It hears the song too. For the first seconds it
 * doesn't know what is playing, so it stays out or throws in a dollar. Once it
 * recognises the song it makes up its mind: what is this worth to me, with the
 * money and the spots I have left? A quicker ear than its own gets songs cheap.
 */
import type { ArtistSong } from '../artistMode/types.ts';
import { SONG_CLIPS } from '../realMedia.ts';
import { BUDGET, SPOTS, bid, current, dropsLeft, hammer, isFull, isOver, luck, maxBid, openSpots, smallest, tierOf, weight, type Match } from './rules.ts';

export type Level = 'easy' | 'normal' | 'hard';

/** The money each side starts with. The hard computer brings more, and you can see it. */
export const startingMoney = (level: Level) => [BUDGET, level === 'hard' ? 22 : BUDGET];

interface Ear {
  /** Seconds before it knows the song: the best and the worst it does. */
  hears: [number, number];
  /** How far its idea of a price can be off, each way. */
  taste: number;
  /** How strongly it saves its money for the big songs. */
  focus: number;
  /** How much it holds back for the songs still to come. It won't win them all, so less than all of it. */
  saves: number;
  /** The most it follows a bid of yours on a song it hasn't placed: you look like you know something. */
  follows: number;
}

const EARS: Record<Level, Ear> = {
  easy: { hears: [3.6, 11], taste: 0.5, focus: 0.7, saves: 0.7, follows: 5 },
  normal: { hears: [2.8, 10], taste: 0.4, focus: 0.9, saves: 0.5, follows: 5 },
  hard: { hears: [2.2, 9], taste: 0.25, focus: 0.95, saves: 0.5, follows: 6 },
};

/** With no clip to hear, the computer reads the letters as they turn over, like you do. */
const READS: Record<Level, [number, number]> = { easy: [3.4, 8.6], normal: [3.1, 7.4], hard: [2.6, 5.6] };

/** Seconds into the song when the computer knows what it is. Famous songs come quicker. */
export function hearsAt(match: Match, song: ArtistSong, level: Level, clips = SONG_CLIPS): number {
  const [fast, slow] = clips ? EARS[level].hears : READS[level];
  return fast + (slow - fast) * (0.6 * luck(match, `ear::${song.id}`) + 0.4 * (1 - song.fame / 100));
}

/**
 * What it pays for a song it hasn't placed yet. By itself, sometimes a hopeful
 * dollar or two. When you have bid, it often follows you up a few dollars, so
 * tapping everything blind gets expensive. You can also use that against it.
 */
export function hunch(match: Match, index: number, song: ArtistSong, level: Level, following: boolean): number {
  const mood = luck(match, `hunch::${song.id}`);
  const guess = following ? Math.floor(luck(match, `follow::${song.id}`) * (EARS[level].follows + 1)) : mood < 0.25 ? 2 : mood < 0.5 ? 1 : 0;
  return Math.min(guess, maxBid(match.seats[index]));
}

/** What an average song of each size pulls, next to what a record-breaking album needs from each of its five. */
const TYPICAL = { smash: 1.25, hit: 0.78, deep: 0.35, gold: 2 };
/** How much of the gold record it saves for. It may not win it. */
const GOLD_PULL = 1;
/** About how many of the songs in a match are smashes and hits. Anyone who has played a few knows this. */
const MIX = { smash: 0.42, hit: 0.33 };

/** How much a song adds to an album: all of it to an open spot past a dollar song's worth, or what it beats the smallest by. */
function gain(match: Match, index: number, size: number): number {
  const seat = match.seats[index];
  const bar = match.record.units / (match.perPoint * SPOTS);
  const floor = isFull(seat) ? weight(match, smallest(match, seat)!.song) / bar : TYPICAL.deep;
  return Math.max(0, size - floor);
}

/**
 * The most it pays for a song it knows. The same every time it is asked. It
 * spreads its money over the good songs it expects, without knowing what comes
 * next: a song is worth the share of its money that matches the share of the
 * gain still to be had. So it keeps some back, and puts it all in at the end.
 */
export function limitFor(match: Match, index: number, song: ArtistSong, level: Level): number {
  const seat = match.seats[index];
  const { taste, focus, saves } = EARS[level];
  const bar = match.record.units / (match.perPoint * SPOTS);
  const now = gain(match, index, weight(match, song) / bar) ** focus;
  const after = dropsLeft(match) - 1;
  const seen = (tier: 'smash' | 'hit') => match.sales.filter((_, at) => tierOf(match, match.drops[at]) === tier).length + (tierOf(match, song) === tier ? 1 : 0);
  const coming = (tier: 'smash' | 'hit') => Math.min(after, Math.max(after * 0.15, match.drops.length * MIX[tier] - seen(tier)));
  const goldAhead = match.gold !== null && match.gold > match.sales.length ? gain(match, index, TYPICAL.gold) ** focus * GOLD_PULL : 0;
  const later = goldAhead + coming('smash') * gain(match, index, TYPICAL.smash) ** focus + coming('hit') * gain(match, index, TYPICAL.hit) ** focus;
  const spare = seat.cash - openSpots(seat);
  let value = now > 0 ? 1 + ((spare * now) / (now + later * saves)) * (1 + (luck(match, `limit::${song.id}`) * 2 - 1) * taste) : 0;
  // Fewer songs left than it can be choosy about.
  if (!isFull(seat) && dropsLeft(match) - openSpots(seat) <= 1) value = Math.max(value, 2);
  return Math.max(0, Math.min(maxBid(seat), Math.round(value)));
}

/** Seconds it takes to answer a bid. It slows down as the price nears its limit, which is a tell. */
export function thinkingTime(price: number, limit: number, random: () => number): number {
  const strain = limit > 0 ? Math.min(1, price / limit) : 1;
  return 0.5 + random() * 0.45 + strain ** 2 * 0.9;
}

/** You have nothing left to bid and it does: it takes every song that makes its album better, a dollar each. */
export function finishAlone(match: Match, index: number): Match {
  let now = match;
  while (!isOver(now)) {
    const song = current(now)!;
    const seat = now.seats[index];
    const left = now.drops.slice(now.sales.length);
    const better = left.filter((other) => weight(now, other) > weight(now, song)).length;
    const wants = isFull(seat) ? weight(now, song) > weight(now, smallest(now, seat)!.song) : better < openSpots(seat);
    now = hammer(wants ? bid(now, index, false) : now);
  }
  return now;
}
