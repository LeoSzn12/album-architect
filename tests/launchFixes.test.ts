import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
import { describe, test } from 'node:test';
import { buildChallengeInvite, friendChallengeLink, parseChallengeInvite } from '../src/lib/challengeInvite.ts';
import { cleanChallengerName, DEFAULT_PLAYER_NAME, friendChallengeMessage } from '../src/lib/firstWeek/weekOneChallenge.ts';
import { generateCandidatePool, dedupeArtists } from '../src/lib/candidateSelector.ts';
import { SONG_LIBRARY } from '../src/data/songs.ts';
import { previewUrls, PREVIEW_IMAGE } from '../src/lib/siteMetadata.ts';
import { shouldScrollToRound, ROUND_SCROLL_HEADER_OFFSET } from '../src/lib/roundScroll.ts';
import type { CandidateContext, SlotId, Song } from '../src/types/draft.ts';

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');
const exists = (path: string) => existsSync(new URL(`../${path}`, import.meta.url));
const SITE = 'https://leoszn12.github.io/album-architect';
const settings = { mode: 'draft', difficulty: 'standard', era: 'all', theme: 'standard' } as const;

function context(slotId: SlotId, seed: string, extra: Partial<CandidateContext> = {}): CandidateContext {
  return {
    slotId, era: 'all', seed, rerollIndex: 0,
    draftedSongIds: [], draftedArtists: [], recentlyShownSongIds: [], recentlyShownArtists: [],
    ...extra,
  };
}

describe('1. Challenge a friend', () => {
  test('after a finished draft the link carries that draft, the score to beat and the name', () => {
    const link = friendChallengeLink(SITE, settings, {
      finishedSeed: 'ARCH-FIN1', unitsToBeat: 412345.6, freshSeed: 'ARCH-NEW1', from: 'Leo',
    });
    assert.equal(link.kind, 'beat');
    assert.equal(link.seed, 'ARCH-FIN1');
    assert.ok(link.url.startsWith(`${SITE}/album/?`), link.url);
    assert.deepEqual(parseChallengeInvite(link.url), { ...settings, seed: 'ARCH-FIN1', toBeat: 412346, from: 'Leo' });
  });

  test('before a draft is finished it falls back to new songs with no score', () => {
    for (const options of [
      { finishedSeed: null, unitsToBeat: 5000, freshSeed: 'ARCH-NEW1' },
      { finishedSeed: 'ARCH-FIN1', unitsToBeat: 0, freshSeed: 'ARCH-NEW1' },
    ]) {
      const link = friendChallengeLink(SITE, settings, options);
      assert.equal(link.kind, 'fresh');
      const parsed = parseChallengeInvite(link.url);
      assert.equal(parsed?.seed, 'ARCH-NEW1');
      assert.equal(parsed?.toBeat, undefined);
    }
  });

  test('the friend gets the same first-round songs as the challenger', () => {
    const invite = parseChallengeInvite(friendChallengeLink(SITE, settings, {
      finishedSeed: 'ARCH-SAME', unitsToBeat: 1000, freshSeed: 'ARCH-OTHER',
    }).url)!;
    const challenger = generateCandidatePool(context('cinematic-intro', 'ARCH-SAME'), 4).map((s) => s.id);
    const friend = generateCandidatePool(context('cinematic-intro', invite.seed), 4).map((s) => s.id);
    assert.deepEqual(friend, challenger);
  });

  test('names are cleaned, capped and never sent when left as the default', () => {
    assert.equal(cleanChallengerName('  Leo   Szn '), 'Leo Szn');
    assert.equal(cleanChallengerName('<script>alert(1)</script>'), 'scriptalert1script');
    assert.equal(cleanChallengerName('x'.repeat(40))?.length, 24);
    assert.equal(cleanChallengerName(DEFAULT_PLAYER_NAME), undefined);
    assert.equal(cleanChallengerName(''), undefined);
    const url = buildChallengeInvite(SITE, { ...settings, seed: 'ARCH-A', toBeat: 10, from: DEFAULT_PLAYER_NAME });
    assert.doesNotMatch(url, /by=/);
    // A name without a score is dropped, so a link cannot show a name with nothing to beat.
    assert.equal(parseChallengeInvite('?seed=ARCH-A&by=Leo')?.from, undefined);
  });

  test('the share message names the challenger and the score', () => {
    assert.equal(
      friendChallengeMessage({ name: 'Leo', unitsLabel: '412K', url: 'https://x.test/' }),
      'Leo sold 412K in First Week. Beat it with the same songs: https://x.test/',
    );
    assert.match(friendChallengeMessage({ unitsLabel: '412K', url: 'u' }), /^I sold 412K/);
  });

  test('the Challenge a friend screen builds its link with friendChallengeLink', () => {
    const modal = read('src/components/PlayAgainstFriendsModal.tsx');
    assert.match(modal, /friendChallengeLink\(/);
    assert.doesNotMatch(modal, /buildChallengeInvite\(/);
  });
});

describe('3. Link previews', () => {
  test('preview addresses are full and keep the GitHub Pages path', () => {
    assert.deepEqual(previewUrls(`${SITE}/`, '/album-architect'), {
      pageUrl: `${SITE}/`,
      imageUrl: `${SITE}/og-image.png`,
      iconUrl: '/album-architect/icon.svg',
    });
    assert.equal(previewUrls(undefined, '').iconUrl, '/icon.svg');
  });

  test('the preview picture is a 1200 x 630 PNG and the tab icon is a public file', () => {
    const png = readFileSync(new URL(`../public/${PREVIEW_IMAGE.file}`, import.meta.url));
    assert.equal(png.subarray(1, 4).toString('ascii'), 'PNG');
    assert.equal(png.readUInt32BE(16), 1200);
    assert.equal(png.readUInt32BE(20), 630);
    assert.ok(png.length < 300_000, 'preview picture should stay small');
    assert.ok(exists('public/icon.svg'));
    assert.ok(!exists('src/app/icon.svg'), 'the app-router icon ignored the base path');
  });

  test('the live build sets the site address and checks the page head before publishing', () => {
    const pages = read('.github/workflows/pages.yml');
    assert.match(pages, /actions\/configure-pages@v5/);
    assert.match(pages, /NEXT_BASE_PATH: \$\{\{ steps\.site\.outputs\.path \}\}/);
    assert.match(pages, /NEXT_PUBLIC_SITE_URL: \$\{\{ steps\.site\.outputs\.url \}\}/);
    assert.match(pages, /check-static-head\.mjs/);
    const layout = read('src/app/layout.tsx');
    assert.match(layout, /previewUrls\(/);
  });
});

describe('4. Phone flow between rounds', () => {
  const offset = ROUND_SCROLL_HEADER_OFFSET;
  test('scrolls when the next round is hidden above or far down the screen', () => {
    assert.equal(shouldScrollToRound({ sectionTop: -600, viewportHeight: 800, headerOffset: offset }), true);
    assert.equal(shouldScrollToRound({ sectionTop: 40, viewportHeight: 800, headerOffset: offset }), true);
    assert.equal(shouldScrollToRound({ sectionTop: 700, viewportHeight: 800, headerOffset: offset }), true);
  });

  test('leaves the page alone when the round is already in view or the size is unknown', () => {
    assert.equal(shouldScrollToRound({ sectionTop: 120, viewportHeight: 800, headerOffset: offset }), false);
    assert.equal(shouldScrollToRound({ sectionTop: Number.NaN, viewportHeight: 800, headerOffset: offset }), false);
    assert.equal(shouldScrollToRound({ sectionTop: 500, viewportHeight: 0, headerOffset: offset }), false);
  });

  test('the draft board uses it and hides the long round text on phones', () => {
    const board = read('src/components/DraftBoard.tsx');
    assert.match(board, /shouldScrollToRound\(/);
    assert.match(board, /ref=\{roundSectionRef\}/);
    assert.match(board, /prefers-reduced-motion/);
  });
});

describe('6. Privacy page and terms', () => {
  test('both pages exist and the home page links to them', () => {
    assert.ok(exists('src/app/privacy/page.tsx'));
    assert.ok(exists('src/app/terms/page.tsx'));
    const home = read('src/components/biddingWar/BidGame.tsx');
    assert.match(home, /href="\/privacy\/"/);
    assert.match(home, /href="\/terms\/"/);
  });

  test('the privacy page names the outside services the web game actually uses', () => {
    const privacy = read('src/app/privacy/page.tsx');
    for (const name of ['GitHub', 'Apple', 'Deezer', 'YouTube', 'Spotify']) assert.match(privacy, new RegExp(name));
    // The music stores are named as loading things only in a build that asks them.
    assert.match(privacy, /const STORES = REAL_COVERS \|\| SONG_CLIPS/);
    assert.match(privacy, /no accounts/);
  });

  test('the web build it describes really has no server or AI calls', () => {
    const build = read('scripts/build-static.sh');
    assert.match(build, /mv src\/app\/api "\$ASIDE\/api"/);
    assert.match(build, /NEXT_PUBLIC_STATIC_SITE=1/);
    assert.match(read('src/store/useDraftStore.ts'), /NEXT_PUBLIC_STATIC_SITE === '1'\) throw new Error\('static site: local scoring'\)/);
  });
});

describe('8. Song list', () => {
  const norm = (v: string) => v.toLowerCase().replace(/[^a-z0-9]/g, '');

  test('every song id is unique', () => {
    const ids = SONG_LIBRARY.map((s) => s.id);
    assert.equal(new Set(ids).size, ids.length);
  });

  test('no song is listed twice', () => {
    const keys = SONG_LIBRARY.map((s) => `${norm(s.title)}|${norm(s.artist)}`);
    const repeats = keys.filter((k, i) => keys.indexOf(k) !== i);
    assert.deepEqual(repeats, []);
  });

  test('credits and titles carry no slurs, and titles carry no artist prefix', () => {
    for (const song of SONG_LIBRARY) {
      const credits = [song.artist, song.rawArtistString, ...song.featuredArtists].join(' | ');
      assert.doesNotMatch(credits, /nigg/i, song.id);
      assert.doesNotMatch(song.title, /nigg/i, `${song.id} title is shown censored`);
      assert.ok(!song.title.startsWith(`${song.artist} - `), `${song.id} title repeats the artist`);
    }
  });

  test('SZA songs are not tagged Boom Bap', () => {
    for (const song of SONG_LIBRARY.filter((s) => s.artist === 'SZA')) {
      assert.doesNotMatch(song.genre, /boom bap/i, `${song.id} ${song.title}`);
    }
  });

  test('a round never shows two songs by the same artist when others are available', () => {
    const slots = [...new Set(SONG_LIBRARY.flatMap((s) => s.slots))];
    for (const slotId of slots) {
      for (let i = 0; i < 60; i++) {
        for (const budgetRemaining of [undefined, 3]) {
          const artists = generateCandidatePool(context(slotId, `ARCH-T${i}`, { budgetRemaining }), 4).map((s) => s.artist);
          assert.equal(new Set(artists).size, artists.length, `${slotId} ARCH-T${i}: ${artists.join(', ')}`);
        }
      }
    }
  });

  test('dedupeArtists swaps a repeat for the best song by a new artist', () => {
    const song = (id: string, artist: string) => ({ id, artist }) as Song;
    const pool = [song('a', 'SZA'), song('b', 'Drake'), song('c', 'SZA')];
    const ranked = [song('a', 'SZA'), song('d', 'Drake'), song('e', 'Frank Ocean'), song('f', 'Future')];
    assert.deepEqual(dedupeArtists(pool, ranked).map((s) => s.id), ['a', 'b', 'e']);
    // The song the player saw less recently is the one that stays.
    assert.deepEqual(dedupeArtists(pool, ranked, ['a']).map((s) => s.id), ['c', 'b', 'e']);
    // With nobody new to show, the round keeps its size.
    assert.deepEqual(dedupeArtists(pool, [song('g', 'SZA')]).map((s) => s.id), ['a', 'b', 'c']);
  });
});
