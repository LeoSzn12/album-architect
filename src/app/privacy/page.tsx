import type { Metadata } from 'next';
import { CONTACT_URL, LEGAL_UPDATED, LegalPage } from '@/components/legal/LegalPage';

export const metadata: Metadata = {
  title: 'Privacy',
  description: 'What First Week keeps on your device and what it loads from other services.',
};

// This page describes the web game as published on GitHub Pages (the static
// build: no server, no accounts, no AI calls). If a server version with
// sign-in or AI scoring ever goes live, this page has to be updated first.
export default function PrivacyPage() {
  return (
    <LegalPage title="Privacy" updated={LEGAL_UPDATED}>
      <p>
        First Week is a free album-draft game. The web version has no accounts, no ads and no
        analytics. It doesn&apos;t ask for your email or any other contact details.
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
        When you tap Share, Copy or Send the challenge, the game makes a link with the
        game&apos;s song pool, your first-week number and the name you chose, if you set one.
        It goes only where you send it. Anyone with the link can see that name and number.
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
        <li>
          <strong>Apple</strong> supplies most cover art and the 30-second song previews. When
          you play a preview, your browser asks Apple&apos;s search service for that song, which
          sends Apple the song name and your IP address. See{' '}
          <a href="https://www.apple.com/legal/privacy/" rel="noopener noreferrer">Apple&apos;s privacy policy</a>.
        </li>
        <li>
          <strong>Deezer</strong> supplies some cover art, loaded from its image servers. When Apple
          has no preview for a song, your browser asks Deezer&apos;s search service for one, which
          sends Deezer the song name and your IP address. Deezer&apos;s own privacy policy applies.
        </li>
        <li>
          <strong>YouTube and Spotify</strong> players load only if you choose to play a full
          song through them. Their own privacy policies and cookies apply.
        </li>
      </ul>
      <p>
        Links to Apple Music, Spotify or YouTube open those sites, and their policies apply there.
      </p>

      <h2>Cookies</h2>
      <p>The game itself doesn&apos;t set cookies. YouTube or Spotify may, if you use their players.</p>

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
