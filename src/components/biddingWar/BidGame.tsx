'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { ARTIST_CATALOGS } from '@/data/artistCatalogs';
import { playableCatalog } from '@/lib/artistMode/songCheck';
import { countPlay } from '@/lib/playCounter';
import { siteBaseUrl } from '@/lib/siteUrl';
import { useSoundSetting } from '@/lib/soundSetting';
import { BiddingWar } from './BiddingWar';
import { ModeMenu } from './ModeMenu';

const CATALOGS = ARTIST_CATALOGS.map(playableCatalog);

/** Outsell inside the site: the shared sound setting and the menu to the other games. artist: whose page this is. */
export function BidGame({ artist }: { artist?: string }) {
  const sound = useSoundSetting();
  // Off unless the site is built with a counter code (see playCounter.ts).
  useEffect(() => countPlay('visit'), []);
  return <BiddingWar catalogs={CATALOGS} sound={sound} siteUrl={siteBaseUrl} menu={<><ModeMenu /><Small /></>} artist={artist} />;
}

function Small() {
  return (
    <footer className="pb-2 text-center text-xs text-zinc-400">
      <p>Fan-made game, not affiliated with any artist or label.</p>
      <p className="flex justify-center gap-2">
        <Link href="/privacy/" prefetch={false} className="flex min-h-11 items-center px-3 underline underline-offset-4">Privacy</Link>
        <Link href="/terms/" prefetch={false} className="flex min-h-11 items-center px-3 underline underline-offset-4">Terms</Link>
      </p>
    </footer>
  );
}
