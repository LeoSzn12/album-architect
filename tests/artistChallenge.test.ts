import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

import { ARTIST_CATALOGS, getArtistCatalog } from '../src/data/artistCatalogs.ts';
import {
  artistChallengeHeadline,
  buildArtistChallengeUrl,
  challengeFromMatch,
  challengePick,
  challengeProblemMessage,
  computerMatchAfterChallenge,
  decodeArtistChallenge,
  encodeArtistChallenge,
  finishChallenge,
  loadArtistChallenge,
  readArtistChallenge,
  rematchChallenge,
  rematchMatch,
  resolveArtistChallenge,
  startChallengeMatch,
  stripArtistChallengeParams,
  type ArtistChallenge,
  type ResolvedArtistChallenge,
} from '../src/lib/artistMode/artistChallenge.ts';
import {
  artistShareFileName,
  artistSquares,
  artistStoryText,
  formatArtistShareText,
  notAffiliatedLine,
  renderArtistShareImage,
  STORY_HEIGHT,
  STORY_WIDTH,
} from '../src/lib/artistMode/artistShare.ts';
import { dealMarket } from '../src/lib/artistMode/market.ts';
import { ARTIST_BUDGET, ARTIST_ROLES, songPrice } from '../src/lib/artistMode/rules.ts';
import {
  finishMatch,
  isDraftDone,
  playerPick,
  startMatch,
  suggestions,
  type ArtistMatch,
  type ArtistMatchResult,
} from '../src/lib/artistMode/session.ts';
import { formatUnits } from '../src/lib/firstWeek/ladder.ts';

const BASE = 'https://leoszn12.github.io/album-architect';
const kanye = getArtistCatalog('kanye-west')!;

/** Narrowing helpers that don't depend on assert's type signatures. */
function must<T>(value: T | null | undefined, message = 'expected a value'): T {
  if (value === null || value === undefined) throw new Error(message);
  return value;
}
function okValue<T>(parsed: { ok: true; value: T } | { ok: false; problem: string } | null): T {
  if (!parsed || !parsed.ok) throw new Error(`expected ok, got ${JSON.stringify(parsed)}`);
  return parsed.value;
}

/** Plays a whole computer match by always taking the first suggestion. */
function playCpuMatch(catalog = kanye, seed = 'abc123-xyz', level: 'easy' | 'normal' | 'hard' = 'normal'): { match: ArtistMatch; result: ArtistMatchResult } {
  let match = startMatch(catalog, level, new Date(2027, 0, 13), seed);
  while (!isDraftDone(match)) {
    const next = suggestions(match)[0];
    assert.ok(next, `no suggestion in round ${match.round}`);
    match = playerPick(match, next.song.id);
  }
  return { match, result: must(finishMatch(match), 'match did not finish') };
}

/** Plays the friend's side of a challenge the same way. */
function playChallenge(resolved: ResolvedArtistChallenge, match = startChallengeMatch(resolved)): ArtistMatch {
  let current = match;
  while (!isDraftDone(current)) {
    const next = suggestions(current)[0];
    assert.ok(next, `no suggestion in round ${current.round}`);
    current = challengePick(current, resolved.picks, next.song.id);
  }
  return current;
}

function senderChallenge(from = 'Leo'): { match: ArtistMatch; result: ArtistMatchResult; challenge: ArtistChallenge; url: string } {
  const { match, result } = playCpuMatch();
  const challenge = must(challengeFromMatch(match, result, from));
  return { match, result, challenge, url: buildArtistChallengeUrl(BASE, challenge) };
}

function resolvedFrom(url: string): ResolvedArtistChallenge {
  return okValue(loadArtistChallenge(url, ARTIST_CATALOGS));
}

/** Rewrites one dotted field of the c value. */
function editLink(url: string, field: number, value: string): string {
  const parsed = new URL(url);
  const parts = parsed.searchParams.get('c')!.split('.');
  parts[field] = value;
  parsed.searchParams.set('c', parts.join('.'));
  return parsed.toString();
}

// ── 1. The link ──

test('a finished match becomes a short, readable /artist/ link that round-trips', () => {
  const { match, challenge, url } = senderChallenge();
  const parsed = new URL(url);
  assert.equal(parsed.pathname, '/album-architect/artist/');
  assert.equal(parsed.searchParams.get('by'), 'Leo');
  const c = parsed.searchParams.get('c')!;
  assert.match(c, /^1\.kanye-west\.\d{4}-W\d{2}\.[a-z0-9-]+\.n\.\d\.\d+\.[a-z0-9_-]+$/);
  assert.ok(url.length < 400, `link is ${url.length} characters`);
  assert.equal(challenge.weekKey, match.weekKey);
  assert.equal(challenge.matchSeed, match.matchSeed);
  assert.deepEqual(challenge.songIds, ARTIST_ROLES.map((role) => match.player.find((pick) => pick.role === role.id)!.song.id));
  assert.equal(challenge.leadSingleId, match.leadSingleId);

  const back = readArtistChallenge(url);
  assert.deepEqual(okValue(back), challenge);
  assert.deepEqual(readArtistChallenge(`?${parsed.searchParams.toString()}`), back);
  assert.deepEqual(readArtistChallenge(parsed.searchParams), back);
  assert.equal(encodeArtistChallenge(okValue(back)), c);
});

test('the base path is kept with or without a trailing slash, and a blank name is left out', () => {
  const { challenge } = senderChallenge();
  const noName = { ...challenge, from: undefined };
  assert.equal(buildArtistChallengeUrl(`${BASE}/`, noName), buildArtistChallengeUrl(BASE, noName));
  assert.ok(!new URL(buildArtistChallengeUrl(BASE, noName)).searchParams.has('by'));
  assert.ok(buildArtistChallengeUrl('http://localhost:3000', noName).startsWith('http://localhost:3000/artist/?c=1.'));
});

test('a name in the link is cleaned before it is shown', () => {
  const { url } = senderChallenge();
  const parsed = new URL(url);
  parsed.searchParams.set('by', '<img src=x onerror=alert(1)>Leo the Great Producer of All');
  const loaded = okValue(readArtistChallenge(parsed.toString()));
  assert.ok(!/[<>=()]/.test(loaded.from ?? ''));
  assert.ok((loaded.from ?? '').length <= 24);
});

test('opening the link cleans the address so a reload starts a normal game', () => {
  const { url } = senderChallenge();
  assert.equal(stripArtistChallengeParams(url), `${BASE}/artist/`);
  assert.equal(stripArtistChallengeParams(`${url}&utm_source=x`), `${BASE}/artist/?utm_source=x`);
  assert.equal(stripArtistChallengeParams(`${BASE}/artist/`), null);
  assert.equal(stripArtistChallengeParams('not a url'), null);
});

// ── 2. The friend's device checks and rescores ──

test('the friend rescores the album locally and gets the sender\'s number', () => {
  const { result, url } = senderChallenge();
  const resolved = resolvedFrom(url);
  assert.equal(resolved.units, result.player.units);
  assert.equal(resolved.claimMatches, true);
  assert.equal(resolved.replayable, true);
  assert.equal(resolved.rivalName, 'Leo');
  assert.equal(resolved.picks.length, 7);
  assert.deepEqual(resolved.picks.map((pick) => pick.role), ARTIST_ROLES.map((role) => role.id));
});

test('edited units in the link are ignored: the rescore wins', () => {
  const { result, url } = senderChallenge();
  const resolved = resolvedFrom(editLink(url, 6, '9999999'));
  assert.equal(resolved.units, result.player.units);
  assert.equal(resolved.claimMatches, false);
});

test('an album over the $22 budget is refused', () => {
  const { url } = senderChallenge();
  const priciest = [...kanye.songs].sort((a, b) => songPrice(b) - songPrice(a)).slice(0, 7);
  assert.ok(priciest.reduce((sum, song) => sum + songPrice(song), 0) > ARTIST_BUDGET);
  const slugs = priciest.map((song) => song.id.slice('kanye-west:'.length)).join('_');
  const loaded = loadArtistChallenge(editLink(url, 7, slugs), ARTIST_CATALOGS);
  assert.deepEqual(loaded, { ok: false, problem: 'over-budget' });
});

test('repeated, unknown and wrong-artist songs are refused', () => {
  const { url } = senderChallenge();
  const c = new URL(url).searchParams.get('c')!;
  const slugs = c.split('.')[7].split('_');
  const doubled = [slugs[0], slugs[0], ...slugs.slice(2)].join('_');
  assert.deepEqual(loadArtistChallenge(editLink(url, 7, doubled), ARTIST_CATALOGS), { ok: false, problem: 'duplicate-song' });
  const unknown = ['a-song-that-is-not-there', ...slugs.slice(1)].join('_');
  assert.deepEqual(loadArtistChallenge(editLink(url, 7, unknown), ARTIST_CATALOGS), { ok: false, problem: 'unknown-song' });
  // Kanye's songs under Drake's name don't exist in Drake's catalog.
  assert.deepEqual(loadArtistChallenge(editLink(url, 1, 'drake'), ARTIST_CATALOGS), { ok: false, problem: 'unknown-song' });
  assert.deepEqual(loadArtistChallenge(editLink(url, 1, 'nobody-here'), ARTIST_CATALOGS), { ok: false, problem: 'unknown-artist' });
});

test('bad, cut-off and future links fail with a reason and never throw', () => {
  const { url } = senderChallenge();
  const c = new URL(url).searchParams.get('c')!;
  assert.equal(loadArtistChallenge(`${BASE}/artist/`, ARTIST_CATALOGS), null);
  assert.equal(loadArtistChallenge('', ARTIST_CATALOGS), null);
  assert.deepEqual(decodeArtistChallenge(null), { ok: false, problem: 'missing' });
  assert.deepEqual(decodeArtistChallenge(c.slice(0, c.length - 12)), { ok: false, problem: 'malformed' });
  assert.deepEqual(decodeArtistChallenge(c.replace(/^1\./, '2.')), { ok: false, problem: 'newer-version' });
  assert.deepEqual(decodeArtistChallenge(c.replace(/^1\./, '0.')), { ok: false, problem: 'malformed' });
  assert.deepEqual(decodeArtistChallenge('x'.repeat(5000)), { ok: false, problem: 'malformed' });
  for (const [field, value] of [[2, '2027-W99'], [2, 'tuesday'], [3, 'bad seed!'], [4, 'x'], [5, '7'], [5, 'a'], [6, '-5'], [6, '99999999999']] as const) {
    const edited = editLink(url, field, value);
    const loaded = loadArtistChallenge(edited, ARTIST_CATALOGS);
    assert.deepEqual(loaded, { ok: false, problem: 'malformed' }, `field ${field} = ${value}`);
  }
  // Random junk: always a result, never an exception.
  let state = 7;
  const chars = 'abcdefghijklmnopqrstuvwxyz0123456789.-_W~%';
  for (let i = 0; i < 300; i++) {
    let junk = '';
    const length = 1 + (i % 120);
    for (let j = 0; j < length; j++) {
      state = (state * 1103515245 + 12345) % 2147483648;
      junk += chars[state % chars.length];
    }
    const outcome = loadArtistChallenge(`?c=${encodeURIComponent(junk)}`, ARTIST_CATALOGS);
    assert.ok(outcome === null || outcome.ok === false || outcome.ok === true);
  }
  for (const problem of ['missing', 'malformed', 'newer-version', 'unknown-artist', 'unknown-song', 'duplicate-song', 'over-budget'] as const) {
    assert.ok(challengeProblemMessage(problem).length > 20);
  }
});

test('an album the computer would have blocked still plays but is marked as not replayable', () => {
  const { match, result, challenge } = senderChallenge();
  const cpuSong = match.rival[0].song;
  const swapRound = ARTIST_ROLES.findIndex((role) => role.id !== match.rival[0].role && !challenge.songIds.includes(cpuSong.id));
  const songIds = [...challenge.songIds];
  const removed = songIds[swapRound];
  songIds[swapRound] = cpuSong.id;
  const total = songIds.reduce((sum, id) => sum + songPrice(kanye.songs.find((song) => song.id === id)!), 0);
  assert.ok(total <= ARTIST_BUDGET, 'test setup: swap stays in budget');
  const edited = { ...challenge, songIds, leadSingleId: challenge.leadSingleId === removed ? cpuSong.id : challenge.leadSingleId };
  const resolved = okValue(resolveArtistChallenge(edited, ARTIST_CATALOGS));
  assert.equal(resolved.replayable, false);
  assert.notEqual(resolved.units, result.player.units);
});

test('an old link plays its own week\'s market, not today\'s', () => {
  const { url } = senderChallenge();
  const oldWeek = editLink(url, 2, '2026-W03');
  const resolved = resolvedFrom(oldWeek);
  const match = startChallengeMatch(resolved);
  const seed = resolved.challenge.matchSeed;
  assert.equal(match.weekKey, '2026-W03');
  assert.deepEqual(match.market, dealMarket(kanye, '2026-W03', seed));
  assert.equal(resolved.rescored.market.id, dealMarket(kanye, '2026-W03', seed).id);
});

// ── 3. The friend's draft: ghost snake ──

test('the sender\'s songs are off the board and appear as their picks in snake order', () => {
  const { url, challenge } = senderChallenge();
  const resolved = resolvedFrom(url);
  let match = startChallengeMatch(resolved);
  assert.equal(match.cpu.name, 'Leo');
  assert.equal(match.available.length, kanye.songs.length - 7);
  for (const id of challenge.songIds) assert.ok(!match.available.some((song) => song.id === id));

  // Trying to take one of the sender's songs does nothing.
  assert.equal(challengePick(match, resolved.picks, challenge.songIds[3]), match);

  // Snake: you, Leo Leo, you you, ... so after your first pick Leo has taken rounds 1 and 2.
  match = challengePick(match, resolved.picks, suggestions(match)[0].song.id);
  assert.equal(match.round, 1);
  assert.equal(match.rival.length, 2);
  assert.deepEqual(match.rivalJustTook.map((pick) => pick.song.id), challenge.songIds.slice(0, 2));
  match = challengePick(match, resolved.picks, suggestions(match)[0].song.id);
  assert.equal(match.rivalJustTook.length, 0, 'you pick twice in a row on round 2');
  match = playChallenge(resolved, match);
  assert.deepEqual(match.rival.map((pick) => pick.song.id), challenge.songIds);
  assert.deepEqual(match.rival.map((pick) => pick.role), ARTIST_ROLES.map((role) => role.id));
  assert.equal(match.player.length, 7);
  const friendIds = new Set(match.player.map((pick) => pick.song.id));
  for (const id of challenge.songIds) assert.ok(!friendIds.has(id));
  assert.ok(match.player.reduce((sum, pick) => sum + songPrice(pick.song), 0) <= ARTIST_BUDGET);
});

test('results score both albums in the same week and seed, with the sender\'s own lead single', () => {
  const { url, result: senderResult } = senderChallenge();
  const resolved = resolvedFrom(url);
  const match = playChallenge(resolved);
  const outcome = must(finishChallenge(match, resolved));
  assert.equal(outcome.rival.units, senderResult.player.units);
  assert.equal(outcome.rival.leadSingleId, resolved.challenge.leadSingleId);
  assert.equal(outcome.margin, outcome.player.units - outcome.rival.units);
  assert.equal(outcome.playerWon, outcome.player.units > outcome.rival.units);
  assert.equal(finishChallenge(startChallengeMatch(resolved), resolved), null);
});

test('the headline says You vs the sender, win, tie or loss', () => {
  const win = artistChallengeHeadline({ youUnits: 450_000, themUnits: 412_000, rivalName: 'Leo' });
  assert.equal(win.versus, 'You vs Leo');
  assert.equal(win.title, `You beat Leo's ${formatUnits(412_000)}`);
  assert.equal(win.tone, 'win');
  assert.match(win.detail, /won by 38K/);
  assert.equal(artistChallengeHeadline({ youUnits: 400_000, themUnits: 412_000, rivalName: 'Leo' }).title, 'Leo still leads by 12K');
  assert.equal(artistChallengeHeadline({ youUnits: 400_000, themUnits: 400_000, rivalName: 'Your friend' }).title, 'Dead even with your friend');
  assert.equal(artistChallengeHeadline({ youUnits: 1, themUnits: 2, rivalName: 'Your friend' }).versus, 'You vs your friend');
});

test('Send my score back puts the sender in the same week and seed against the friend\'s album', () => {
  const { url } = senderChallenge();
  const resolved = resolvedFrom(url);
  const match = playChallenge(resolved);
  const outcome = must(finishChallenge(match, resolved));
  const reply = must(challengeFromMatch(match, outcome, 'Sam'));
  const replyUrl = buildArtistChallengeUrl(BASE, reply);
  const back = resolvedFrom(replyUrl);
  assert.equal(back.rivalName, 'Sam');
  assert.equal(back.challenge.weekKey, resolved.challenge.weekKey);
  assert.equal(back.challenge.matchSeed, resolved.challenge.matchSeed);
  assert.equal(back.units, outcome.player.units);
  assert.equal(back.claimMatches, true);
  // The friend's album was drafted with the sender's songs blocked, not against the computer.
  assert.equal(typeof back.replayable, 'boolean');
  // And the original sender can play it: Sam's songs are off their board.
  const senderSide = startChallengeMatch(back);
  for (const pick of match.player) assert.ok(!senderSide.available.some((song) => song.id === pick.song.id));
});

// ── 4. Rematches ──

test('a computer rematch keeps the artist and level with a new seed and an empty board', () => {
  const { match } = playCpuMatch(kanye, 'first-seed', 'hard');
  const again = rematchMatch(match, new Date(2027, 0, 20), 'second-seed');
  assert.equal(again.catalog.id, 'kanye-west');
  assert.equal(again.cpu.level, 'hard');
  assert.equal(again.matchSeed, 'second-seed');
  assert.equal(again.player.length, 0);
  assert.equal(again.round, 0);
  assert.equal(again.available.length, kanye.songs.length);
});

test('a challenge rematch keeps the same album to beat; Play the computer keeps the sender\'s level', () => {
  const { url } = senderChallenge();
  const resolved = resolvedFrom(url);
  const again = rematchChallenge(resolved);
  assert.equal(again.matchSeed, resolved.challenge.matchSeed);
  assert.equal(again.weekKey, resolved.challenge.weekKey);
  assert.equal(again.player.length, 0);
  assert.equal(finishChallenge(playChallenge(resolved, again), resolved)!.rival.units, resolved.units);
  const cpu = computerMatchAfterChallenge(resolved, new Date(2027, 0, 20), 'fresh');
  assert.equal(cpu.cpu.level, 'normal');
  assert.equal(cpu.cpu.name, 'Hitmaker');
  assert.equal(cpu.available.length, kanye.songs.length);
});

test('every artist can send and play a challenge', () => {
  for (const catalog of ARTIST_CATALOGS) {
    const { match, result } = playCpuMatch(catalog, `seed-${catalog.id}`);
    const url = buildArtistChallengeUrl(BASE, challengeFromMatch(match, result)!);
    const resolved = resolvedFrom(url);
    assert.equal(resolved.units, result.player.units, catalog.id);
    assert.equal(resolved.replayable, true, catalog.id);
    assert.ok(finishChallenge(playChallenge(resolved), resolved), catalog.id);
  }
});

// ── 5. Share text and story image ──

test('the share text shows my album, units, squares, the tracklist and the not-affiliated line', () => {
  const { match, result, url } = senderChallenge();
  const text = formatArtistShareText({
    artistName: 'Kanye West',
    picks: match.player,
    leadSingleId: match.leadSingleId,
    units: result.player.units,
    versus: { name: match.cpu.name, units: result.rival.units },
    url,
  });
  const lines = text.split('\n');
  assert.equal(lines[0], '📀 First Week · Artist mode');
  assert.equal(lines[1], `My Kanye West album: ${formatUnits(result.player.units)} first week`);
  assert.equal([...lines[2]].length, 7);
  assert.match(lines[3], result.playerWon ? /^🏆 Outsold Hitmaker by/ : /^(😤 Hitmaker outsold me by|🤝)/);
  for (const [index, pick] of match.player.entries()) assert.ok(lines.some((line) => line.startsWith(`${index + 1}. ${pick.song.title}`)));
  assert.ok(lines.some((line) => line.endsWith('★')), 'the lead single is starred');
  assert.ok(text.includes(url));
  assert.equal(lines[lines.length - 1], notAffiliatedLine('Kanye West'));
  assert.match(text, /Not affiliated with Kanye West/);
  assert.doesNotMatch(text, /official|certified|announc|leak|new album|out now|RIAA|Billboard/i);

  const plain = formatArtistShareText({ artistName: 'Drake', picks: match.player, leadSingleId: null, units: 300_000 });
  assert.match(plain, /Think you can outsell my Drake album\?/);
  assert.doesNotMatch(plain, /★/);
});

test('a friend result reads as a head-to-head', () => {
  const { match } = senderChallenge();
  const lost = formatArtistShareText({ artistName: 'Kanye West', picks: match.player, leadSingleId: null, units: 300_000, versus: { name: 'Leo', units: 350_000, isFriend: true } });
  assert.match(lost, /😤 Leo's album won by 50K/);
  const won = formatArtistShareText({ artistName: 'Kanye West', picks: match.player, leadSingleId: null, units: 400_000, versus: { name: 'Leo', units: 350_000, isFriend: true } });
  assert.match(won, /🏆 Beat Leo's album by 50K/);
});

test('the story card is 1080 x 1920 and says my album, the units, the tracklist and who to beat', async () => {
  assert.equal(STORY_WIDTH, 1080);
  assert.equal(STORY_HEIGHT, 1920);
  const { match, result } = senderChallenge();
  const input = {
    artistName: 'Kanye West',
    picks: match.player,
    leadSingleId: match.leadSingleId,
    units: result.player.units,
    versus: { name: match.cpu.name, units: result.rival.units },
    from: 'Leo',
  };
  const story = artistStoryText(input);
  assert.equal(story.title, 'My Kanye West album');
  assert.equal(story.units, formatUnits(result.player.units));
  assert.equal(story.tracks.length, 7);
  assert.deepEqual(story.tracks.map((track) => track.slot), ARTIST_ROLES.map((role) => role.name));
  assert.equal(story.tracks.filter((track) => track.lead).length, 1);
  assert.equal(story.beat, `Beat Leo's ${formatUnits(result.player.units)}`);
  assert.equal(story.squares, artistSquares(match.player));
  assert.match(story.disclaimer, /Not affiliated with Kanye West/);
  assert.deepEqual(story.tile, ['MY', 'KANYE WEST', 'ALBUM']);
  assert.equal(artistStoryText({ ...input, from: null, versus: null }).headline, 'Seven songs on a $22 budget');
  assert.equal(artistStoryText({ ...input, from: null }).beat, `Beat my ${formatUnits(result.player.units)}`);
  const all = JSON.stringify(story);
  assert.doesNotMatch(all, /official|certified|announc|leak|out now/i);
  assert.equal(artistShareFileName('Kendrick Lamar'), 'first-week-kendrick-lamar-album.png');
  // No canvas outside a browser: nothing to draw, no crash.
  assert.equal(await renderArtistShareImage(input), null);
});

test('the artist game reads a challenge link, clears it from the address and plays it', () => {
  const source = readFileSync(new URL('../src/components/artistMode/ArtistModeGame.tsx', import.meta.url), 'utf8');
  for (const needle of [
    'loadArtistChallenge(window.location.search',
    'stripArtistChallengeParams(window.location.href)',
    'history.replaceState',
    'Send my score back',
    'challengePick(',
    'finishChallenge(',
  ]) {
    assert.ok(source.includes(needle), `ArtistModeGame should use ${needle}`);
  }
});
