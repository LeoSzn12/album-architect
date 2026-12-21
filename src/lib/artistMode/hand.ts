/**
 * Dealt hands. Each round you see a few songs, not the whole catalog, so the
 * draft has real choices and real luck. Better-known songs come up a bit more
 * often. Every hand has at least two songs you can pay for (one if only one
 * is left), so a draft can never get stuck.
 */
import { createSeededRandom } from '../seededRandom.ts';
import { affordableSongs } from './draft.ts';
import { HAND_SIZE, maxAffordable, roleFit, songPrice } from './rules.ts';
import type { ArtistRoleId, ArtistSong } from './types.ts';

export interface DealInput {
  available: ArtistSong[];
  role: ArtistRoleId;
  budgetLeft: number;
  roundsLeftAfterThis: number;
  seed: string;
  /** Songs already dealt this round; a redeal shows new ones first. */
  avoid?: Set<string>;
}

export function dealHand({ available, role, budgetLeft, roundsLeftAfterThis, seed, avoid = new Set() }: DealInput): ArtistSong[] {
  const random = createSeededRandom(seed);
  // Weighted shuffle: a song with fame 90 comes up about twice as often as one with fame 0.
  const key = new Map(available.map((song) => [song.id, random() ** (1 / (1 + song.fame / 90))]));
  const order = (songs: ArtistSong[]) =>
    [...songs].sort((a, b) => Number(avoid.has(a.id)) - Number(avoid.has(b.id)) || key.get(b.id)! - key.get(a.id)! || a.id.localeCompare(b.id));
  const tagged = order(available.filter((song) => song.roles.includes(role)));
  const others = order(available.filter((song) => !song.roles.includes(role)));
  // Mostly songs tagged for this slot, plus one wild card from the rest.
  // After a reshuffle, songs not seen yet this round come first, even from
  // other slots, so paying for a new hand really shows new songs.
  const fresh = (songs: ArtistSong[]) => songs.filter((song) => !avoid.has(song.id));
  const seen = (songs: ArtistSong[]) => songs.filter((song) => avoid.has(song.id));
  const hand = fresh(tagged).slice(0, HAND_SIZE - 1);
  for (const song of [...fresh(others), ...fresh(tagged), ...seen(tagged), ...seen(others)]) {
    if (hand.length >= HAND_SIZE) break;
    if (!hand.includes(song)) hand.push(song);
  }
  const payable = affordableSongs(available, budgetLeft, roundsLeftAfterThis);
  const payableIds = new Set(payable.map((song) => song.id));
  const need = Math.min(2, payable.length);
  const spare = [...payable]
    .filter((song) => !hand.includes(song))
    .sort((a, b) => Number(avoid.has(a.id)) - Number(avoid.has(b.id)) || roleFit(b, role) - roleFit(a, role) || key.get(b.id)! - key.get(a.id)!);
  while (hand.filter((song) => payableIds.has(song.id)).length < need && spare.length > 0) {
    const swap = hand.findLastIndex((song) => !payableIds.has(song.id));
    const song = spare.shift()!;
    if (swap >= 0) hand[swap] = song;
    else hand.push(song);
  }
  return hand;
}

/** True when paying `fee` now still leaves enough to fill this slot and every later one. */
export function canStillFinish(available: ArtistSong[], budgetLeft: number, roundsLeftAfterThis: number, fee: number): boolean {
  if (available.length === 0) return false;
  const cheapest = Math.min(...available.map(songPrice));
  return maxAffordable(budgetLeft - fee, roundsLeftAfterThis, available) >= cheapest;
}

/**
 * True when a paid redeal can show a whole new hand: enough songs not dealt
 * yet this round, and at least two of them (or one, if only one is left) the
 * player can still pay for after the fee. Otherwise the redeal isn't offered,
 * so paying for a new hand never brings back songs already seen.
 */
export function hasFreshHand(available: ArtistSong[], seen: Set<string>, budgetLeft: number, roundsLeftAfterThis: number, fee: number): boolean {
  const fresh = available.filter((song) => !seen.has(song.id));
  if (fresh.length < HAND_SIZE) return false;
  const payable = affordableSongs(available, budgetLeft - fee, roundsLeftAfterThis);
  const freshIds = new Set(fresh.map((song) => song.id));
  return payable.filter((song) => freshIds.has(song.id)).length >= Math.min(2, payable.length);
}
