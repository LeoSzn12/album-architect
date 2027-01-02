import type { ArtistRoleId, ArtistSong } from './types.ts';

export interface ArtistRole {
  id: ArtistRoleId;
  name: string;
  /** Energy this role wants, 0-100. */
  targetEnergy: number;
}

/** Round order. Every artist uses the same 7 roles so scores compare. */
export const ARTIST_ROLES: ArtistRole[] = [
  { id: 'intro', name: 'Intro', targetEnergy: 65 },
  { id: 'lead', name: 'Lead single', targetEnergy: 80 },
  { id: 'banger', name: 'Banger', targetEnergy: 88 },
  { id: 'feature', name: 'Feature', targetEnergy: 72 },
  { id: 'slow', name: 'Slow / R&B', targetEnergy: 45 },
  { id: 'deep', name: 'Deep cut', targetEnergy: 62 },
  { id: 'outro', name: 'Outro', targetEnergy: 55 },
];

export const ARTIST_BUDGET = 22;

/** Songs dealt to you each round. You pick from these, or pay to change them. */
export const HAND_SIZE = 12;
/** Songs dealt to the computer. Fewer than you get, so more choice for you doesn't make it stronger. */
export const CPU_HAND_SIZE = 8;
/** Redeal this round's hand. Comes out of the same $22 as the songs. */
export const RESHUFFLE_FEE = 3;
/** Once per draft: pick any song still on the board, for this fee plus the song's price. */
export const WILDCARD_FEE = 6;

/** Each round opens with one song from your hand, played with its name hidden. Grab it by ear and it costs this, hit or not. */
export const EAR_PRICE = 1;

/** What a pick cost beyond the song's own price: reshuffles and the Wildcard, and what an ear pick saved. */
export function pickFees(pick: { song: ArtistSong; reshuffles?: number; wildcard?: boolean; byEar?: boolean }): number {
  return (pick.reshuffles ?? 0) * RESHUFFLE_FEE + (pick.wildcard ? WILDCARD_FEE : 0) + (pick.byEar ? EAR_PRICE - songPrice(pick.song) : 0);
}

/** Everything spent on an album: songs plus fees. */
export function totalSpent(picks: { song: ArtistSong; reshuffles?: number; wildcard?: boolean; byEar?: boolean }[]): number {
  return picks.reduce((sum, pick) => sum + songPrice(pick.song) + pickFees(pick), 0);
}

export function roleById(id: ArtistRoleId): ArtistRole {
  return ARTIST_ROLES.find((role) => role.id === id) ?? ARTIST_ROLES[0];
}

/** $1 to $5 by fame, like a draft's salary cap: you can afford about 3 big hits. */
export function songPrice(song: ArtistSong): number {
  if (song.fame >= 90) return 5;
  if (song.fame >= 80) return 4;
  if (song.fame >= 65) return 3;
  if (song.fame >= 50) return 2;
  return 1;
}

export function isDeepCut(song: ArtistSong): boolean {
  return song.fame <= 60 && song.acclaim >= 85;
}

/**
 * How well a song fits a role, 0 to 10. Kept hidden from the player until
 * after the pick, so the game never hands over the answer.
 */
export function roleFit(song: ArtistSong, roleId: ArtistRoleId): number {
  const role = roleById(roleId);
  let fit = song.roles.includes(roleId) ? 7 : 2;
  fit -= Math.min(3, Math.abs(song.energy - role.targetEnergy) * 0.06);
  if (roleId === 'intro' && song.isAlbumOpener) fit += 1.5;
  if (roleId === 'outro' && song.isAlbumCloser) fit += 1.5;
  if (roleId === 'lead' && song.isSingle) fit += 1;
  if (roleId === 'feature') fit += song.features.length > 0 ? 0.5 : -3;
  if (roleId === 'deep' && isDeepCut(song)) fit += 1;
  return Math.max(0, Math.min(10, fit));
}

/**
 * Most money a pick can cost and still leave enough for every round after it.
 * With the songs still on the board, it plans for the worst case: the other
 * side takes the cheapest songs first, so you can still fill every slot.
 * That way nobody ever runs out of songs they can pay for.
 */
export function maxAffordable(budgetLeft: number, roundsLeftAfterThis: number, available?: ArtistSong[], others = 1): number {
  if (!available || roundsLeftAfterThis === 0) return budgetLeft - roundsLeftAfterThis;
  const prices = available.map(songPrice).sort((a, b) => a - b);
  // Skip this pick and the others' picks still to come, then price the slots you still need.
  // With three or four at the table the cheap songs go faster, so more are counted as gone.
  const skip = others > 1 ? others * (roundsLeftAfterThis + 1) + 1 : roundsLeftAfterThis + 1;
  let reserve = 0;
  for (let i = 0; i < roundsLeftAfterThis; i += 1) reserve += prices[skip + i] ?? prices[prices.length - 1] ?? 1;
  return budgetLeft - Math.max(roundsLeftAfterThis, reserve);
}
