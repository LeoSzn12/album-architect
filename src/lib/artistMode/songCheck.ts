/**
 * Safety net for songs written from memory. Songs marked unsure are checked
 * against Apple's and Deezer's public search in the player's own browser, the
 * same way the game already looks up preview clips. A song both stores answer
 * for and neither can find is left out of the match. A failed or slow lookup
 * proves nothing, so the song stays.
 */
import type { ArtistCatalog, ArtistSong } from './types.ts';

export type SongCheckVerdict = 'found' | 'missing' | 'unknown';

/** Fewest songs a slot keeps, so hiding songs can never empty a slot. */
export const MIN_SONGS_PER_SLOT = 4;

function normalizeTitle(value: string): string {
  return value
    .toLowerCase()
    .replace(/\(.*?\)|\[.*?\]/g, ' ')
    .replace(/\s-\s.*$/, ' ')
    .replace(/\b(feat|ft|featuring)\b.*$/, ' ')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');
}

function normalizeArtist(value?: string): string {
  return (value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

export function titleMatches(candidate: string | undefined, title: string): boolean {
  const c = normalizeTitle(candidate || '');
  const t = normalizeTitle(title);
  if (!c || !t) return false;
  return c === t || (t.length >= 4 && (c.includes(t) || t.includes(c)));
}

export function artistMatches(candidate: string | undefined, artist: string): boolean {
  const c = normalizeArtist(candidate);
  const t = normalizeArtist(artist);
  return Boolean(c && t && (c.includes(t) || t.includes(c)));
}

export interface StoreTrack {
  title?: string;
  artist?: string;
}

/**
 * `null` means that store didn't answer. A song is missing only when both
 * stores answered and neither listed it.
 */
export function judgeSongCheck(title: string, artist: string, apple: StoreTrack[] | null, deezer: StoreTrack[] | null): SongCheckVerdict {
  const found = (tracks: StoreTrack[] | null) => (tracks ?? []).some((track) => titleMatches(track.title, title) && artistMatches(track.artist, artist));
  if (found(apple) || found(deezer)) return 'found';
  return apple !== null && deezer !== null ? 'missing' : 'unknown';
}

/**
 * The catalog without unsure songs that no store could find. Songs that
 * aren't marked unsure are never hidden, and a slot never drops below
 * MIN_SONGS_PER_SLOT songs.
 */
export function withoutMissingSongs(catalog: ArtistCatalog, missingIds: Iterable<string>): ArtistCatalog {
  const missing = new Set(missingIds);
  const hidden = catalog.songs.flatMap((song, index) => (song.unsure && missing.has(song.id) ? [index] : []));
  return hideSongs(catalog, hidden);
}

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

/**
 * Rebuilds the board a friend challenge was played on. Returns null when the
 * positions don't name unsure songs in this catalog, or when hiding them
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

export function unsureSongs(catalog: ArtistCatalog): ArtistSong[] {
  return catalog.songs.filter((song) => song.unsure);
}
