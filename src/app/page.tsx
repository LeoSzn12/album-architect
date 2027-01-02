import { BidGame } from '@/components/biddingWar/BidGame';
import { OldAlbumLinks } from '@/components/OldAlbumLinks';
import { pageMetadata } from '@/lib/siteMetadata';

export const metadata = pageMetadata({
  path: '/',
  title: 'First Week: who can you outsell?',
  description: 'Drake did 1.04M in one week. You get $20 and the same songs. Can you outsell Drake?',
  image: 'og/outsell.png',
  imageAlt: 'Who can you outsell? Twelve artists, their real best first weeks, and $20.',
});

export default function Home() {
  return (
    <>
      <OldAlbumLinks />
      <BidGame />
    </>
  );
}
