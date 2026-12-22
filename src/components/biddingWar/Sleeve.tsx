'use client';

import { useState } from 'react';
import { useCover } from '@/components/artistMode/useCover';
import { albumQuery } from '@/lib/artistMode/albumCover';
import { tileColorsFor } from '@/lib/artistMode/artistShare';
import type { ArtistSong } from '@/lib/artistMode/types';

const hash = (text: string) => [...text].reduce((sum, char) => (sum * 31 + char.charCodeAt(0)) >>> 0, 7);

/** Simple shapes for a sleeve with no cover, so songs still look different at a glance. */
function Shapes({ seed }: { seed: number }) {
  const turn = (seed >> 4) % 4;
  switch (seed % 6) {
    case 0:
      return <>{[44, 34, 24, 14].map((r, i) => <circle key={r} cx="50" cy="42" r={r} fill={i % 2 ? '#0003' : '#fff3'} />)}</>;
    case 1:
      return <>{[0, 1, 2, 3, 4].map((i) => <rect key={i} x={8 + i * 18} y={62 - ((i * 7 + turn * 9) % 40)} width="12" height="60" fill="#fff4" />)}</>;
    case 2:
      return <path d={`M50 8 88 74H12Z`} transform={`rotate(${turn * 90} 50 46)`} fill="#fff4" />;
    case 3:
      return <>{[0, 1, 2, 3].map((i) => <path key={i} d={`M-5 ${20 + i * 17}q14-14 28 0t28 0 28 0 28 0`} stroke="#fff5" strokeWidth="6" fill="none" />)}</>;
    case 4:
      return <><circle cx={34 + turn * 8} cy="40" r="26" fill="#fff4" /><circle cx={62 - turn * 6} cy="52" r="26" fill="#0003" /></>;
    default:
      return <>{[0, 1, 2].map((i) => <rect key={i} x={14 + i * 12} y={12 + i * 11} width={72 - i * 24} height={60 - i * 22} fill={i % 2 ? '#0003' : '#fff3'} />)}</>;
  }
}

/** A song's cover. Until one is found it shows a home-made sleeve; the mystery song shows only a question mark. */
export function Sleeve({ song, hidden = false, titled = false, className = '' }: { song: ArtistSong; hidden?: boolean; titled?: boolean; className?: string }) {
  return (
    <span aria-hidden="true" className={`relative block overflow-hidden bg-zinc-800 ${className}`}>
      {hidden ? (
        <span className="absolute inset-0 flex items-center justify-center bg-gradient-to-br from-amber-300 to-rose-500">
          <svg viewBox="0 0 100 100" className="h-full w-full">
            <text x="50" y="76" textAnchor="middle" fontSize="76" fontWeight="900" fill="#1c0710">?</text>
          </svg>
        </span>
      ) : (
        <Cover song={song} titled={titled} />
      )}
    </span>
  );
}

function Cover({ song, titled }: { song: ArtistSong; titled: boolean }) {
  const url = useCover(song);
  const [failed, setFailed] = useState<string | null>(null);
  const [from, to] = tileColorsFor(albumQuery(song).title + song.title);
  return (
    <>
      <span className="absolute inset-0" style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}>
        <svg viewBox="0 0 100 100" className="h-full w-full">
          <Shapes seed={hash(song.id)} />
        </svg>
        {titled && <span className="absolute inset-x-3 bottom-3 text-left text-2xl font-black leading-none text-white">{song.title}</span>}
      </span>
      {url && failed !== url && (
        // Cover links are only known on the device, so the image optimizer can't help here.
        // eslint-disable-next-line @next/next/no-img-element
        <img src={url} alt="" decoding="async" onError={() => setFailed(url)} className="absolute inset-0 h-full w-full object-cover" />
      )}
    </>
  );
}
