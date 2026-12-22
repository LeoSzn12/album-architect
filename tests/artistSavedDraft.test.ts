import assert from 'node:assert/strict';
import test from 'node:test';

import { ARTIST_CATALOGS, getArtistCatalog } from '../src/data/artistCatalogs.ts';
import { challengeFromMatch, challengePick, computerMatchAfterChallenge, resolveArtistChallenge, startChallengeMatch } from '../src/lib/artistMode/artistChallenge.ts';
import { currentPlayer, isPartyDone, openHand, partyPick, partyReshuffle, partyView, startParty } from '../src/lib/artistMode/party.ts';
import { parseSavedDraft, resumeDraft, saveParty, saveSolo } from '../src/lib/artistMode/savedDraft.ts';
import { canReshuffle, finishMatch, isDraftDone, playerPick, reshuffle, startMatch, suggestions, wildcardSongs } from '../src/lib/artistMode/session.ts';
import { playableCatalog } from '../src/lib/artistMode/songCheck.ts';

const DATE = new Date(2026, 11, 22);
const NOW = DATE.getTime();
const reload = <T>(draft: T) => parseSavedDraft(JSON.stringify(draft), NOW + 1000)!;

test('a draft comes back exactly as it was, at every round, for every artist and level', () => {
  for (const [index, catalog] of ARTIST_CATALOGS.entries()) {
    const level = (['easy', 'normal', 'hard'] as const)[index % 3];
    let match = startMatch(playableCatalog(catalog), level, DATE, `save-${catalog.id}`);
    while (!isDraftDone(match)) {
      if (match.round === 2 && canReshuffle(match)) match = reshuffle(match);
      const back = resumeDraft(reload(saveSolo(match, null, null, NOW)), ARTIST_CATALOGS);
      assert.ok(back?.kind === 'solo', `${catalog.name} round ${match.round + 1}`);
      assert.deepEqual({ ...back.match, rivalJustTook: [] }, { ...match, rivalJustTook: [] });
      const wild = match.round === 4 ? wildcardSongs(match).at(-1) : undefined;
      match = wild ? playerPick(match, wild.id, { wildcard: true }) : playerPick(match, suggestions(match)[0].song.id);
    }
    const back = resumeDraft(reload(saveSolo(match, null, '2026-12-22', NOW)), ARTIST_CATALOGS);
    assert.ok(back?.kind === 'solo');
    assert.equal(back.daily, '2026-12-22');
    assert.equal(finishMatch(back.match)!.player.units, finishMatch(match)!.player.units);
  }
});

test('a friend challenge comes back with the same album to beat', () => {
  const drake = playableCatalog(getArtistCatalog('drake')!);
  let own = startMatch(drake, 'normal', DATE, 'sender');
  while (!isDraftDone(own)) own = playerPick(own, suggestions(own)[0].song.id);
  const resolved = resolveArtistChallenge(challengeFromMatch(own, finishMatch(own)!, 'Leo')!, ARTIST_CATALOGS);
  assert.ok(resolved.ok);
  let match = startChallengeMatch(resolved.value);
  for (let i = 0; i < 3; i += 1) match = challengePick(match, resolved.value.picks, suggestions(match)[0].song.id);
  const back = resumeDraft(reload(saveSolo(match, resolved.value, null, NOW)), ARTIST_CATALOGS);
  assert.ok(back?.kind === 'solo');
  assert.equal(back.challenge?.rivalName, 'Leo');
  assert.equal(back.challenge?.units, resolved.value.units);
  assert.deepEqual(back.match.hand, match.hand);
  assert.deepEqual(back.match.rival, match.rival);
});

test('a pass-the-phone draft comes back on the hand-off screen, so nobody sees a hand that is not theirs', () => {
  let party = startParty(playableCatalog(getArtistCatalog('beyonce')!), ['Ana', 'Leo', 'Sam'], DATE, 'save-party');
  for (let i = 0; !isPartyDone(party); i += 1) {
    party = openHand(party);
    if (i === 4) party = partyReshuffle(party);
    const back = resumeDraft(reload(saveParty(party, NOW)), ARTIST_CATALOGS);
    assert.ok(back?.kind === 'party');
    assert.equal(back.party.handoff, true);
    assert.equal(currentPlayer(back.party), currentPlayer(party));
    assert.deepEqual(back.party.hand, party.hand);
    assert.deepEqual(back.party.players, party.players);
    party = partyPick(party, suggestions(partyView(party))[0].song.id);
  }
  const done = resumeDraft(reload(saveParty(party, NOW)), ARTIST_CATALOGS);
  assert.ok(done?.kind === 'party' && isPartyDone(done.party));
});

test('a damaged, old or no longer matching save is dropped instead of breaking the page', () => {
  const kanye = playableCatalog(getArtistCatalog('kanye-west')!);
  let match = startMatch(kanye, 'normal', DATE, 'bad');
  match = playerPick(match, suggestions(match)[0].song.id);
  const good = saveSolo(match, null, null, NOW);
  assert.ok(resumeDraft(good, ARTIST_CATALOGS));
  for (const raw of [null, '', '{', 'null', '[]', '{"v":1}', JSON.stringify({ ...good, moves: [[1, 2]] }), JSON.stringify({ ...good, solo: undefined }), JSON.stringify({ ...good, pending: -1 }), JSON.stringify({ ...good, v: 9 })]) {
    assert.equal(parseSavedDraft(raw, NOW), null, String(raw));
  }
  assert.equal(parseSavedDraft(JSON.stringify(good), NOW + 30 * 86_400_000), null, 'too old');
  assert.equal(resumeDraft({ ...good, artistId: 'nobody' }, ARTIST_CATALOGS), null);
  assert.equal(resumeDraft({ ...good, moves: [['kanye-west:made-up', 0, 0]] }, ARTIST_CATALOGS), null);
  assert.equal(resumeDraft({ ...good, solo: { ...good.solo!, rival: ['kanye-west:made-up'] } }, ARTIST_CATALOGS), null);
});

test('a computer game started from an old challenge link survives a reload', () => {
  const full = getArtistCatalog('sza')!;
  let own = startMatch(playableCatalog(full), 'normal', DATE, 'old-link');
  while (!isDraftDone(own)) own = playerPick(own, suggestions(own)[0].song.id);
  const resolved = resolveArtistChallenge(challengeFromMatch(own, finishMatch(own)!, 'Leo')!, ARTIST_CATALOGS);
  assert.ok(resolved.ok);
  let match = computerMatchAfterChallenge(resolved.value, DATE, 'after', playableCatalog(full));
  for (let round = 0; round < 3; round += 1) match = playerPick(match, suggestions(match)[0].song.id);
  const back = resumeDraft(reload(saveSolo(match, null, null, NOW)), ARTIST_CATALOGS);
  assert.ok(back?.kind === 'solo');
  assert.deepEqual(back.match.hand, match.hand);
  // A save whose hand no longer matches is dropped instead of showing other songs.
  assert.equal(resumeDraft(reload({ ...saveSolo(match, null, null, NOW), hand: ['x'] }), ARTIST_CATALOGS), null);
});
