'use client';

import Link from 'next/link';
import { useSyncExternalStore } from 'react';

const KEY = 'fw-from-outsell';

/**
 * The Outsell page is unlisted, so the other games don't link to it. Someone
 * who came from its menu gets a way back, in that tab only.
 */
export function rememberOutsell(): void {
  try {
    sessionStorage.setItem(KEY, '1');
  } catch {
    // Without storage, the phone's own Back button still works.
  }
}

function cameFromOutsell(): boolean {
  try {
    return sessionStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
}

const never = () => () => {};
export const useCameFromOutsell = () => useSyncExternalStore(never, cameFromOutsell, () => false);

/** The way back to Outsell, or nothing for everyone who didn't come from there. */
export function OutsellReturn({ className = '' }: { className?: string }) {
  if (!useCameFromOutsell()) return null;
  return (
    <Link href="/bid/" className={`flex min-h-11 items-center gap-1.5 rounded-full border border-amber-300/40 px-4 text-sm font-black text-amber-300 ${className}`}>
      <span aria-hidden="true">🏆</span> Outsell
    </Link>
  );
}
