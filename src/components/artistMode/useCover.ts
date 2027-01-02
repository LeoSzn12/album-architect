'use client';

import { useEffect, useState } from 'react';
import { albumQuery, coverKey, pickAlbum, pickTrackArt, type StoreAlbum, type StoreTrackArt } from '@/lib/artistMode/albumCover';
import type { ArtistSong } from '@/lib/artistMode/types';
import { coverSrc } from '@/lib/coverArt';
import { jsonp } from '@/lib/previewLookup';
import { REAL_COVERS } from '@/lib/realMedia';

/**
 * Album covers for artist mode song cards. Songs from one album share one
 * cover. Each album is searched as an album, by its title and its owner
 * (Apple first, then Deezer), so a song never borrows a compilation's cover,
 * and a guest verse shows the host's album. Covers found are kept on this
 * device. A few lookups run at a time, and a song that left the screen gives up
 * its place in line, so the hand you're looking at always comes first.
 */
const covers = new Map<string, string | null>();
const waiting = new Map<string, Promise<string | null>>();
const misses = new Map<string, number>();
const queue: { key: string; run: () => void; drop: () => void }[] = [];
/** How many cards on screen want each cover right now. */
const wanted = new Map<string, number>();
const MAX_AT_ONCE = 3;
let running = 0;

const albumKey = coverKey;
const STORAGE_KEY = 'fw-artist-covers-v1';

function saved(): Record<string, string> {
  try {
    const raw = typeof localStorage === 'undefined' ? null : localStorage.getItem(STORAGE_KEY);
    const parsed = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function save(key: string, url: string) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ ...saved(), [key]: url }));
  } catch {
    // Private mode or full storage: the cover is simply looked up again next visit.
  }
}

/** What a cover lookup needs to know about a song, from artist mode or the album draft. */
export type CoverSong = Pick<ArtistSong, 'title' | 'artist' | 'artistId' | 'album'>;

let loaded = false;

/** Covers found on earlier visits, read the first time a cover is needed rather than while the page is built. */
function loadSaved() {
  if (loaded) return;
  loaded = true;
  for (const [key, url] of Object.entries(saved())) {
    if (typeof url === 'string' && url.startsWith('https://') && !covers.has(key)) covers.set(key, url);
  }
}

async function appleAlbums(song: CoverSong): Promise<StoreAlbum[]> {
  const { title, owner } = albumQuery(song);
  const term = `${title} ${owner}`.slice(0, 100);
  const data = await jsonp<{ results?: { collectionName?: string; artistName?: string; artworkUrl100?: string }[] }>(
    (callback) => `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=album&limit=15&country=US&callback=${callback}`,
  );
  return (Array.isArray(data?.results) ? data.results : []).map((album) => ({
    title: album.collectionName,
    artist: album.artistName,
    artworkUrl: album.artworkUrl100?.replace('100x100', '600x600'),
  }));
}

async function deezerAlbums(song: CoverSong): Promise<StoreAlbum[]> {
  const { title, owner } = albumQuery(song);
  const query = `artist:"${owner.replace(/"/g, '')}" album:"${title.replace(/"/g, '')}"`.slice(0, 120);
  const data = await jsonp<{ data?: { title?: string; artist?: { name?: string }; cover_xl?: string }[] }>(
    (callback) => `https://api.deezer.com/search/album?q=${encodeURIComponent(query)}&limit=10&output=jsonp&callback=${callback}`,
  );
  return (Array.isArray(data?.data) ? data.data : []).map((album) => ({ title: album.title, artist: album.artist?.name, artworkUrl: album.cover_xl }));
}

/** Last resort for guest verses: the song itself, by the artist whose record it is. */
async function appleTrackArt(song: CoverSong): Promise<StoreTrackArt[]> {
  const term = `${song.title} ${albumQuery(song).owner}`.slice(0, 100);
  const data = await jsonp<{ results?: { trackName?: string; artistName?: string; collectionName?: string; artworkUrl100?: string }[] }>(
    (callback) => `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=10&country=US&callback=${callback}`,
  );
  return (Array.isArray(data?.results) ? data.results : []).map((track) => ({
    track: track.trackName,
    title: track.collectionName,
    artist: track.artistName,
    artworkUrl: track.artworkUrl100?.replace('100x100', '600x600'),
  }));
}

async function findCover(song: CoverSong): Promise<string | null> {
  const apple = pickAlbum(await appleAlbums(song), song);
  const found =
    apple ?? pickAlbum(await deezerAlbums(song), song) ?? (albumQuery(song).guest ? pickTrackArt(await appleTrackArt(song), song) : null);
  return found?.artworkUrl ? coverSrc(found.artworkUrl) : null;
}

function runNext() {
  if (running >= MAX_AT_ONCE) return;
  let next = queue.shift();
  while (next && !wanted.get(next.key)) {
    next.drop();
    next = queue.shift();
  }
  if (!next) return;
  running += 1;
  next.run();
}

function fetchCover(song: CoverSong): Promise<string | null> {
  if (!REAL_COVERS) return Promise.resolve(null);
  loadSaved();
  const key = albumKey(song);
  const known = covers.get(key);
  if (known !== undefined) return Promise.resolve(known);
  const pending = waiting.get(key);
  if (pending) return pending;
  const promise = new Promise<string | null>((resolve) => {
    const run = () => {
      findCover(song)
        .catch(() => null)
        .then((url) => {
          // A miss can be a timeout, so an album gets one more try before it shows its letters for good.
          if (url) {
            covers.set(key, url);
            save(key, url);
          } else {
            const count = (misses.get(key) ?? 0) + 1;
            misses.set(key, count);
            if (count >= 2) covers.set(key, null);
          }
          waiting.delete(key);
          running -= 1;
          runNext();
          resolve(url);
        });
    };
    const drop = () => {
      waiting.delete(key);
      resolve(null);
    };
    queue.push({ key, run, drop });
    // Wait a beat, so every card on the screen has asked before the first lookup goes out.
    queueMicrotask(runNext);
  });
  waiting.set(key, promise);
  return promise;
}

/** Finds a cover ahead of time, or for a picture: the link, or null when no album matches for sure. */
export async function findSongCover(song: CoverSong): Promise<string | null> {
  const key = albumKey(song);
  wanted.set(key, (wanted.get(key) ?? 0) + 1);
  try {
    return await fetchCover(song);
  } finally {
    wanted.set(key, Math.max(0, (wanted.get(key) ?? 1) - 1));
  }
}

/** The song's album cover link once found, or null while looking or if none was found. */
export function useCover(song: CoverSong): string | null {
  const key = albumKey(song);
  const [found, setFound] = useState<{ key: string; url: string | null }>(() => ({ key, url: covers.get(key) ?? null }));
  useEffect(() => {
    let live = true;
    wanted.set(key, (wanted.get(key) ?? 0) + 1);
    void fetchCover(song).then((url) => {
      if (live) setFound({ key, url });
    });
    return () => {
      live = false;
      wanted.set(key, Math.max(0, (wanted.get(key) ?? 1) - 1));
    };
    // The album decides the cover; the song only picks which title to search for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return found.key === key ? found.url : (covers.get(key) ?? null);
}
