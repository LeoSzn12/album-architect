/**
 * Finds a 30-second preview clip for a song.
 * The server build asks /api/songs/preview. The static web build
 * (NEXT_PUBLIC_STATIC_SITE=1) has no server, so it asks the public
 * iTunes Search API straight from the browser, through JSONP, and falls
 * back to Deezer's public search (also JSONP) when Apple has no clip.
 */
import { REAL_COVERS, SONG_CLIPS } from './realMedia.ts';

export interface PreviewLookup {
  previewUrl: string | null;
  artworkUrl: string | null;
}

const EMPTY: PreviewLookup = { previewUrl: null, artworkUrl: null };
const STATIC_SITE = process.env.NEXT_PUBLIC_STATIC_SITE === '1';

interface ItunesResult {
  previewUrl?: string;
  artworkUrl100?: string;
  artistName?: string;
  trackName?: string;
  collectionName?: string;
}

function normalize(value?: string): string {
  return (value || '').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function artistMatches(candidate?: string, target?: string): boolean {
  const c = normalize(candidate);
  const t = normalize(target);
  if (!c || !t) return false;
  const firstWord = normalize((target || '').split(/[\s,&]+/)[0]);
  return c.includes(t) || t.includes(c) || (firstWord.length >= 3 && c.includes(firstWord));
}

const plainTitle = (value?: string) => normalize(value?.replace(/\(.*?\)|\[.*?\]/g, ''));

/**
 * The store result that is this song: right title first, then a title that
 * contains it (remasters, features), and only then one by exactly this artist
 * that is spelled a little differently (censored with stars, "Part 2" for
 * "Pt. 2"). Never another song, and never someone who just shares a first name.
 * With an album, its own copy comes before a compilation's, so the cover is right.
 */
export function bestMatch<T>(results: T[], read: (result: T) => { title?: string; artist?: string; album?: string }, title: string, artist: string, others: string[] = [], album?: string): T | undefined {
  const want = plainTitle(title);
  const wantAlbum = plainTitle(album);
  const byArtist = (result: T) => [artist, ...others].some((name) => artistMatches(read(result).artist, name));
  const titleOf = (result: T) => plainTitle(read(result).title);
  const onAlbum = (result: T) => wantAlbum.length > 0 && plainTitle(read(result).album).startsWith(wantAlbum);
  return results.find((result) => onAlbum(result) && want && titleOf(result).startsWith(want) && byArtist(result))
    ?? results.find((result) => want && titleOf(result) === want && byArtist(result))
    ?? results.find((result) => want.length > 3 && titleOf(result).includes(want) && byArtist(result))
    ?? results.find((result) => {
      const named = read(result).title ?? '';
      const same = want.length > 5 ? titleOf(result).startsWith(want.slice(0, Math.ceil(want.length * 0.6))) : false;
      return (named.includes('*') || same) && normalize(read(result).artist) === normalize(artist);
    });
}

let jsonpCounter = 0;

/** Loads a JSONP url and resolves with whatever the callback receives, or null after 5 s. */
export function jsonp<T>(buildUrl: (callback: string) => string): Promise<T | null> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') { resolve(null); return; }
    const name = `__firstWeekJsonp${Date.now()}_${jsonpCounter++}`;
    const script = document.createElement('script');
    const w = window as unknown as Record<string, unknown>;
    const finish = (data: T | null) => {
      clearTimeout(timer);
      delete w[name];
      script.remove();
      resolve(data);
    };
    const timer = setTimeout(() => finish(null), 5000);
    w[name] = (data: T) => finish(data ?? null);
    script.onerror = () => finish(null);
    script.src = buildUrl(name);
    document.head.appendChild(script);
  });
}

interface DeezerTrack {
  preview?: string;
  title?: string;
  artist?: { name?: string };
  album?: { cover_xl?: string; title?: string };
}

/** Deezer's public search, used only when Apple has no preview. Its clips are 30 seconds too. */
export async function deezerPreview(title: string, artist: string, others: string[] = [], album?: string): Promise<PreviewLookup> {
  const query = `artist:"${artist}" track:"${title}"`.slice(0, 120);
  const data = await jsonp<{ data?: DeezerTrack[] }>(
    (callback) => `https://api.deezer.com/search?q=${encodeURIComponent(query)}&limit=10&output=jsonp&callback=${callback}`,
  );
  const playable = (Array.isArray(data?.data) ? data.data : []).filter((track) => typeof track.preview === 'string' && track.preview.startsWith('https://'));
  const match = bestMatch(playable, (track) => ({ title: track.title, artist: track.artist?.name, album: track.album?.title }), title, artist, others, album);
  return match?.preview ? { previewUrl: match.preview, artworkUrl: match.album?.cover_xl ?? null } : EMPTY;
}

function itunesJsonp(term: string): Promise<ItunesResult[]> {
  return new Promise((resolve) => {
    if (typeof document === 'undefined') { resolve([]); return; }
    const name = `__firstWeekItunes${Date.now()}_${jsonpCounter++}`;
    const script = document.createElement('script');
    const w = window as unknown as Record<string, unknown>;
    const finish = (results: ItunesResult[]) => {
      clearTimeout(timer);
      delete w[name];
      script.remove();
      resolve(results);
    };
    const timer = setTimeout(() => finish([]), 5000);
    w[name] = (data: { results?: ItunesResult[] }) => finish(Array.isArray(data?.results) ? data.results : []);
    script.onerror = () => finish([]);
    script.src = `https://itunes.apple.com/search?term=${encodeURIComponent(term)}&entity=song&limit=10&country=US&callback=${name}`;
    document.head.appendChild(script);
  });
}

/** `others`: more names the record may be listed under (a guest verse's host, featured artists). */
export async function lookupPreview(title: string, artist: string, others: string[] = [], album?: string): Promise<PreviewLookup> {
  if (!REAL_COVERS && !SONG_CLIPS) return EMPTY;
  try {
    if (STATIC_SITE) {
      const results = await itunesJsonp(`${title} ${artist}`.slice(0, 100));
      const match = bestMatch(results.filter((r) => r.previewUrl), (r) => ({ title: r.trackName, artist: r.artistName, album: r.collectionName }), title, artist, others, album);
      if (!match?.previewUrl) return deezerPreview(title, artist, others, album);
      return {
        previewUrl: match.previewUrl,
        artworkUrl: match.artworkUrl100 ? match.artworkUrl100.replace('100x100', '600x600') : null,
      };
    }
    const res = await fetch(`/api/songs/preview?title=${encodeURIComponent(title)}&artist=${encodeURIComponent(artist)}`);
    if (!res.ok) return EMPTY;
    const data = (await res.json()) as { previewUrl?: string | null; artworkUrl?: string | null };
    return { previewUrl: data.previewUrl ?? null, artworkUrl: data.artworkUrl ?? null };
  } catch {
    return EMPTY;
  }
}
