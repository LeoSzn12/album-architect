import assert from 'node:assert/strict';
import test from 'node:test';
import { ARTIST_CATALOGS } from '../src/data/artistCatalogs.ts';
import { challengeFromMatch, decodeArtistChallenge, encodeArtistChallenge, resolveArtistChallenge } from '../src/lib/artistMode/artistChallenge.ts';
import { closePartyEar, openHand, partyPick, partyView, startParty } from '../src/lib/artistMode/party.ts';
import { ARTIST_BUDGET, ARTIST_ROLES, EAR_PRICE, songPrice, totalSpent } from '../src/lib/artistMode/rules.ts';
import { parseSavedDraft, resumeDraft, saveParty, saveSolo } from '../src/lib/artistMode/savedDraft.ts';
import { budgetLeft, canReshuffle, closeEar, earSong, finishMatch, handSongs, isDraftDone, mysterySong, playerPick, reshuffle, startMatch, suggestions, type ArtistMatch } from '../src/lib/artistMode/session.ts';
import { playableCatalog } from '../src/lib/artistMode/songCheck.ts';

const NOW = new Date('2026-12-23T12:00:00Z');
const BOARDS = ARTIST_CATALOGS.map(playableCatalog);
const start = (round: number) => startMatch(BOARDS[round % BOARDS.length], 'normal', NOW, `ear-${round}`);
const usual = (match: ArtistMatch) => playerPick(match, suggestions(match)[0].song.id);
const keep = (draft: ReturnType<typeof saveSolo>) => resumeDraft(parseSavedDraft(JSON.stringify(draft), NOW.getTime())!, ARTIST_CATALOGS);

test('every round opens with one song from the hand, always the same one, and it costs $1 by ear', () => {
  for (let round = 0; round < 24; round += 1) {
    let match = start(round);
    assert.equal(earSong(start(round))?.id, earSong(match)?.id);
    while (!isDraftDone(match)) {
      const song = earSong(match)!;
      assert.ok(handSongs(match).includes(song));
      const before = budgetLeft(match.player);
      const next = playerPick(match, song.id, { byEar: true });
      assert.notEqual(next, match);
      assert.equal(before - budgetLeft(next.player), EAR_PRICE);
      assert.equal(next.player.at(-1)!.byEar, true);
      match = next;
    }
    assert.equal(totalSpent(match.player), ARTIST_ROLES.length * EAR_PRICE);
    assert.ok(finishMatch(match));
  }
});

test('once its name is out, the song is back at its own price', () => {
  const match = start(3);
  const song = earSong(match)!;
  const heard = closeEar(match);
  assert.equal(earSong(heard), null);
  assert.equal(mysterySong(heard), song);
  assert.equal(playerPick(heard, song.id, { byEar: true }), heard);
  assert.deepEqual(heard.hand, match.hand);
  // Only the song that is playing, and never after a new hand.
  const other = handSongs(match).find((entry) => entry !== song)!;
  assert.equal(playerPick(match, other.id, { byEar: true }), match);
  if (canReshuffle(match)) assert.equal(earSong(reshuffle(match)), null);
  // The next round has its own.
  assert.ok(earSong(usual(heard)));
});

test('a draft with ear picks comes back as it was, and a named song never plays as a mystery again', () => {
  let match = start(5);
  match = playerPick(match, earSong(match)!.id, { byEar: true });
  match = usual(closeEar(match));
  const open = keep(saveSolo(match, null, null, NOW.getTime()));
  assert.ok(open?.kind === 'solo');
  assert.deepEqual(open.match.player, match.player);
  assert.equal(earSong(open.match)?.id, earSong(match)?.id);
  const closed = keep(saveSolo(closeEar(match), null, null, NOW.getTime()));
  assert.ok(closed?.kind === 'solo');
  assert.equal(earSong(closed.match), null);
});

test('a challenge link carries ear picks, and the same number comes out on the other phone', () => {
  let match = start(7);
  match = playerPick(match, earSong(match)!.id, { byEar: true });
  while (!isDraftDone(match)) match = usual(match);
  const result = finishMatch(match)!;
  const code = encodeArtistChallenge(challengeFromMatch(match, result, 'Maya')!);
  assert.match(code, /\.0e-0-0-0-0-0-0/);
  const parsed = decodeArtistChallenge(code, 'Maya');
  assert.ok(parsed.ok);
  const resolved = resolveArtistChallenge(parsed.value, ARTIST_CATALOGS);
  assert.ok(resolved.ok);
  assert.equal(resolved.value.units, Math.round(result.player.units));
  assert.equal(resolved.value.picks[0].byEar, true);
  for (const bad of ['1e-0-0-0-0-0-0', '0we-0-0-0-0-0-0', '0f-0-0-0-0-0-0']) assert.equal(decodeArtistChallenge(code.replace('0e-0-0-0-0-0-0', bad)).ok, false, bad);
});

test('pass the phone: each player gets their own mystery song, once', () => {
  let party = startParty(BOARDS[1], ['Maya', 'Dev'], NOW, 'ear-party');
  assert.equal(closePartyEar(party), party, 'nothing closes before the phone is handed over');
  party = openHand(party);
  const song = earSong(partyView(party))!;
  const next = partyPick(party, song.id, { byEar: true });
  assert.equal(next.players[0].picks[0].byEar, true);
  assert.equal(ARTIST_BUDGET - totalSpent(next.players[0].picks), ARTIST_BUDGET - EAR_PRICE);
  assert.ok(earSong(partyView(next)));
  const heard = closePartyEar(openHand(next));
  assert.equal(earSong(partyView(heard)), null);
  const back = resumeDraft(saveParty(heard, NOW.getTime()), ARTIST_CATALOGS);
  assert.ok(back?.kind === 'party');
  assert.equal(earSong(partyView(back.party)), null);
  assert.ok(songPrice(song) >= 1);
});
