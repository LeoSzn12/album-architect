'use client';

import Link from 'next/link';
import { ChevronLeft } from 'lucide-react';
import { ARTIST_CATALOGS } from '@/data/artistCatalogs';
import { playableCatalog } from '@/lib/artistMode/songCheck';
import { siteBaseUrl } from '@/lib/siteUrl';
import { useDraftStore } from '@/store/useDraftStore';
import { BiddingWar } from './BiddingWar';

const CATALOGS = ARTIST_CATALOGS.map(playableCatalog);

/** Bidding war inside the site: the shared sound setting and the way back to artist mode. */
export function BidGame() {
  const enabled = useDraftStore((state) => state.audioEnabled);
  const toggle = useDraftStore((state) => state.toggleAudio);
  return (
    <BiddingWar
      catalogs={CATALOGS}
      sound={{ enabled, toggle }}
      siteUrl={siteBaseUrl}
      home={
        <Link href="/artist/" className="flex min-h-11 items-center gap-1 text-sm font-bold text-zinc-300 hover:text-white">
          <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Artist mode
        </Link>
      }
    />
  );
}
