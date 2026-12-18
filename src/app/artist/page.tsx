import type { Metadata } from 'next';
import { ArtistModeGame } from '@/components/artistMode/ArtistModeGame';

export const metadata: Metadata = {
  title: 'Artist mode',
  description: "Draft one artist's songs on a budget, then see who sells more in the first week.",
};

export default function ArtistModePage() {
  return <ArtistModeGame />;
}
