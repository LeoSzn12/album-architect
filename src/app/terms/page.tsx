import type { Metadata } from 'next';
import { CONTACT_URL, LEGAL_UPDATED, LegalPage } from '@/components/legal/LegalPage';
import { REAL_COVERS, SONG_CLIPS } from '@/lib/realMedia';

/** Covers or clips come from the music stores in this build. */
const STORES = REAL_COVERS || SONG_CLIPS;

export const metadata: Metadata = {
  title: 'Terms',
  description: 'The short version of the rules for playing First Week.',
};

export default function TermsPage() {
  return (
    <LegalPage title="Terms" updated={LEGAL_UPDATED}>
      <p>By playing First Week, you agree to these terms. They&apos;re short on purpose.</p>

      <h2>A game, for fun</h2>
      <p>
        First Week is a free game. Sales numbers, chart places, scores and rivals in the game are
        made up by the game. They aren&apos;t real sales or chart data, and they aren&apos;t a
        review of any artist or song. The one exception is the number to beat in Outsell: that is
        the artist&apos;s biggest first week in the United States, as publicly reported.
      </p>

      <h2>Songs, artists and artwork</h2>
      <p>
        {STORES
          ? 'Song titles, artist names, cover art and previews belong to their owners.'
          : 'Song titles and artist names belong to their owners, and the game uses them only to name the songs.'}{' '}
        First Week isn&apos;t made by, sponsored by or connected to any artist, record label, Apple,
        Spotify, YouTube or Deezer.{' '}
        {STORES
          ? 'Previews and most artwork come from Apple, and the game links to Apple Music so you can hear full tracks there.'
          : 'The sleeves are drawn by the game and are not the real covers. To hear a song, the game links out to music services such as Apple Music.'}
      </p>

      <h2>Playing fair</h2>
      <ul>
        <li>Pick a name for challenge links that you&apos;d be fine with anyone seeing.</li>
        <li>Don&apos;t use the game or its links to harass anyone or to break the law.</li>
        <li>Don&apos;t try to break, overload or copy the site in ways that harm it or other players.</li>
      </ul>

      <h2>No guarantees</h2>
      <p>
        The game is offered as is. It may change, have bugs or go offline, and saved progress can
        be lost, for example when browser data is cleared. To the extent the law allows, we
        aren&apos;t responsible for losses that come from using it.
      </p>

      <h2>Changes</h2>
      <p>
        If these terms change, we&apos;ll update this page and the date at the top. Questions can go
        to the <a href={CONTACT_URL} rel="noopener noreferrer">project&apos;s GitHub page</a>.
      </p>
    </LegalPage>
  );
}
