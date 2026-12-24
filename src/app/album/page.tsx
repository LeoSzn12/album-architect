import { AlbumGame } from '@/components/AlbumGame';
import { PREVIEW_IMAGE, pageMetadata } from '@/lib/siteMetadata';

export const metadata = pageMetadata({
  path: '/album/',
  title: 'Album draft · First Week',
  description: 'Draft an album from real songs, drop it, and see how many you sell in week one. Can your friends outsell you?',
  image: PREVIEW_IMAGE.file,
  imageAlt: PREVIEW_IMAGE.alt,
});

export default function AlbumPage() {
  return <AlbumGame />;
}
