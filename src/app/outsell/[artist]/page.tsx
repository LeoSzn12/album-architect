import { BidGame } from '@/components/biddingWar/BidGame';
import { ARTIST_CATALOGS } from '@/data/artistCatalogs';
import { FIRST_WEEK_RECORDS } from '@/data/firstWeekRecords';
import { units } from '@/lib/biddingWar/challenge';
import { pageMetadata } from '@/lib/siteMetadata';

interface Props {
  params: Promise<{ artist: string }>;
}

/** One page per artist, so a link to a dare previews with their name and number. */
export const dynamicParams = false;
export const generateStaticParams = () => ARTIST_CATALOGS.map(({ id }) => ({ artist: id }));

export async function generateMetadata({ params }: Props) {
  const { artist } = await params;
  const { name } = ARTIST_CATALOGS.find(({ id }) => id === artist)!;
  const { album, year, units: sold } = FIRST_WEEK_RECORDS[artist];
  return pageMetadata({
    path: `/outsell/${artist}/`,
    title: `Can you outsell ${name}?`,
    description: `${units(sold)} in the first week of ${album}, ${year}. You get $20 and the same songs. Beat it.`,
    image: `og/${artist}.png`,
    imageAlt: `Can you outsell ${name}? ${units(sold)}, ${album}, ${year}.`,
  });
}

export default async function OutsellArtistPage({ params }: Props) {
  return <BidGame artist={(await params).artist} />;
}
