import type { ArtistSong } from './types.ts';

/**
 * Finds the right cover for a song's album. Covers used to come from a song
 * search, which sometimes picked another release of the song (a compilation
 * or a remix) or found nothing for songs where the artist is a guest on
 * someone else's album. Now the album itself is searched, by its own title
 * and by whoever owns it.
 *
 * The song lists write a guest appearance's album as "Shine (Estelle)": the
 * name in brackets is the album's own artist. Bracketed words that name an
 * edition, like "(Taylor's Version)" or "(Deluxe)", stay part of the title.
 */

const EDITION = /deluxe|version|edition|soundtrack|music from|motion picture|series|remaster|expanded|coup de/i;

export interface AlbumQuery {
  /** The album title as the stores list it. */
  title: string;
  /** Whose album it is: the guest host, or the song's own artist. */
  owner: string;
  /** True when the song's artist is a guest on someone else's album. */
  guest: boolean;
}

export function albumQuery(song: Pick<ArtistSong, 'album' | 'artist'>): AlbumQuery {
  const match = song.album.match(/^(.*\S)\s*\(([^()]+)\)\s*$/);
  if (match && !EDITION.test(match[2])) {
    return { title: match[1], owner: match[2], guest: true };
  }
  return { title: song.album, owner: song.artist, guest: false };
}

/** Lowercase letters and digits only, with "&" read as "and". */
export function normalizeName(value: string | undefined): string {
  return (value ?? '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/&/g, 'and')
    .replace(/[^a-z0-9]/g, '');
}

/** A store's album title without "- Single", "- EP" or an edition in brackets, so it can match ours. */
export function baseAlbumTitle(value: string | undefined): string {
  return normalizeName(
    (value ?? '')
      .replace(/\s+-\s+(single|ep)$/i, '')
      .replace(/\s*[([]([^)\]]*(deluxe|edition|remaster|expanded|bonus|explicit|clean|anniversary)[^)\]]*)[)\]]/gi, ''),
  );
}

function ownerMatches(storeArtist: string | undefined, query: AlbumQuery, songArtist: string): boolean {
  const store = normalizeName(storeArtist);
  if (!store) return false;
  // "Jay-Z & Kanye West", "Future & Metro Boomin": any named owner counts.
  const names = [query.owner, songArtist, ...query.owner.split(/,|&| and | x /i)].map(normalizeName).filter((name) => name.length >= 2);
  return names.some((name) => store.includes(name) || name.includes(store));
}

export interface StoreAlbum {
  title?: string;
  artist?: string;
  artworkUrl?: string;
}

/**
 * The best store album for our song, or null. The title has to match: exactly
 * first, then a store title that starts with ours (such as a deluxe edition),
 * but never the next album in a series: "Tha Carter" is not "Tha Carter IV".
 * The artist has to be the album's owner. A wrong cover is worse than the
 * album's letters, so anything less certain is left out.
 */
export function pickAlbum(albums: StoreAlbum[], song: Pick<ArtistSong, 'album' | 'artist'>): StoreAlbum | null {
  const query = albumQuery(song);
  const want = normalizeName(query.title);
  const wantBase = baseAlbumTitle(query.title);
  if (!want) return null;
  const usable = albums.filter((album) => album.artworkUrl?.startsWith('https://') && ownerMatches(album.artist, query, song.artist));
  const exact = usable.find((album) => normalizeName(album.title) === want || baseAlbumTitle(album.title) === wantBase);
  if (exact) return exact;
  return usable.find((album) => {
    const title = baseAlbumTitle(album.title);
    return wantBase.length >= 4 && title.startsWith(wantBase) && !/^(\d|[ivx]+$)/.test(title.slice(wantBase.length));
  }) ?? null;
}

export interface StoreTrackArt extends StoreAlbum {
  /** The song's own title; `title` is the release it's on. */
  track?: string;
}

const COMPILATION = /\b(hits|now that|essentials?|best of|karaoke|tribute|party|workout|playlist|made famous|collection|instrumental)\b/i;

/** Art from a song search, only for the same song by the record's own artist and never from a compilation. */
export function pickTrackArt(tracks: StoreTrackArt[], song: Pick<ArtistSong, 'album' | 'artist' | 'title'>): StoreAlbum | null {
  const query = albumQuery(song);
  const want = normalizeName(song.title);
  const plain = (value: string | undefined) => normalizeName((value ?? '').replace(/\s*[([](feat|ft|with)[^)\]]*[)\]]/gi, ''));
  return (
    tracks.find(
      (track) =>
        want.length > 0 &&
        plain(track.track) === want &&
        ownerMatches(track.artist, query, song.artist) &&
        !COMPILATION.test(track.title ?? '') &&
        track.artworkUrl?.startsWith('https://'),
    ) ?? null
  );
}

/** One cover per album and artist, whichever of the artist's songs asks first. */
export const coverKey = (song: Pick<ArtistSong, 'album' | 'artistId'>) => `${song.artistId}|${song.album.toLowerCase()}`;
