'use client';

import React, { useEffect, useState } from 'react';
import { coverSrc, coverSrcSet } from '@/lib/coverArt';
import { REAL_COVERS } from '@/lib/realMedia';
import { songSleeve } from '@/lib/sleeveArt';
import { keepCover, shippedMedia, songArtwork } from '@/lib/songMedia';
import { findSongCover } from './artistMode/useCover';
import type { Song } from '@/types/draft';
import { DrawnSleeve } from './DrawnSleeve';

interface SongCoverProps {
  song: Song;
  /** Keeps the cover secret (Snippet Round). */
  hidden?: boolean;
  /** How wide the cover shows, so big screens fetch a sharp one. */
  sizes?: string;
  className?: string;
}

/** The song's own album, looked up in the stores the way artist mode does it, or null when none matches for sure. */
async function findCover(song: Song): Promise<string | null> {
  if (!song.album) return null;
  const url = await findSongCover({ title: song.title, artist: song.artist, artistId: song.artist.toLowerCase(), album: song.album });
  if (url) keepCover(song, url);
  return url;
}

/** A song's sleeve, drawn by the game, or its real cover when those are on and one is found. Fills its parent. */
export const SongCover: React.FC<SongCoverProps> = ({ song, hidden = false, sizes, className = '' }) => {
  const [looked, setLooked] = useState<{ id: string; url: string | null }>({ id: song.id, url: null });
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  useEffect(() => {
    if (!REAL_COVERS || hidden || shippedMedia(song).artwork) return;
    let live = true;
    const known = songArtwork(song);
    void (known ? Promise.resolve(known) : findCover(song)).then((url) => {
      if (live) setLooked({ id: song.id, url });
    });
    return () => { live = false; };
  }, [song, hidden]);

  const url = hidden || !REAL_COVERS ? null : shippedMedia(song).artwork ?? (looked.id === song.id ? looked.url : null);
  if (url && url !== brokenUrl) {
    return (
      <img
        src={coverSrc(url)}
        srcSet={sizes ? coverSrcSet(url) : undefined}
        sizes={sizes}
        alt=""
        loading="lazy"
        onError={() => setBrokenUrl(url)}
        className={`h-full w-full object-cover ${className}`}
      />
    );
  }
  if (!hidden) return <span className={`block h-full w-full ${className}`}><DrawnSleeve look={songSleeve(song)} /></span>;
  return (
    <span className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${song.gradient} ${className}`}>
      <span className="text-3xl font-black text-white/80">?</span>
    </span>
  );
};
