'use client';

import React, { useEffect, useState } from 'react';
import { Disc } from 'lucide-react';
import { coverSrc, coverSrcSet } from '@/lib/coverArt';
import { findSongMedia, songArtwork } from '@/lib/songMedia';
import type { Song } from '@/types/draft';

interface SongCoverProps {
  song: Song;
  /** Keeps the cover secret (Snippet Round). */
  hidden?: boolean;
  /** How wide the cover shows, so big screens fetch a sharp one. */
  sizes?: string;
  className?: string;
}

/** A song's cover, or its colors while the cover loads or when there is none. Fills its parent. */
export const SongCover: React.FC<SongCoverProps> = ({ song, hidden = false, sizes, className = '' }) => {
  const [looked, setLooked] = useState<{ id: string; url: string | null }>({ id: song.id, url: null });
  const [brokenUrl, setBrokenUrl] = useState<string | null>(null);

  useEffect(() => {
    if (hidden || song.artwork) return;
    let live = true;
    const known = songArtwork(song);
    void (known ? Promise.resolve(known) : findSongMedia(song).then((media) => media.artworkUrl)).then((url) => {
      if (live) setLooked({ id: song.id, url });
    });
    return () => { live = false; };
  }, [song, hidden]);

  const url = hidden ? null : song.artwork ?? (looked.id === song.id ? looked.url : null);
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
  return (
    <span className={`flex h-full w-full items-center justify-center bg-gradient-to-br ${song.gradient} ${className}`}>
      {hidden ? <span className="text-3xl font-black text-white/80">?</span> : <Disc className="h-1/3 w-1/3 text-white/60" aria-hidden="true" />}
    </span>
  );
};
