'use client';

import { useState } from 'react';
import { DrawnSleeve } from '@/components/DrawnSleeve';
import { useCover } from '@/components/artistMode/useCover';
import type { ArtistSong } from '@/lib/artistMode/types';
import { REAL_COVERS } from '@/lib/realMedia';
import { lookAt } from '@/lib/sleeveArt';

export interface SleeveProps {
  song: ArtistSong;
  /** Where the song sits in the match. Neighbors get different colors and drawings. */
  look: number;
  className?: string;
}

/**
 * A song's sleeve, drawn by the game. With real covers on, the album's own
 * goes on top once it is found. Only for songs whose name is out, since a
 * cover gives a song away.
 */
export function Sleeve({ song, look, className = '' }: SleeveProps) {
  return (
    <span aria-hidden="true" className={`relative block overflow-hidden ${className}`}>
      <DrawnSleeve look={lookAt(look)} />
      {REAL_COVERS && <RealCover song={song} />}
    </span>
  );
}

/** The album's real cover on top of the drawn one, once it is found. */
function RealCover({ song }: { song: ArtistSong }) {
  const url = useCover(song);
  const [failed, setFailed] = useState<string | null>(null);
  if (!url || failed === url) return null;
  // Cover links are only known on the device, so the image optimizer can't help here.
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={url} alt="" decoding="async" onError={() => setFailed(url)} className="absolute inset-0 h-full w-full object-cover" />;
}
