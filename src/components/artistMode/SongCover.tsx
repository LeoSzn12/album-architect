'use client';

import { useState } from 'react';
import { DrawnSleeve } from '@/components/DrawnSleeve';
import { albumQuery } from '@/lib/artistMode/albumCover';
import type { ArtistSong } from '@/lib/artistMode/types';
import { REAL_COVERS } from '@/lib/realMedia';
import { lookFor } from '@/lib/sleeveArt';
import { useCover } from './useCover';

/** The song's sleeve, drawn by the game. Songs from one album share it. With real covers on, the album's own goes on top. */
export function SongCover({ song, className = '' }: { song: ArtistSong; className?: string }) {
  return (
    <span aria-hidden="true" className={`relative block flex-shrink-0 overflow-hidden ${className}`}>
      <DrawnSleeve look={lookFor(albumQuery(song).title)} />
      {REAL_COVERS && <RealCover song={song} />}
    </span>
  );
}

function RealCover({ song }: { song: ArtistSong }) {
  const url = useCover(song);
  const [failed, setFailed] = useState<string | null>(null);
  if (!url || failed === url) return null;
  return <img src={url} alt="" loading="lazy" decoding="async" onError={() => setFailed(url)} className="absolute inset-0 h-full w-full object-cover" />;
}
