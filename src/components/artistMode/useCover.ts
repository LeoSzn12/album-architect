'use client';

import { useEffect, useState } from 'react';
import { coverSrc } from '@/lib/coverArt';
import { lookupPreview } from '@/lib/previewLookup';
import type { ArtistSong } from '@/lib/artistMode/types';
import { rememberPreview } from './useSnippet';

/**
 * Album covers for artist mode song cards. Songs from one album share one
 * cover, so each album is looked up once per visit (Apple first, then
 * Deezer). The lookup also finds the song's preview, which is saved so a
 * later tap on play starts at once. A few lookups run at a time.
 */
const covers = new Map<string, string | null>();
const waiting = new Map<string, Promise<string | null>>();
const misses = new Map<string, number>();
const queue: (() => void)[] = [];
const MAX_AT_ONCE = 3;
let running = 0;

const albumKey = (song: ArtistSong) => `${song.artistId}|${song.album.toLowerCase()}`;

function runNext() {
  if (running >= MAX_AT_ONCE) return;
  const next = queue.shift();
  if (!next) return;
  running += 1;
  next();
}

function fetchCover(song: ArtistSong): Promise<string | null> {
  const key = albumKey(song);
  const known = covers.get(key);
  if (known !== undefined) return Promise.resolve(known);
  const pending = waiting.get(key);
  if (pending) return pending;
  const promise = new Promise<string | null>((resolve) => {
    queue.push(() => {
      lookupPreview(song.title, song.artist)
        .then((found) => {
          rememberPreview(song.id, found.previewUrl);
          return found.artworkUrl ? coverSrc(found.artworkUrl) : null;
        })
        .catch(() => null)
        .then((url) => {
          // A miss can be a timeout, so an album gets one more try before it shows its letters for good.
          if (url) covers.set(key, url);
          else {
            const count = (misses.get(key) ?? 0) + 1;
            misses.set(key, count);
            if (count >= 2) covers.set(key, null);
          }
          waiting.delete(key);
          running -= 1;
          runNext();
          resolve(url);
        });
    });
    runNext();
  });
  waiting.set(key, promise);
  return promise;
}

/** The song's album cover link once found, or null while looking or if none was found. */
export function useCover(song: ArtistSong): string | null {
  const key = albumKey(song);
  const [found, setFound] = useState<{ key: string; url: string | null }>(() => ({ key, url: covers.get(key) ?? null }));
  useEffect(() => {
    let live = true;
    void fetchCover(song).then((url) => {
      if (live) setFound({ key, url });
    });
    return () => {
      live = false;
    };
    // The album decides the cover; the song only picks which title to search for.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);
  return found.key === key ? found.url : (covers.get(key) ?? null);
}
