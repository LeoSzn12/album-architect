'use client';

import Link from 'next/link';
import { rememberOutsell } from './outsellReturn';

const MODES = [
  { href: '/artist/', icon: '🎤', name: 'Artist draft', colors: 'from-rose-500 to-fuchsia-700' },
  { href: '/artist/#daily', icon: '📅', name: 'Daily artist', colors: 'from-sky-400 to-blue-700' },
  { href: '/artist/#party', icon: '📱', name: 'Pass the phone', colors: 'from-emerald-400 to-teal-700' },
  { href: '/', icon: '💿', name: 'Album draft', colors: 'from-amber-300 to-orange-600' },
];

/** The other games, as pictures. */
export function ModeMenu() {
  return (
    <nav aria-label="More games" className="grid grid-cols-4 gap-2">
      {MODES.map(({ href, icon, name, colors }) => (
        <Link key={href} href={href} onClick={rememberOutsell} className="flex flex-col items-center gap-1 text-center active:scale-[0.96]">
          <span aria-hidden="true" className={`flex h-14 w-full items-center justify-center rounded-2xl bg-gradient-to-br text-3xl ${colors}`}>{icon}</span>
          <span className="text-xs font-bold leading-tight text-zinc-200">{name}</span>
        </Link>
      ))}
    </nav>
  );
}
