import type { Metadata } from 'next';
import { BidGame } from '@/components/biddingWar/BidGame';

/** Unlisted: nothing in the game links here, and search engines are asked to leave it out. */
export const metadata: Metadata = {
  robots: { index: false, follow: false },
  title: 'Outsell them',
  description: "Name the song, grab it before they do, and try to outsell the artist's real best first week.",
};

export default function BidPage() {
  return <BidGame />;
}
