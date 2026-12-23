'use client';

import { useState } from 'react';
import { albumQuery } from '@/lib/artistMode/albumCover';
import { tileColorsFor } from '@/lib/artistMode/artistShare';
import type { ArtistSong } from '@/lib/artistMode/types';
import { initialsOf } from '@/lib/artistMode/visuals';
import { useCover } from './useCover';

/** The song's album cover, or the album's letters on a color tile while it loads or if no cover is found. */
export function SongCover({ song, className = '' }: { song: ArtistSong; className?: string }) {
  const url = useCover(song);
  const [failed, setFailed] = useState<string | null>(null);
  const album = albumQuery(song).title;
  const [from, to] = tileColorsFor(album);
  return (
    <span
      aria-hidden="true"
      className={`relative block flex-shrink-0 overflow-hidden ${className}`}
      style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      <span className="absolute inset-0 flex items-center justify-center text-base font-black text-white/80">{initialsOf(album)}</span>
      {url && failed !== url && (
        <img src={url} alt="" loading="lazy" decoding="async" onError={() => setFailed(url)} className="absolute inset-0 h-full w-full object-cover" />
      )}
    </span>
  );
}
