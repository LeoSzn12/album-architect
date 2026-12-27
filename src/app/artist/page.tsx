import { ArtistModeGame } from '@/components/artistMode/ArtistModeGame';
import { PREVIEW_IMAGE, pageMetadata } from '@/lib/siteMetadata';

export const metadata = pageMetadata({
  path: '/artist/',
  title: 'Artist mode · First Week',
  description: "Draft one artist's songs on a budget, then see who sells more in the first week.",
  image: PREVIEW_IMAGE.file,
  imageAlt: PREVIEW_IMAGE.alt,
});

export default function ArtistModePage() {
  return <ArtistModeGame />;
}
