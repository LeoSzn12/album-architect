import type { Song } from '../types/draft.ts';
import { lookupPreview, type PreviewLookup } from './previewLookup.ts';
import { REAL_COVERS } from './realMedia.ts';

/**
 * Covers and 30-second clips for songs that ship without them (Country, EDM,
 * Bollywood, 2025). Each song is looked up once, two at a time. Covers found
 * stay on this device, so the next visit shows them straight away.
 */
/** v2: covers kept before a lookup knew the album could be a compilation's. */
const STORAGE_KEY = 'fw-song-covers-v2';
const MAX_AT_ONCE = 2;

const found = new Map<string, PreviewLookup>();
const asked = new Map<string, Promise<PreviewLookup>>();
const queue: (() => void)[] = [];
let running = 0;
let covers: Record<string, string> | null = null;

type MediaLinks = Pick<Song, 'appleMusicPreviewUrl' | 'artwork'>;
let shipped: Record<string, MediaLinks> = {};

/** The covers and clips that ship with the game, by song id. */
export function shipMediaLinks(links: Record<string, MediaLinks>): void {
  shipped = links;
}

/**
 * The cover and clip that ship with a song. Goes by id, because a saved album
 * holds its own copies of the songs, which may have no links, or old wrong ones.
 */
export function shippedMedia(song: Song): MediaLinks {
  return shipped[song.id] ?? song;
}

function savedCovers(): Record<string, string> {
  if (covers) return covers;
  covers = {};
  try {
    const parsed: unknown = JSON.parse(window.localStorage.getItem(STORAGE_KEY) ?? '{}');
    if (parsed && typeof parsed === 'object') {
      for (const [id, url] of Object.entries(parsed)) if (typeof url === 'string' && url.startsWith('https://')) covers[id] = url;
    }
  } catch {
    // No storage: covers are looked up again next visit.
  }
  return covers;
}

function next() {
  while (running < MAX_AT_ONCE && queue.length > 0) {
    running += 1;
    queue.shift()?.();
  }
}

/** The song's clip and cover from the stores, asked for once per visit. `first` jumps the line (someone tapped play). */
export function findSongMedia(song: Song, first = false): Promise<PreviewLookup> {
  const pending = asked.get(song.id);
  if (pending) return pending;
  const promise = new Promise<PreviewLookup>((resolve) => {
    const run = () => {
      void lookupPreview(song.title, song.artist, song.featuredArtists ?? [], song.album).then((media) => {
        running -= 1;
        next();
        if (media.previewUrl || media.artworkUrl) {
          found.set(song.id, media);
          if (media.artworkUrl && !shippedMedia(song).artwork) {
            savedCovers()[song.id] = media.artworkUrl;
            try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(covers)); } catch { /* full or blocked */ }
          }
        } else {
          // A miss can be a slow connection, so a later tap may ask again.
          asked.delete(song.id);
        }
        resolve(media);
      });
    };
    if (first) queue.unshift(run); else queue.push(run);
  });
  asked.set(song.id, promise);
  next();
  return promise;
}

/** The real cover known right now, or null while real covers are off: shipped with the game, found this visit, or kept from an earlier one. */
export function songArtwork(song: Song): string | null {
  if (!REAL_COVERS) return null;
  const own = shippedMedia(song).artwork;
  if (own) return own;
  const media = found.get(song.id);
  if (media?.artworkUrl) return media.artworkUrl;
  return typeof window === 'undefined' ? null : savedCovers()[song.id] ?? null;
}
