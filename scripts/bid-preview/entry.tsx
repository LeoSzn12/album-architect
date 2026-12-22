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
      home={<span className="text-[13px] font-bold text-zinc-300">Draft of the bidding war</span>}
    />
  );
}

createRoot(document.getElementById('root')!).render(<Preview />);
