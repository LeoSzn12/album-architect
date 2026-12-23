'use client';

import { useState, type ReactNode } from 'react';
import { useCover } from '@/components/artistMode/useCover';
import type { ArtistSong } from '@/lib/artistMode/types';
import { REAL_COVERS } from '@/lib/biddingWar/media';

/** Sleeve colors: ground, shape, text. */
export const INKS: [string, string, string][] = [
  ['#ff5a3c', '#ffd166', '#2b0a05'],
  ['#1f4fe0', '#9fd0ff', '#ffffff'],
  ['#f7b7d2', '#d92f6e', '#3a0620'],
  ['#0b6f62', '#bff3dd', '#ffffff'],
  ['#ffb62e', '#8a2f10', '#2a1002'],
  ['#5a2a91', '#e5c4ff', '#ffffff'],
  ['#ece4d6', '#d63a2f', '#21140f'],
  ['#14223f', '#ff9f66', '#ffffff'],
  ['#b7e04a', '#1c5c3a', '#10240f'],
  ['#a80f2a', '#ffc6bd', '#ffffff'],
  ['#3ec6e8', '#0b3c5d', '#041c2c'],
  ['#2f2f3a', '#f2f25a', '#ffffff'],
];

const rays = Array.from({ length: 14 }, (_, i) => `M50 32L${(50 + 90 * Math.cos((i * Math.PI) / 7)).toFixed(1)} ${(32 + 90 * Math.sin((i * Math.PI) / 7)).toFixed(1)}`).join('');

/** Drawings for the top of a sleeve. a is the ground color, b the shape color. */
const ART: ((a: string, b: string) => ReactNode)[] = [
  (a, b) => <><path d={rays} stroke={b} strokeWidth="4" /><circle cx="50" cy="32" r="17" fill={b} /><circle cx="50" cy="32" r="8" fill={a} /></>,
  (a, b) => <>{[46, 35, 24, 13].map((r, i) => <circle key={r} cx="50" cy="38" r={r} fill={i % 2 ? a : b} />)}</>,
  (_, b) => <>{[0, 1, 2, 3, 4].map((i) => <rect key={i} x={9 + i * 17} y={[34, 16, 26, 8, 22][i]} width="12" height="60" fill={b} />)}</>,
  (a, b) => <><path d="M50 4 92 62H8Z" fill={b} /><path d="M50 26 74 62H26Z" fill={a} /></>,
  (_, b) => <>{[0, 1, 2, 3].map((i) => <path key={i} d={`M-6 ${12 + i * 15}q14-15 28 0t28 0 28 0 28 0`} stroke={b} strokeWidth="7" fill="none" />)}</>,
  (a, b) => <>{[0, 1, 2].map((i) => <path key={i} d={`M${2 + i * 32} 58a16 16 0 0 1 32 0z M${2 + i * 32} 28a16 16 0 0 1 32 0z`} fill={i % 2 ? a : b} stroke={b} strokeWidth="3" />)}</>,
  (a, b) => <>{[0, 1, 2].map((i) => <rect key={i} x={14 + i * 12} y={6 + i * 9} width={72 - i * 24} height={54 - i * 18} fill={i % 2 ? a : b} />)}</>,
  (_, b) => <>{[0, 1, 2, 3, 4, 5].map((i) => <path key={i} d={`M${-20 + i * 24} 64L${10 + i * 24} -4h11L${-9 + i * 24} 64z`} fill={b} />)}</>,
  (_, b) => <>{Array.from({ length: 15 }, (_, i) => <circle key={i} cx={14 + (i % 5) * 18} cy={12 + Math.floor(i / 5) * 18} r={3 + ((i * 5) % 4) * 1.6} fill={b} />)}</>,
  (_, b) => <path d="M0 66V44h14V28h12v14h12V14l7-10 7 10v28h12V24h12v20h12V34h12v32z" fill={b} />,
  (_, b) => <>{[0, 1, 2, 3].map((i) => <path key={i} d={`M${4 + i * 23} 8l18 25-18 25h13l18-25L${17 + i * 23} 8z`} fill={b} />)}</>,
  (a, b) => <><path d="M50 60C22 44 12 30 20 16c8-13 24-9 30 3 6-12 22-16 30-3 8 14-2 28-30 44z" fill={b} /><path d="M54 18l-9 14h10l-8 15" stroke={a} strokeWidth="4" fill="none" /></>,
];

export interface SleeveProps {
  song: ArtistSong;
  /** Where the song sits in the match. Neighbors get different colors and drawings. */
  look: number;
  className?: string;
}

/**
 * A song's sleeve: the album's real cover once it is found, on top of one the
 * game draws itself. Only for songs whose name is out, since a cover gives a
 * song away. Without a sure match, the drawing stays.
 */
export function Sleeve({ song, look, className = '' }: SleeveProps) {
  const [ground, shape] = INKS[look % INKS.length];
  const art = ART[(look * 5 + Math.floor(look / INKS.length)) % ART.length];
  return (
    <span aria-hidden="true" className={`relative block overflow-hidden ${className}`} style={{ background: ground }}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 h-full w-full">
        <g transform="translate(0 17)">{art(ground, shape)}</g>
      </svg>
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
