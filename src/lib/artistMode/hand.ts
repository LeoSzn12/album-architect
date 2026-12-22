/**
 * Dealt hands. Each round you see a few songs, not the whole catalog, so the
 * draft has real choices and real luck. Better-known songs come up a bit more
 * often. Every hand has at least two songs you can pay for (one if only one
 * is left), so a draft can never get stuck.
 */
import { createSeededRandom } from '../seededRandom.ts';
import { affordableSongs } from './draft.ts';
import { HAND_SIZE, maxAffordable, roleById, roleFit, songPrice } from './rules.ts';
import type { ArtistRoleId, ArtistSong } from './types.ts';

export interface DealInput {
  available: ArtistSong[];
  role: ArtistRoleId;
  budgetLeft: number;
  roundsLeftAfterThis: number;
  seed: string;
  /** Songs already dealt this round; a redeal shows new ones first. */
  avoid?: Set<string>;
  /** Songs in the hand. The computer is dealt fewer than the player. */
  size?: number;
  /** How many others are drafting from the same songs (1 unless the phone is passed around). */
  others?: number;
}

/** At least this many unseen songs for the slot before a paid redeal is offered. */
export const MIN_FRESH_FOR_SLOT = 2;

/**
 * How many of a hand's songs suit the slot. Small slots (an artist has 6 to 12
 * intros) keep some back, so the first round isn't the same hand every game
 * and a redeal still has new ones to show.
 */
export function slotShare(taggedLeft: number, size = HAND_SIZE): number {
  return Math.min(size - 1, taggedLeft, Math.max(4, Math.ceil(taggedLeft * 0.6)));
}

export function dealHand({ available, role, budgetLeft, roundsLeftAfterThis, seed, avoid = new Set(), size = HAND_SIZE, others: rivals = 1 }: DealInput): ArtistSong[] {
  const target = roleById(role).targetEnergy;
  // Weighted shuffle: a song with fame 90 comes up about twice as often as one with fame 0.
  // Each song's roll comes from its own id, so one song more or less on the board
  // never changes the rest of the hand.
  const key = new Map<string, number>();
  const nearKey = new Map<string, number>();
  for (const song of available) {
    const roll = createSeededRandom(`${seed}::${song.id}`)();
    key.set(song.id, roll ** (1 / (1 + song.fame / 90)));
    // Songs from other slots: ones close to this slot's energy come up more often.
    const near = 1 + 3 * Math.max(0, 1 - Math.abs(song.energy - target) / 30);
    nearKey.set(song.id, roll ** (1 / ((1 + song.fame / 90) * near)));
  }
  const order = (songs: ArtistSong[], by: Map<string, number>) => [...songs].sort((a, b) => by.get(b.id)! - by.get(a.id)! || (a.id < b.id ? -1 : 1));
  const tagged = order(available.filter((song) => song.roles.includes(role)), key);
  const others = order(available.filter((song) => !song.roles.includes(role)), nearKey);
  // Songs tagged for this slot (see slotShare), then the closest of the rest.
  // After a reshuffle, songs not seen yet this round come first, even from
  // other slots, so paying for a new hand really shows new songs.
  const fresh = (songs: ArtistSong[]) => songs.filter((song) => !avoid.has(song.id));
  const seen = (songs: ArtistSong[]) => songs.filter((song) => avoid.has(song.id));
  const hand = fresh(tagged).slice(0, slotShare(fresh(tagged).length, size));
  for (const song of [...fresh(others), ...fresh(tagged), ...seen(tagged), ...seen(others)]) {
    if (hand.length >= size) break;
    if (!hand.includes(song)) hand.push(song);
  }
  const payable = affordableSongs(available, budgetLeft, roundsLeftAfterThis, rivals);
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
export function canStillFinish(available: ArtistSong[], budgetLeft: number, roundsLeftAfterThis: number, fee: number, others = 1): boolean {
  if (available.length === 0) return false;
  const cheapest = Math.min(...available.map(songPrice));
  return maxAffordable(budgetLeft - fee, roundsLeftAfterThis, available, others) >= cheapest;
}

/**
 * True when a paid redeal can show a whole new hand: enough songs not dealt
 * yet this round, some of them for this slot, and at least two (or one, if
 * only one is left) the player can still pay for after the fee. Otherwise the
 * redeal isn't offered, so nobody pays for songs they've seen or a hand with
 * nothing for the slot.
 */
export function hasFreshHand(
  available: ArtistSong[],
  seen: Set<string>,
  role: ArtistRoleId,
  budgetLeft: number,
  roundsLeftAfterThis: number,
  fee: number,
  others = 1,
): boolean {
  const fresh = available.filter((song) => !seen.has(song.id));
  if (fresh.length < HAND_SIZE) return false;
  if (fresh.filter((song) => song.roles.includes(role)).length < MIN_FRESH_FOR_SLOT) return false;
  const payable = affordableSongs(available, budgetLeft - fee, roundsLeftAfterThis, others);
  const freshIds = new Set(fresh.map((song) => song.id));
  return payable.filter((song) => freshIds.has(song.id)).length >= Math.min(2, payable.length);
}
