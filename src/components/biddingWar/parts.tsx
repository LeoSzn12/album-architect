'use client';

import { useEffect, useState } from 'react';
import type { ArtistSong } from '@/lib/artistMode/types';
import { maskedTitle, sleeveTitle } from '@/lib/biddingWar/media';
import { SPOTS, isFull, smallest, type Match, type Tier } from '@/lib/biddingWar/rules';
import type { Level } from '@/lib/biddingWar/rival';
import type { SavedBid } from '@/lib/biddingWar/savedBid';
import { Sleeve } from './Sleeve';

export type Phase = 'intro' | 'song' | 'finale';
export interface Play extends SavedBid {
  phase: Phase;
}

export const CPU = 1;
export const LEVELS: { id: Level; label: string; name: string }[] = [
  { id: 'easy', label: 'Easy', name: 'Crate Digger' },
  { id: 'normal', label: 'Normal', name: 'Hitmaker' },
  { id: 'hard', label: 'Hard', name: 'Vibe Curator' },
];
export const cpuName = (level: Level) => LEVELS.find((entry) => entry.id === level)!.name;

/** Seat colors, in seat order. */
export const SEATS = [
  { fill: 'bg-rose-400', text: 'text-rose-300', ring: 'border-rose-400', hex: '#fb7185' },
  { fill: 'bg-sky-400', text: 'text-sky-300', ring: 'border-sky-400', hex: '#38bdf8' },
  { fill: 'bg-violet-400', text: 'text-violet-300', ring: 'border-violet-400', hex: '#a78bfa' },
  { fill: 'bg-emerald-400', text: 'text-emerald-300', ring: 'border-emerald-400', hex: '#34d399' },
];

export const TIERS: Record<Tier, { label: string; className: string }> = {
  smash: { label: 'SMASH', className: 'bg-amber-300 text-black' },
  hit: { label: 'HIT', className: 'bg-white text-black' },
  deep: { label: 'DEEP CUT', className: 'bg-zinc-700 text-white' },
};

export const lookOf = (match: Match, song: ArtistSong) => match.drops.findIndex((entry) => entry.id === song.id);

/** False while the page is in the background, so a call or a locked phone never loses a song. */
export function useVisible(): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const change = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', change);
    return () => document.removeEventListener('visibilitychange', change);
  }, []);
  return visible;
}

/** A blank record that spins while its song plays. The label takes the color of whoever holds it. */
export function Vinyl({ color, spinning }: { color: string; spinning: boolean }) {
  return (
    <svg viewBox="0 0 200 200" aria-hidden="true" className={`h-full w-full ${spinning ? 'bid-spin' : ''}`}>
      <circle cx="100" cy="100" r="99" fill="#15151b" />
      {[90, 82, 74, 66, 58, 50].map((r) => <circle key={r} cx="100" cy="100" r={r} fill="none" stroke="#2b2b35" strokeWidth="1.5" />)}
      <path d="M100 8a92 92 0 0 1 72 34L128 74a38 38 0 0 0-28-12z" fill="#fff" opacity=".09" />
      <path d="M100 192a92 92 0 0 1-72-34l44-32a38 38 0 0 0 28 12z" fill="#fff" opacity=".09" />
      <circle cx="100" cy="100" r="36" fill={color} />
      <text x="100" y="92" textAnchor="middle" fontSize="26" fontWeight="900" fill="#0b0b10">?</text>
      <circle cx="100" cy="100" r="5" fill="#08080c" />
      <rect x="82" y="112" width="36" height="4" rx="2" fill="#0b0b10" opacity=".55" />
    </svg>
  );
}

/** The song's name as tiles that turn over. */
export function NameTiles({ title, steps }: { title: string; steps: number }) {
  const shown = maskedTitle(title, steps);
  const words = shown.split(' ');
  const longest = Math.max(...words.map((word) => word.length));
  const size = Math.min(34, Math.floor(330 / Math.max(longest, 7)) - 3, sleeveTitle(title).length > 20 ? 25 : 34);
  return (
    <p className="flex flex-wrap items-center justify-center gap-x-3 gap-y-1.5" aria-label={steps > 0 ? `Name so far: ${shown.replaceAll('_', ' blank ')}` : 'Name hidden'}>
      {words.map((word, at) => (
        <span key={at} className="flex gap-[3px]" aria-hidden="true">
          {[...word].map((char, index) => {
            const mark = !/[\p{L}\p{N}_]/u.test(char);
            return (
              <span
                key={`${index}-${char}`}
                className={`flex items-center justify-center rounded-[5px] font-black leading-none ${mark ? 'text-white' : char === '_' ? 'bg-white/12' : 'bid-turn bg-white text-black'}`}
                style={{ width: mark ? size * 0.45 : size, height: size * 1.22, fontSize: size * 0.8 }}
              >
                {char === '_' ? '' : char.toUpperCase()}
              </span>
            );
          })}
        </span>
      ))}
    </p>
  );
}

/** Everyone's money and the songs they have, without what those will sell. In a full album the next one to go is dimmed. */
export function Seats({ match, holder, note }: { match: Match; holder: number | null; note?: (seat: number) => string | null }) {
  return (
    <ul className="grid grid-cols-2 gap-2" aria-label="Money and albums">
      {match.seats.map((seat, index) => (
        <li key={index} className={`rounded-2xl border-2 px-2.5 pb-2 pt-1 transition-colors ${holder === index ? `${SEATS[index].ring} bg-white/10` : 'border-transparent bg-white/[0.05]'}`}>
          <p className="flex items-baseline justify-between gap-1">
            <span className="truncate text-sm font-bold text-zinc-200">
              {note?.(index) && <span aria-hidden="true">{note(index)} </span>}
              {seat.name}
            </span>
            <span className={`text-2xl font-black tabular-nums ${SEATS[index].text}`}>${seat.cash}</span>
          </p>
          <span className="grid grid-cols-5 gap-1">
            {Array.from({ length: SPOTS }, (_, spot) => {
              const win = seat.album[spot];
              return win ? (
                <span key={spot} className={`block aspect-square rounded-md transition-opacity ${isFull(seat) && win === smallest(seat) ? 'opacity-40 outline-dashed outline-1 outline-white' : ''}`}>
                  <Sleeve song={win.song} look={lookOf(match, win.song)} className="h-full w-full rounded-md" />
                  <span className="sr-only">{win.song.title}, ${win.price}</span>
                </span>
              ) : (
                <span key={spot} aria-hidden="true" className="block aspect-square rounded-md border border-dashed border-white/25" />
              );
            })}
          </span>
        </li>
      ))}
    </ul>
  );
}
