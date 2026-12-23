import type { Metadata } from 'next';
import { BidGame } from '@/components/biddingWar/BidGame';

export const metadata: Metadata = {
  title: 'Outsell them',
  description: "Hear a song, grab it before they do, and try to outsell the artist's real best first week.",
};

export default function BidPage() {
  return <BidGame />;
}
