import type { Metadata } from 'next';
import { BidGame } from '@/components/biddingWar/BidGame';

export const metadata: Metadata = {
  title: 'Bidding war',
  description: "Outbid your friends for one artist's songs, fill five slots, then see whose album sells more.",
};

export default function BidPage() {
  return <BidGame />;
}
