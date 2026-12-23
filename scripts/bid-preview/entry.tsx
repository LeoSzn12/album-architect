import { useState } from 'react';
import { createRoot } from 'react-dom/client';
import { BiddingWar } from '@/components/biddingWar/BiddingWar';
import { ARTIST_CATALOGS } from '@/data/artistCatalogs';
import { playableCatalog } from '@/lib/artistMode/songCheck';
import '@/app/globals.css';

const CATALOGS = ARTIST_CATALOGS.map(playableCatalog);

function Preview() {
  const [enabled, setEnabled] = useState(true);
  return (
    <BiddingWar
      catalogs={CATALOGS}
      sound={{ enabled, toggle: () => setEnabled((on) => !on) }}
      siteUrl={() => null}
      note={process.env.NEXT_PUBLIC_STATIC_SITE === '1' ? undefined : "Songs can't play on this page, so beats stand in"}
    />
  );
}

createRoot(document.getElementById('root')!).render(<Preview />);
