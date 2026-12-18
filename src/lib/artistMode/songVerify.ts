/**
 * Browser side of the unsure-song check (see songCheck.ts). Asks Apple's and
 * Deezer's public search, keeps each answer on this device, and never asks
 * about a song twice once a store has answered.
 */
import { jsonp } from '../previewLookup.ts';
import { judgeSongCheck, type SongCheckVerdict, type StoreTrack } from './songCheck.ts';
import type { ArtistSong } from './types.ts';

const STORAGE_KEY = 'fw-artist-song-check-v1';

function readCache(): Record<string, SongCheckVerdict> {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, SongCheckVerdict>) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function writeCache(cache: Record<string, SongCheckVerdict>) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(cache));
  } catch {
    // Private mode or full storage: the check simply runs again next time.
  }
}

/** Song ids this device already knows no store can find. */
export function knownMissing(): Set<string> {
  return new Set(Object.entries(readCache()).flatMap(([id, verdict]) => (verdict === 'missing' ? [id] : [])));
}

async function appleTracks(song: ArtistSong): Promise<StoreTrack[] | null> {
  const term = `${song.title} ${song.artist}`.slice(0, 100);
  const data = await jsonp<{ results?: { trackName?: string; artistName?: string }[] }>(
    (callback) => `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=25&country=US&callback=${callback}`,
  );
  if (!data || !Array.isArray(data.results)) return null;
  return data.results.map((track) => ({ title: track.trackName, artist: track.artistName }));
}

async function deezerTracks(song: ArtistSong): Promise<StoreTrack[] | null> {
  const query = `artist:"${song.artist}" track:"${song.title.replace(/"/g, '')}"`.slice(0, 120);
  const data = await jsonp<{ data?: { title?: string; artist?: { name?: string } }[] }>(
    (callback) => `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=10&output=jsonp&callback=${callback}`,
  );
  if (!data || !Array.isArray(data.data)) return null;
  return data.data.map((track) => ({ title: track.title, artist: track.artist?.name }));
}

export async function checkSong(song: ArtistSong): Promise<SongCheckVerdict> {
  const apple = await appleTracks(song);
  // Apple alone can say "found"; "missing" needs Deezer's answer too.
  if (judgeSongCheck(song.title, song.artist, apple, null) === 'found') return 'found';
  return judgeSongCheck(song.title, song.artist, apple, await deezerTracks(song));
}

/**
 * Checks the unsure songs this device hasn't settled yet, two at a time.
 * Stops early when `isCancelled` says so. Resolves with every missing id known.
 */
export async function checkUnsureSongs(songs: ArtistSong[], isCancelled: () => boolean = () => false): Promise<Set<string>> {
  const cache = readCache();
  const queue = songs.filter((song) => song.unsure && (cache[song.id] === undefined || cache[song.id] === 'unknown'));
  const worker = async () => {
    while (queue.length > 0 && !isCancelled()) {
      const song = queue.shift()!;
      const verdict = await checkSong(song);
      if (verdict !== 'unknown') {
        cache[song.id] = verdict;
        writeCache(cache);
      }
    }
  };
  await Promise.all([worker(), worker()]);
  return knownMissing();
}
