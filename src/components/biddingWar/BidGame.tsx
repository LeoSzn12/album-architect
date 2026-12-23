'use client';

import { ARTIST_CATALOGS } from '@/data/artistCatalogs';
import { playableCatalog } from '@/lib/artistMode/songCheck';
import { siteBaseUrl } from '@/lib/siteUrl';
import { useDraftStore } from '@/store/useDraftStore';
import { BiddingWar } from './BiddingWar';
import { ModeMenu } from './ModeMenu';

const CATALOGS = ARTIST_CATALOGS.map(playableCatalog);

/** Bidding war inside the site: the shared sound setting and the menu to the other games. */
export function BidGame() {
  const enabled = useDraftStore((state) => state.audioEnabled);
  const toggle = useDraftStore((state) => state.toggleAudio);
  return (
    <BiddingWar
      catalogs={CATALOGS}
      sound={{ enabled, toggle }}
      siteUrl={siteBaseUrl}
      menu={<ModeMenu />}
    />
  );
}
