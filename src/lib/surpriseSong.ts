import { SONG_LIBRARY, songsInTheme, songsNearTheme } from '../data/songs.ts';
import { categoryPool } from './firstWeek/categories.ts';
import { getSlotAffinity } from './candidateSelector.ts';
import { putOnSale } from './budgetEngine.ts';
import { createSeededRandom } from './seededRandom.ts';
import type { ChallengeTheme, SlotId, Song } from '../types/draft.ts';

export interface SurpriseRequest {
  slotId: SlotId;
  theme?: ChallengeTheme;
  seed: string;
  /** Songs on either album or already on the table. */
  takenSongIds: string[];
  draftedArtists: string[];
  /** Budget mode: the most this pick can cost. A dearer song comes on sale. */
  maxPrice?: number;
}

/** One song from outside the table that suits the round, or null when nothing fits. */
export function drawSurpriseSong({ slotId, theme, seed, takenSongIds, draftedArtists, maxPrice }: SurpriseRequest): Song | null {
  const themed = theme && theme !== 'standard' ? categoryPool(theme, SONG_LIBRARY) ?? songsInTheme(SONG_LIBRARY, theme) : SONG_LIBRARY;
  const taken = new Set(takenSongIds);
  const artists = new Set(draftedArtists.map((artist) => artist.trim()));
  const open = (songs: Song[]) => songs.filter((song) => !taken.has(song.id));
  const fits = (songs: Song[]) => songs.filter((song) => song.slots.includes(slotId) || getSlotAffinity(song, slotId) >= 65);
  const newArtist = (songs: Song[]) => songs.filter((song) => !artists.has(song.artist.trim()));

  const inTheme = open(themed);
  const pool = [newArtist(fits(inTheme)), fits(inTheme), inTheme, open(songsNearTheme(SONG_LIBRARY, theme))].find((songs) => songs.length > 0);
  if (!pool) return null;
  const song = pool[Math.floor(createSeededRandom(seed)() * pool.length)];
  return maxPrice === undefined ? song : putOnSale(song, maxPrice);
}
