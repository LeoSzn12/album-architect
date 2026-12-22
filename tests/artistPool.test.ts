import assert from 'node:assert/strict';
import test from 'node:test';

import { getArtistCatalog } from '../src/data/artistCatalogs.ts';
import { currentPlayer, isPartyDone, openHand, partyPick, partyView, startParty } from '../src/lib/artistMode/party.ts';
import { HAND_SIZE } from '../src/lib/artistMode/rules.ts';
import { canAfford, handSongs, isDraftDone, playerPick, startMatch, suggestions } from '../src/lib/artistMode/session.ts';

const DATE = new Date(2027, 0, 8);

test('each round deals 12 songs', () => {
  assert.equal(HAND_SIZE, 12);
});

test('vs computer: a song taken by either side never comes back for anyone', () => {
  const kanye = getArtistCatalog('kanye-west')!;
  let match = startMatch(kanye, 'hard', DATE, 'pool-cpu');
  while (!isDraftDone(match)) {
    const gone = new Set([...match.player, ...match.rival].map((pick) => pick.song.id));
    for (const song of handSongs(match)) assert.ok(!gone.has(song.id), `${song.title} was already taken`);
    for (const song of match.available) assert.ok(!gone.has(song.id), `${song.title} is still on the board`);
    match = playerPick(match, suggestions(match)[0].song.id);
  }
  const all = [...match.player, ...match.rival].map((pick) => pick.song.id);
  assert.equal(new Set(all).size, all.length, 'no song is on two albums');
});

test('pass the phone: a song taken by any player is gone for everyone', () => {
  const drake = getArtistCatalog('drake')!;
  let party = startParty(drake, ['A', 'B', 'C', 'D'], DATE, 'pool-party');
  while (!isPartyDone(party)) {
    party = openHand(party);
    const view = partyView(party);
    const gone = new Set(party.players.flatMap((player) => player.picks.map((pick) => pick.song.id)));
    for (const song of handSongs(view)) assert.ok(!gone.has(song.id), `${song.title} was already taken`);
    const song = suggestions(view).find((rec) => canAfford(view, rec.song))?.song ?? handSongs(view).find((entry) => canAfford(view, entry));
    assert.ok(song, `player ${currentPlayer(party) + 1} can pick`);
    party = partyPick(party, song!.id);
  }
  const all = party.players.flatMap((player) => player.picks.map((pick) => pick.song.id));
  assert.equal(new Set(all).size, all.length, 'no song is on two albums');
});
