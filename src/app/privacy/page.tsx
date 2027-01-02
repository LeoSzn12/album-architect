import type { Metadata } from 'next';
import { CONTACT_URL, LEGAL_UPDATED, LegalPage } from '@/components/legal/LegalPage';
import { counterCode } from '@/lib/playCounter';
import { FULL_PLAYERS, REAL_COVERS, SONG_CLIPS } from '@/lib/realMedia';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What First Week keeps on your device and what it loads from other services.',
};

/** Covers or clips come from the music stores in this build. */
const STORES = REAL_COVERS || SONG_CLIPS;

// This page describes the web game as published on GitHub Pages (the static
// build: no server, no accounts, no AI calls). If a server version with
// sign-in or AI scoring ever goes live, this page has to be updated first.
// The play counter is set when the site is built, so this page says exactly
// what the published game does: one version with the counter, one without.
// The same goes for covers and clips, which have switches of their own.
export default function PrivacyPage() {
  const counterOn = counterCode() !== null;
  return (
    <LegalPage title="Privacy" updated={LEGAL_UPDATED}>
      <p>
        First Week is a free music game. The web version has no accounts and no ads
        {counterOn
          ? ', and its only analytics is a simple, cookie-free play counter (described below).'
          : ' and no analytics.'}{' '}
        It doesn&apos;t ask for your email or any other contact details.
      </p>

      <h2>What stays on your device</h2>
      <p>
        The game saves your progress in your browser&apos;s local storage, on your own device. That
        includes your current draft, your past results and scores, your daily streak, the name
        you choose to show friends, and any library favorites or tags. None of it is sent to us.
        Clearing your browser&apos;s site data deletes it, and we can&apos;t restore it.
      </p>
      <p>
        When you open a friend&apos;s challenge link, the score to beat and your friend&apos;s
        name are saved on your device too, so the game can show who&apos;s ahead.
      </p>

      <h2>What you share</h2>
      <p>
        When you tap Send the challenge or Copy text, the game makes a link with the
        game&apos;s song pool, your first-week number and the name you chose, if you set one.
        Send the challenge can also attach a story image of your album: its covers, tracklist,
        number and that name. The image is made on your device. Both go only where you send
        them, and anyone you send them to can see that name and number.
      </p>

      <h2>Other services the game loads</h2>
      <ul>
        <li>
          <strong>GitHub</strong> hosts the site. Like any web host, it can see your IP address
          and browser details when pages load. See{' '}
          <a href="https://docs.github.com/site-policy/privacy-policies/github-general-privacy-statement" rel="noopener noreferrer">
            GitHub&apos;s privacy statement
          </a>
          .
        </li>
        {STORES && <>
        <li>
          <strong>Apple</strong> supplies most cover art and the 30-second song previews. When a
          game shows or plays a song whose cover or preview it doesn&apos;t have yet, your browser
          asks Apple&apos;s search service for it, which sends Apple the song, album and artist
          names and your IP address. See{' '}
          <a href="https://www.apple.com/legal/privacy/" rel="noopener noreferrer">Apple&apos;s privacy policy</a>.
        </li>
        <li>
          <strong>Deezer</strong> supplies some cover art, loaded from its image servers. When Apple
          has no cover or preview for a song, your browser asks Deezer&apos;s search service for
          one, which sends Deezer the same names and your IP address. Deezer&apos;s own privacy policy applies.
        </li>
        {FULL_PLAYERS && (
          <li>
            <strong>YouTube and Spotify</strong> players load only if you choose to play a full
            song through them. Their own privacy policies and cookies apply.
          </li>
        )}
        </>}
      </ul>
      {!STORES && (
        <p>
          The game doesn&apos;t load covers, song clips or players from any music service. It draws
          its own sleeves and makes its own sounds.
        </p>
      )}
      <p>
        Links to Apple Music, Spotify or YouTube open those sites, and their policies apply there.
      </p>

      {counterOn && (
        <>
          <h2>Play counter</h2>
          <p>
            To see how many people play, the game counts a few moments: opening the site, starting
            a game, finishing one, opening, playing, sending or answering a challenge link, and playing
            the daily two or seven days in a row. Each count goes to{' '}
            <a href="https://www.goatcounter.com/help/privacy" rel="noopener noreferrer">GoatCounter</a>,
            a privacy-friendly counting service, as a tiny image request.
          </p>
          <p>
            A count says only which moment happened and, for a visit, the site you came from (its
            address, not the full link). It never includes your name, your songs, your scores or
            your challenge links, and it doesn&apos;t use cookies or anything saved on your device.
            Like any web request, it shows GoatCounter your IP address and browser type, which it
            uses to count visits and work out your country. GoatCounter says it doesn&apos;t store
            IP addresses. If your browser sends a Do Not Track or Global Privacy Control signal, the
            game doesn&apos;t count you at all.
          </p>
        </>
      )}

      <h2>Cookies</h2>
      <p>
        The game itself doesn&apos;t set cookies{counterOn ? ', and neither does its play counter' : ''}.
        {FULL_PLAYERS && ' YouTube or Spotify may, if you use their players.'}
      </p>

      <h2>Children</h2>
      <p>
        The game doesn&apos;t knowingly collect personal information from anyone, including
        children. Everything it saves stays on the device.
      </p>

      <h2>Changes and questions</h2>
      <p>
        If this changes, we&apos;ll update this page and the date at the top. Questions can go to
        the <a href={CONTACT_URL} rel="noopener noreferrer">project&apos;s GitHub page</a>.
      </p>
    </LegalPage>
  );
}
