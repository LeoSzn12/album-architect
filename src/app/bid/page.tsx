import { BidGame } from '@/components/biddingWar/BidGame';
import { metadata as front } from '../page';

/** Outsell's first address. It is the front page now, and links to this one still open it. */
export const metadata = front;

export default function BidPage() {
  return <BidGame />;
}
