import assert from 'node:assert/strict';
import test from 'node:test';

import { ARTIST_CATALOGS, getArtistCatalog } from '../src/data/artistCatalogs.ts';
import {
  buildArtistChallengeUrl,
  challengeFromMatch,
  decodeArtistChallenge,
  encodeArtistChallenge,
  loadArtistChallenge,
  resolveArtistChallenge,
} from '../src/lib/artistMode/artistChallenge.ts';
import { ARTIST_BUDGET, ARTIST_ROLES, HAND_SIZE, RESHUFFLE_FEE, WILDCARD_FEE, songPrice, totalSpent } from '../src/lib/artistMode/rules.ts';
import { simulateArtistAlbum } from '../src/lib/artistMode/scoring.ts';
import { MIN_SONGS_PER_SLOT, judgeSongCheck, withoutMissingSongs } from '../src/lib/artistMode/songCheck.ts';
import {
  budgetLeft,
  canAfford,
  canReshuffle,
  canTake,
  canUseWildcard,
  chooseLeadSingle,
  finishMatch,
  handSongs,
  isDraftDone,
  playerMoney,
  playerPick,
  reshuffle,
  startMatch,
  suggestions,
  wildcardSongs,
  type ArtistMatch,
} from '../src/lib/artistMode/session.ts';
import { createSeededRandom } from '../src/lib/seededRandom.ts';

const kanye = getArtistCatalog('kanye-west')!;
const DATE = new Date(2027, 0, 13);
const slug = (value: string) => value.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

/** Songs people expect to find. Each artist's best-known songs, own and featured. */
const EXPECTED_HITS: Record<string, string[]> = {
  'beyonce': ['Crazy in Love', 'Single Ladies (Put a Ring on It)', 'Halo', 'Irreplaceable', 'Drunk in Love', 'Formation', 'Love On Top', "Texas Hold 'Em", 'Break My Soul', 'Cuff It', 'Say My Name', "'03 Bonnie & Clyde"],
  'drake': ["God's Plan", 'Hotline Bling', 'One Dance', 'Started from the Bottom', "Hold On, We're Going Home", 'Best I Ever Had', 'Sicko Mode', 'Work', 'In My Feelings', 'Nice for What', 'Passionfruit', 'Take Care'],
  'eminem': ['Lose Yourself', 'The Real Slim Shady', 'Without Me', 'Stan', 'Mockingbird', 'Love the Way You Lie', 'Not Afraid', 'Rap God', "'Till I Collapse", 'Forgot About Dre', 'Smack That', 'The Monster'],
  'j-cole': ['No Role Modelz', 'Middle Child', 'Work Out', 'Power Trip', 'Crooked Smile', 'Wet Dreamz', 'Love Yourz', 'Apparently', 'ATM', "Kevin's Heart", 'G.O.M.D.', 'First Person Shooter'],
  'jay-z': ['Empire State of Mind', '99 Problems', "Big Pimpin'", 'Crazy in Love', 'Ni**as in Paris', 'Hard Knock Life (Ghetto Anthem)', 'Izzo (H.O.V.A.)', 'Run This Town', 'Dirt Off Your Shoulder', 'Umbrella', "Can't Knock the Hustle", 'Otis'],
  'kanye-west': ['Gold Digger', 'Stronger', 'Heartless', 'POWER', 'All of the Lights', 'Runaway', 'Ni**as in Paris', 'Slow Jamz', 'Jesus Walks', 'Touch the Sky', 'Flashing Lights', 'Famous'],
  'kendrick-lamar': ['HUMBLE.', 'Alright', 'Not Like Us', 'Swimming Pools (Drank)', 'Money Trees', 'DNA.', 'King Kunta', 'luther', "Bitch, Don't Kill My Vibe", 'All the Stars', 'Like That', 'Poetic Justice'],
  'morgan-wallen': ['Last Night', 'Whiskey Glasses', 'Wasted on You', "Chasin' You", 'You Proof', 'Thought You Should Know', 'Sand in My Boots', 'Love Somebody', 'Lies Lies Lies', 'I Had Some Help', '7 Summers', 'More Than My Hometown'],
  'sza': ['Kill Bill', 'Snooze', 'Good Days', 'Saturn', 'All the Stars', 'Luther', 'Kiss Me More', 'The Weekend', 'Love Galore', 'I Hate U', 'Broken Clocks', 'Shirt'],
  'taylor-swift': ['Shake It Off', 'Blank Space', 'Love Story', 'You Belong with Me', 'Anti-Hero', 'Cruel Summer', 'All Too Well', 'We Are Never Ever Getting Back Together', 'Style', 'Bad Blood', 'cardigan', 'The Fate of Ophelia'],
  'the-weeknd': ['Blinding Lights', 'Starboy', 'The Hills', "Can't Feel My Face", 'Save Your Tears', 'Die for You', 'I Feel It Coming', 'Earned It', "Creepin'", 'Love Me Harder', 'Often', 'Call Out My Name'],
  'travis-scott': ['SICKO MODE', 'goosebumps', 'Antidote', 'HIGHEST IN THE ROOM', 'BUTTERFLY EFFECT', 'FE!N', 'STARGAZING', 'pick up the phone', '90210', 'Love Galore', 'OUT WEST', 'ZEZE'],
};

test('every artist has its best-known songs, including ones they are featured on', () => {
  for (const catalog of ARTIST_CATALOGS) {
    const expected = EXPECTED_HITS[catalog.id];
    assert.ok(expected, `no hit list for ${catalog.id}`);
    const have = new Set(catalog.songs.map((song) => slug(song.title)));
    const missing = expected.filter((title) => !have.has(slug(title)));
    assert.deepEqual(missing, [], `${catalog.name} is missing ${missing.join(', ')}`);
  }
  assert.ok(kanye.songs.some((song) => song.title === 'Slow Jamz'));
});

test('every artist has a big catalog with songs for every slot', () => {
  for (const catalog of ARTIST_CATALOGS) {
    assert.ok(catalog.songs.length >= 80, `${catalog.name} has only ${catalog.songs.length} songs`);
    assert.equal(new Set(catalog.songs.map((song) => song.id)).size, catalog.songs.length, `${catalog.name} has a repeated song`);
    for (const song of catalog.songs) assert.ok(song.roles.length > 0, `${song.title} suits no slot`);
    for (const role of ARTIST_ROLES) {
      const count = catalog.songs.filter((song) => song.roles.includes(role.id)).length;
      // A hand holds up to HAND_SIZE - 1 slot songs and fills the rest from other slots,
      // so 6 per slot keeps every first hand mostly on-slot.
      assert.ok(count >= 6, `${catalog.name} has only ${count} songs for ${role.name}`);
    }
  }
});

test('censored titles match the main game', () => {
  for (const catalog of ARTIST_CATALOGS) {
    for (const song of catalog.songs) assert.ok(!/nigg|n\*{3,}/i.test(song.title), `${song.title} isn't censored the game's way`);
  }
});

test('each round deals a hand you can always play, the same way every time for a seed', () => {
  for (const catalog of ARTIST_CATALOGS) {
    let match = startMatch(catalog, 'normal', DATE, `hand-${catalog.id}`);
    const again = startMatch(catalog, 'normal', DATE, `hand-${catalog.id}`);
    assert.deepEqual(match.hand, again.hand);
    while (!isDraftDone(match)) {
      const hand = handSongs(match);
      assert.equal(hand.length, HAND_SIZE, `${catalog.name} round ${match.round + 1}`);
      assert.equal(new Set(match.hand).size, hand.length);
      assert.ok(hand.some((song) => canAfford(match, song)), `${catalog.name} round ${match.round + 1}: nothing affordable`);
      const role = ARTIST_ROLES[match.round].id;
      assert.ok(hand.filter((song) => song.roles.includes(role)).length >= 3, `${catalog.name} round ${match.round + 1}: few songs for the slot`);
      match = playerPick(match, suggestions(match)[0].song.id);
    }
  }
});

test('you can only take a song from your hand, unless you use the Wildcard', () => {
  const match = startMatch(kanye, 'easy', DATE, 'only-hand');
  const offHand = match.available.find((song) => !match.hand.includes(song.id) && songPrice(song) <= 2)!;
  assert.equal(canTake(match, offHand.id), false);
  assert.equal(playerPick(match, offHand.id), match);
  assert.ok(canTake(match, offHand.id, { wildcard: true }));
  const next = playerPick(match, offHand.id, { wildcard: true });
  assert.equal(next.player[0].song.id, offHand.id);
  assert.equal(next.player[0].wildcard, true);
  assert.equal(budgetLeft(next.player), ARTIST_BUDGET - songPrice(offHand) - WILDCARD_FEE);
});

test('the Wildcard works once per draft', () => {
  let match = startMatch(kanye, 'easy', DATE, 'once');
  match = playerPick(match, wildcardSongs(match).at(-1)!.id, { wildcard: true });
  assert.equal(canUseWildcard(match), false);
  assert.deepEqual(wildcardSongs(match), []);
  const offHand = match.available.find((song) => !match.hand.includes(song.id))!;
  assert.equal(playerPick(match, offHand.id, { wildcard: true }), match);
});

test('a reshuffle costs money and deals new songs', () => {
  const match = startMatch(kanye, 'normal', DATE, 'redeal');
  assert.ok(canReshuffle(match));
  const next = reshuffle(match);
  assert.equal(next.reshuffles, 1);
  assert.equal(playerMoney(next), ARTIST_BUDGET - RESHUFFLE_FEE);
  const repeats = next.hand.filter((id) => match.hand.includes(id)).length;
  assert.equal(repeats, 0, `${repeats} songs came back after a reshuffle`);
  const picked = playerPick(next, suggestions(next)[0].song.id);
  assert.equal(picked.player[0].reshuffles, 1);
  assert.equal(picked.reshuffles, 0);
  assert.equal(budgetLeft(picked.player), ARTIST_BUDGET - RESHUFFLE_FEE - songPrice(picked.player[0].song));
});

test('fees come out of the promotion money', () => {
  const picks = kanye.songs.slice(0, 7).map((song, round) => ({ role: ARTIST_ROLES[round].id, song }));
  const ctx = { catalog: kanye, weekKey: '2027-W05', matchSeed: 'fees' };
  const plain = simulateArtistAlbum(picks, picks[1].song.id, ctx);
  const withFees = simulateArtistAlbum([{ ...picks[0], reshuffles: 1 }, ...picks.slice(1)], picks[1].song.id, ctx);
  if (ARTIST_BUDGET - totalSpent(picks) > 0) assert.ok(withFees.units < plain.units);
});

test('reshuffles and the Wildcard can never leave you unable to finish', () => {
  for (const catalog of ARTIST_CATALOGS) {
    for (const level of ['easy', 'normal', 'hard'] as const) {
      const random = createSeededRandom(`spend-${catalog.id}-${level}`);
      let match: ArtistMatch = startMatch(catalog, level, DATE, `spend-${catalog.id}-${level}`);
      while (!isDraftDone(match)) {
        while (canReshuffle(match) && random() < 0.6) match = reshuffle(match);
        assert.ok(handSongs(match).some((song) => canAfford(match, song)), `${catalog.id} ${level}: stuck after reshuffles`);
        const wild = wildcardSongs(match);
        const before = match.player.length;
        if (wild.length > 0 && random() < 0.3) match = playerPick(match, wild[0].id, { wildcard: true });
        else match = playerPick(match, handSongs(match).filter((song) => canAfford(match, song)).sort((a, b) => songPrice(b) - songPrice(a))[0].id);
        assert.equal(match.player.length, before + 1);
        assert.ok(budgetLeft(match.player) >= 0 && budgetLeft(match.rival) >= 0, `${catalog.id} ${level}: over budget`);
      }
      assert.equal(match.rival.length, 7);
      assert.ok(finishMatch(match));
    }
  }
});

test('the hard computer sometimes uses its Wildcard and reshuffles, and never overspends', () => {
  let wildcards = 0;
  for (const catalog of ARTIST_CATALOGS) {
    for (let i = 0; i < 4; i += 1) {
      let match = startMatch(catalog, 'hard', DATE, `cpu-extras-${catalog.id}-${i}`);
      while (!isDraftDone(match)) match = playerPick(match, suggestions(match)[0].song.id);
      if (match.rival.some((pick) => pick.wildcard)) wildcards += 1;
      assert.ok(match.rival.filter((pick) => pick.wildcard).length <= 1);
      assert.ok(budgetLeft(match.rival) >= 0);
    }
  }
  assert.ok(wildcards > 0, 'the hard computer never used its Wildcard');
});

test('a challenge keeps the reshuffles and Wildcard, and replays from the same hands', () => {
  let match = startMatch(kanye, 'normal', DATE, 'extras-link');
  match = reshuffle(match);
  match = playerPick(match, suggestions(match)[0].song.id);
  match = playerPick(match, wildcardSongs(match)[0].id, { wildcard: true });
  while (!isDraftDone(match)) match = playerPick(match, suggestions(match)[0].song.id);
  const result = finishMatch(match)!;
  const challenge = challengeFromMatch(match, result, 'Leo')!;
  assert.deepEqual(challenge.extras?.slice(0, 2), [{ reshuffles: 1, wildcard: false }, { reshuffles: 0, wildcard: true }]);
  const encoded = encodeArtistChallenge(challenge);
  assert.equal(encoded.split('.').length, 9);
  const url = buildArtistChallengeUrl('https://leoszn12.github.io/album-architect', challenge);
  const loaded = loadArtistChallenge(url, ARTIST_CATALOGS);
  assert.ok(loaded && loaded.ok);
  if (!loaded || !loaded.ok) return;
  assert.equal(loaded.value.units, result.player.units);
  assert.equal(loaded.value.claimMatches, true);
  assert.equal(loaded.value.replayable, true);
});

test('old challenge links without extras still work, and bad extras are refused', () => {
  let match = startMatch(kanye, 'easy', DATE, 'old-link');
  while (!isDraftDone(match)) match = playerPick(match, suggestions(match)[0].song.id);
  const challenge = challengeFromMatch(match, finishMatch(match)!)!;
  assert.equal(challenge.extras, undefined);
  const encoded = encodeArtistChallenge(challenge);
  assert.equal(encoded.split('.').length, 8);
  assert.ok(decodeArtistChallenge(encoded).ok);
  assert.deepEqual(decodeArtistChallenge(`${encoded}.0w-0w-0-0-0-0-0`), { ok: false, problem: 'malformed' });
  assert.deepEqual(decodeArtistChallenge(`${encoded}.0-0-0`), { ok: false, problem: 'malformed' });
  const pricey = { ...challenge, extras: ARTIST_ROLES.map(() => ({ reshuffles: 9, wildcard: false })) };
  assert.deepEqual(resolveArtistChallenge(pricey, ARTIST_CATALOGS), { ok: false, problem: 'over-budget' });
});

test('every hand shows 3 recommended songs plus the rest of the hand', () => {
  for (const catalog of ARTIST_CATALOGS) {
    const match = startMatch(catalog, 'normal', DATE, `recs-${catalog.id}`);
    const recs = suggestions(match);
    assert.equal(match.hand.length, HAND_SIZE);
    assert.equal(recs.length, 3, `${catalog.name} has ${recs.length} recommended songs`);
    for (const rec of recs) assert.ok(match.hand.includes(rec.song.id), `${rec.song.title} is not in the hand`);
  }
});

test('unsure songs are marked, and none of the expected hits is unsure', () => {
  const unsure = ARTIST_CATALOGS.flatMap((catalog) => catalog.songs.filter((song) => song.unsure));
  assert.equal(unsure.length, 125);
  for (const catalog of ARTIST_CATALOGS) {
    for (const title of EXPECTED_HITS[catalog.id] ?? []) {
      const song = catalog.songs.find((entry) => slug(entry.title) === slug(title));
      assert.ok(song && !song.unsure, `${catalog.name}: ${title} should be a sure song`);
    }
  }
});

test('the song check only calls a song missing when both stores answered', () => {
  assert.equal(judgeSongCheck('Slow Jamz', 'Kanye West', [{ title: 'Slow Jamz (feat. Kanye West & Jamie Foxx)', artist: 'Twista' }], null), 'unknown');
  assert.equal(judgeSongCheck('Slow Jamz', 'Kanye West', [{ title: 'Slow Jamz', artist: 'Kanye West, Twista & Jamie Foxx' }], null), 'found');
  assert.equal(judgeSongCheck('Made Up Song', 'Kanye West', [{ title: 'Stronger', artist: 'Kanye West' }], []), 'missing');
  assert.equal(judgeSongCheck('Made Up Song', 'Kanye West', null, []), 'unknown');
  assert.equal(judgeSongCheck('Made Up Song', 'Kanye West', [], null), 'unknown');
  assert.equal(judgeSongCheck('All the Stars', 'SZA', [], [{ title: 'All The Stars (with SZA)', artist: 'Kendrick Lamar, SZA' }]), 'found');
});

test('songs no store can find are left out of hands, suggestions and the Wildcard', () => {
  const sza = getArtistCatalog('sza')!;
  const unsure = sza.songs.filter((song) => song.unsure).map((song) => song.id);
  const sure = sza.songs.find((song) => !song.unsure)!.id;
  const board = withoutMissingSongs(sza, [...unsure, sure]);
  assert.ok(board.songs.some((song) => song.id === sure), 'a sure song is never hidden');
  assert.ok(board.hidden && board.hidden.length > 0);
  const hiddenIds = new Set(board.hidden!.map((index) => sza.songs[index].id));
  for (const role of ARTIST_ROLES) assert.ok(board.songs.filter((song) => song.roles.includes(role.id)).length >= MIN_SONGS_PER_SLOT);
  let match = startMatch(board, 'normal', DATE, 'hidden');
  for (let round = 0; round < ARTIST_ROLES.length && !isDraftDone(match); round += 1) {
    for (const id of match.hand) assert.ok(!hiddenIds.has(id), 'a hidden song was dealt');
    for (const song of wildcardSongs(match)) assert.ok(!hiddenIds.has(song.id), 'a hidden song is in the Wildcard list');
    match = playerPick(match, suggestions(match)[0].song.id);
  }
});

test('a challenge link carries the hidden songs, so the friend gets the same board', () => {
  const sza = getArtistCatalog('sza')!;
  const unsure = sza.songs.filter((song) => song.unsure).slice(0, 3).map((song) => song.id);
  const board = withoutMissingSongs(sza, unsure);
  let match = startMatch(board, 'hard', DATE, 'hidden-link');
  while (!isDraftDone(match)) match = playerPick(match, suggestions(match)[0].song.id);
  match = chooseLeadSingle(match, match.player[0].song.id);
  const result = finishMatch(match)!;
  const challenge = challengeFromMatch(match, result, 'Ana')!;
  assert.deepEqual(challenge.hidden, board.hidden);
  const code = encodeArtistChallenge(challenge);
  assert.match(code, /\.x[0-9a-z-]+$/);
  const decoded = decodeArtistChallenge(code, 'Ana');
  assert.ok(decoded.ok);
  if (!decoded.ok) return;
  const resolved = resolveArtistChallenge(decoded.value, ARTIST_CATALOGS);
  assert.ok(resolved.ok);
  if (!resolved.ok) return;
  assert.equal(resolved.value.catalog.songs.length, board.songs.length);
  assert.ok(resolved.value.replayable);
  assert.equal(resolved.value.units, Math.round(result.player.units));
  // A link that hides a sure song is refused.
  const sureIndex = sza.songs.findIndex((song) => !song.unsure);
  const forged = decodeArtistChallenge(code.replace(/\.x[0-9a-z-]+$/, `.x${sureIndex.toString(36)}`), 'Ana');
  assert.ok(forged.ok);
  if (!forged.ok) return;
  assert.ok(!resolveArtistChallenge(forged.value, ARTIST_CATALOGS).ok);
});
