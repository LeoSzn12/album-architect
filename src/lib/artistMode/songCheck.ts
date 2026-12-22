/**
 * Which songs a match is played with. Songs we couldn't confirm are never
 * dealt. Every device plays the same board: the game used to look unsure songs
 * up in Apple's and Deezer's search first, which could drop real hits, gave
 * players different daily hands, and spent the lookups that covers need.
 */
import type { ArtistCatalog } from './types.ts';

/** Fewest songs a slot keeps, so leaving songs out can never empty a slot. */
export const MIN_SONGS_PER_SLOT = 4;

function hideSongs(catalog: ArtistCatalog, indexes: number[]): ArtistCatalog {
  const perSlot = new Map<string, number>();
  for (const song of catalog.songs) for (const role of song.roles) perSlot.set(role, (perSlot.get(role) ?? 0) + 1);
  const kept: number[] = [];
  for (const index of [...new Set(indexes)].sort((a, b) => a - b)) {
    const song = catalog.songs[index];
    if (!song?.unsure || song.roles.some((role) => (perSlot.get(role) ?? 0) <= MIN_SONGS_PER_SLOT)) continue;
    for (const role of song.roles) perSlot.set(role, perSlot.get(role)! - 1);
    kept.push(index);
  }
  if (kept.length === 0) return catalog;
  const drop = new Set(kept);
  return { ...catalog, songs: catalog.songs.filter((_, index) => !drop.has(index)), hidden: kept };
}

/** The board a new match is played on: the catalog without withheld songs. */
export function playableCatalog(catalog: ArtistCatalog): ArtistCatalog {
  return hideSongs(
    catalog,
    catalog.songs.flatMap((song, index) => (song.withheld ? [index] : [])),
  );
}

/**
 * Rebuilds the board a friend challenge was played on. Returns null when the
 * positions don't name songs that may be left out, or when leaving them out
 * would break the rules above.
 */
export function catalogWithHidden(catalog: ArtistCatalog, indexes: number[] | undefined): ArtistCatalog | null {
  if (!indexes || indexes.length === 0) return catalog;
  const result = hideSongs(catalog, indexes);
  const expected = [...new Set(indexes)].sort((a, b) => a - b);
  const got = result.hidden ?? [];
  if (got.length !== expected.length || got.some((value, i) => value !== expected[i])) return null;
  return result;
}
