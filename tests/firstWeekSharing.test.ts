import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { nextDraftSeed, isSoloSeed, makeSoloSeed } from '../src/lib/soloSeed.ts';
import { buildChallengeInvite, parseChallengeInvite, stripChallengeParams } from '../src/lib/challengeInvite.ts';
import { describePickFit } from '../src/lib/pickReveal.ts';
import { resultsHeadline } from '../src/lib/firstWeek/resultsHeadline.ts';
import { storyText, STORY_HEIGHT, STORY_WIDTH } from '../src/lib/firstWeek/shareImage.ts';
import { friendChallengeMessage } from '../src/lib/firstWeek/weekOneChallenge.ts';
import { formatUnits } from '../src/lib/firstWeek/ladder.ts';
import { cleanCounterCode, counterUrl, referrerSite } from '../src/lib/playCounter.ts';
import type { ReleaseResult } from '../src/lib/firstWeek/releaseSim.ts';

const source = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

// ── 1. A challenge applies only to the game started from its link ──

test('a new draft with no seed always gets a fresh solo pool, never the last seed', () => {
  const fresh = nextDraftSeed(undefined);
  assert.equal(fresh.isSolo, true);
  assert.ok(isSoloSeed(fresh.seed));
  assert.deepEqual(nextDraftSeed(null, () => 'SOLO-FIXED'), { seed: 'SOLO-FIXED', isSolo: true });
  assert.deepEqual(nextDraftSeed('ARCH-FRND'), { seed: 'ARCH-FRND', isSolo: false });
  assert.ok(isSoloSeed(makeSoloSeed()));
});

test('the store no longer carries a friend\'s seed into Play again or Restart', () => {
  const store = source('src/store/useDraftStore.ts');
  assert.match(store, /nextDraftSeed\(seed\)/);
  assert.doesNotMatch(store, /previousSeed && !isSoloSeed\(previousSeed\)/);
});

test('opening a challenge link takes the challenge out of the address', () => {
  const link = buildChallengeInvite('https://leoszn12.github.io/album-architect', {
    seed: 'ARCH-ABCD', mode: 'draft', difficulty: 'standard', era: 'all', theme: 'standard', toBeat: 416000, from: 'Leo',
  });
  assert.ok(parseChallengeInvite(link));
  const cleaned = stripChallengeParams(link);
  assert.equal(cleaned, 'https://leoszn12.github.io/album-architect/album/');
  assert.equal(parseChallengeInvite(cleaned!), null);
  // Other params stay; a plain address needs no change.
  assert.equal(stripChallengeParams('https://x.example/?seed=ARCH-ABCD&utm_source=x'), 'https://x.example/?utm_source=x');
  assert.equal(stripChallengeParams('https://x.example/'), null);
  assert.equal(stripChallengeParams('not a url'), null);
});

test('the page cleans the address and re-reads the friend\'s number per song pool', () => {
  const page = source('src/components/AlbumGame.tsx');
  assert.match(page, /stripChallengeParams\(window\.location\.href\)/);
  assert.match(page, /history\.replaceState/);
  assert.match(page, /readChallengeTarget\(draftSeed\)/);
});

// ── 2. Fit stays hidden until after the pick ──

test('cards no longer show fit % or a Best fit badge before the pick', () => {
  // Ignore comments: the card explains in a comment why the badge is gone.
  const card = source('src/components/DraftCard.tsx').replace(/\/\/.*$/gm, '').replace(/\/\*[\s\S]*?\*\//g, '');
  assert.doesNotMatch(card, /Best fit/);
  assert.doesNotMatch(card, /% fit/);
});

test('after a pick, the fit and its rank are revealed', () => {
  const options = [
    { id: 'a', title: 'Opener A', fit: 92 },
    { id: 'b', title: 'Opener B', fit: 85 },
    { id: 'c', title: 'Opener C', fit: 70 },
    { id: 'd', title: 'Opener D', fit: 64 },
  ];
  assert.deepEqual(describePickFit('a', options), { fit: 92, rank: 1, of: 4, text: '92% fit, the best of the 4 here' });
  assert.equal(describePickFit('b', options)?.text, '85% fit, the 2nd best of 4. Best was Opener A at 92%');
  assert.equal(describePickFit('d', options)?.rank, 4);
  assert.equal(describePickFit('zzz', options), null);
  assert.equal(describePickFit('a', [{ id: 'a', title: 'Only', fit: 90 }, { id: 'b', title: 'No score' }]), null);
});

// ── 3. One share button and a story image ──

const release = {
  finalUnits: 389000,
  milestone: { label: 'Gold debut' },
} as unknown as ReleaseResult;

test('the story image says the number, the headline, the tracklist and who to beat', () => {
  assert.equal(STORY_WIDTH, 1080);
  assert.equal(STORY_HEIGHT, 1920);
  const tracks = Array.from({ length: 10 }, (_, i) => ({ title: `Song ${i + 1}`, artist: `Artist ${i + 1}` }));
  const text = storyText({ release, tracks, headline: 'You outsold Vibe Curator by 27K', styleTitle: 'The Closer', label: "Today's Drop", from: 'Leo' });
  assert.equal(text.units, formatUnits(389000));
  assert.equal(text.headline, 'You outsold Vibe Curator by 27K');
  assert.equal(text.style, 'Style: The Closer');
  assert.equal(text.label, "Today's Drop");
  assert.equal(text.tracks.length, 9);
  assert.equal(text.tracks[0], '1. Song 1 · Artist 1');
  assert.equal(text.tracks[8], '+2 more');
  assert.equal(text.beat, `Beat Leo's ${formatUnits(389000)}`);
  const plain = storyText({ release, tracks: tracks.slice(0, 3) });
  assert.equal(plain.headline, 'Gold debut');
  assert.equal(plain.beat, `Beat my ${formatUnits(389000)}`);
  assert.equal(plain.style, null);
});

test('the challenge text carries the colored squares when given', () => {
  const url = 'https://leoszn12.github.io/album-architect/?seed=ARCH-ABCD';
  assert.equal(
    friendChallengeMessage({ name: 'Leo', unitsLabel: '389K', url, squares: '🟩🟩🟨🟥🟩🟩🟩' }),
    `Leo sold 389K in First Week 🟩🟩🟨🟥🟩🟩🟩. Beat it with the same songs: ${url}`,
  );
  assert.equal(
    friendChallengeMessage({ unitsLabel: '389K', url }),
    `I sold 389K in First Week. Beat it with the same songs: ${url}`,
  );
});

test('results have one challenge button and no separate share routes', () => {
  const panel = source('src/components/ReleaseWeekPanel.tsx');
  assert.match(panel, /Challenge a friend to beat/);
  assert.doesNotMatch(panel, /Share your first week/);
  assert.doesNotMatch(panel, /Copy text/);
  const critic = source('src/components/AICriticPanel.tsx');
  assert.doesNotMatch(critic, /Emoji recap/);
});

// ── 4. One clear headline ──

test('the results headline leads with the friend, then the rival, then the tier', () => {
  const rival = { name: 'Vibe Curator', units: 362000 };
  const friend = { units: 416000, from: 'Leo' };
  assert.deepEqual(resultsHeadline({ units: 389000, milestoneLabel: 'Gold debut', rival, friend }).tone, 'loss');
  assert.equal(resultsHeadline({ units: 389000, milestoneLabel: 'Gold debut', rival, friend }).title, `Leo still leads by ${formatUnits(27000)}`);
  assert.equal(resultsHeadline({ units: 450000, milestoneLabel: 'Gold debut', friend }).title, `You beat Leo's ${formatUnits(416000)}`);
  assert.equal(resultsHeadline({ units: 416000, milestoneLabel: 'Gold debut', friend: { units: 416000 } }).title, 'Dead even with your friend');
  assert.equal(resultsHeadline({ units: 389000, milestoneLabel: 'Gold debut', rival }).title, `You outsold Vibe Curator by ${formatUnits(27000)}`);
  assert.equal(resultsHeadline({ units: 300000, milestoneLabel: 'Gold debut', rival }).tone, 'loss');
  assert.deepEqual(resultsHeadline({ units: 300000, milestoneLabel: 'Gold debut' }), { title: 'Gold debut', detail: '', tone: 'neutral' });
});

test('a finished album no longer replays for returning visitors, and results have a way home', () => {
  const page = source('src/components/AlbumGame.tsx');
  assert.match(page, /onGoHome=\{handleGoHome\}/);
  assert.match(page, /celebrate=\{celebrateResults\}/);
  assert.match(page, /onSeeLastAlbum/);
  assert.match(page, /window\.scrollTo\(\{ top: 0/);
  const critic = source('src/components/AICriticPanel.tsx');
  assert.match(critic, /celebrate && !hasCelebratedRef\.current/);
});

// ── 5. Cookie-free play counter, off unless set ──

test('the counter is off without a valid code', () => {
  assert.equal(cleanCounterCode(undefined), null);
  assert.equal(cleanCounterCode(''), null);
  assert.equal(cleanCounterCode('evil.com/x'), null);
  assert.equal(cleanCounterCode('a'), null);
  assert.equal(cleanCounterCode(' First-Week '), 'first-week');
  assert.equal(counterUrl(null, 'visit'), null);
});

test('a count says only which moment happened', () => {
  const visit = new URL(counterUrl('first-week', 'visit', { referrer: 'https://x.com', nonce: 'n1' })!);
  assert.equal(visit.origin, 'https://first-week.goatcounter.com');
  assert.equal(visit.pathname, '/count');
  assert.deepEqual(Object.fromEntries(visit.searchParams), { p: '/', t: 'Visit', r: 'https://x.com', rnd: 'n1' });
  const sent = new URL(counterUrl('first-week', 'challenge-sent', { referrer: 'https://x.com', nonce: 'n2' })!);
  assert.deepEqual(Object.fromEntries(sent.searchParams), { p: 'challenge-sent', t: 'Challenge sent', e: 'true', rnd: 'n2' });
});

test('only the referring site goes with a visit, never its full link or our own address', () => {
  assert.equal(referrerSite('https://t.co/abc123?x=1'), 'https://t.co');
  assert.equal(referrerSite('https://leoszn12.github.io/album-architect/?by=Leo', 'https://leoszn12.github.io'), null);
  assert.equal(referrerSite(''), null);
  assert.equal(referrerSite('javascript:alert(1)'), null);
});

test('the privacy page follows the counter setting', () => {
  const privacy = source('src/app/privacy/page.tsx');
  assert.match(privacy, /counterCode\(\)/);
  assert.match(privacy, /Play counter/);
  assert.match(privacy, /no analytics/);
  const workflow = source('.github/workflows/pages.yml');
  assert.match(workflow, /NEXT_PUBLIC_GOATCOUNTER_CODE: \$\{\{ vars\.GOATCOUNTER_CODE \}\}/);
});
