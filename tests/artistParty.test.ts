import assert from 'node:assert/strict';
import test from 'node:test';

import { ARTIST_CATALOGS, getArtistCatalog } from '../src/data/artistCatalogs.ts';
import {
  canPartyReshuffle,
  currentPlayer,
  finishParty,
  isPartyDone,
  movesSinceLastTurn,
  openHand,
  partyHeadline,
  partyNames,
  partyPick,
  partyRematch,
  partyReshuffle,
  partyView,
  startParty,
  turnOrder,
  type PartyMatch,
  type PartyStanding,
} from '../src/lib/artistMode/party.ts';
import { ARTIST_BUDGET, ARTIST_ROLES, HAND_SIZE, RESHUFFLE_FEE, WILDCARD_FEE, totalSpent } from '../src/lib/artistMode/rules.ts';
import { canAfford, canUseWildcard, handSongs, playerMoney, suggestions, wildcardSongs } from '../src/lib/artistMode/session.ts';
import { playableCatalog } from '../src/lib/artistMode/songCheck.ts';
import { createSeededRandom } from '../src/lib/seededRandom.ts';

const DATE = new Date(2027, 0, 8);

/** Plays a whole party draft: each turn the player takes a recommended or affordable song, sometimes reshuffling or using the Wildcard. */
function playParty(names: string[], seed: string, catalogId = 'sza') {
  const catalog = getArtistCatalog(catalogId)!;
  const random = createSeededRandom(`${seed}::players`);
  let party = startParty(catalog, names, DATE, seed);
  const turns: number[] = [];
  const handoffs: boolean[] = [];
  let guard = 0;
  while (!isPartyDone(party)) {
    guard += 1;
    assert.ok(guard < 200, 'the draft should finish');
    handoffs.push(party.handoff);
    party = openHand(party);
    const me = currentPlayer(party);
    turns.push(me);
    if (random() < 0.25 && canPartyReshuffle(party)) {
      const before = playerMoney(partyView(party));
      const seen = new Set(party.hand);
      party = partyReshuffle(party);
      assert.equal(playerMoney(partyView(party)), before - RESHUFFLE_FEE);
      assert.equal(party.hand.filter((id) => seen.has(id)).length, 0, 'a reshuffle deals songs not seen yet');
    }
    const view = partyView(party);
    assert.equal(party.hand.length, HAND_SIZE);
    const wild = random() < 0.15 && canUseWildcard(view) ? wildcardSongs(view)[0] : undefined;
    const song = wild ?? suggestions(view).find((rec) => canAfford(view, rec.song))?.song ?? handSongs(view).find((entry) => canAfford(view, entry));
    assert.ok(song, 'every hand has a song the player can pay for');
    if (!song) return { party, turns, handoffs };
    const next = partyPick(party, song.id, wild ? { wildcard: true } : {});
    assert.notEqual(next, party, 'the pick went through');
    party = next;
  }
  return { party, turns, handoffs };
}

test('pass-the-phone: names are cleaned, filled in and kept apart', () => {
  assert.deepEqual(partyNames(['  Maya ', '']), ['Maya', 'Player 2']);
  assert.deepEqual(partyNames(['Sam', 'sam', 'Sam']), ['Sam', 'sam 2', 'Sam 3']);
  assert.equal(partyNames(['a']).length, 2, 'at least 2 players');
  assert.equal(partyNames(['a', 'b', 'c', 'd', 'e']).length, 4, 'at most 4 players');
  assert.equal(partyNames(['A very long name that keeps going', 'b'])[0].length, 16);
});

test('pass-the-phone: snake order goes forward then back', () => {
  assert.deepEqual(turnOrder(0, 3), [0, 1, 2]);
  assert.deepEqual(turnOrder(1, 3), [2, 1, 0]);
  assert.deepEqual(turnOrder(2, 2), [0, 1]);
});

for (const count of [2, 3, 4]) {
  test(`pass-the-phone: a ${count}-player draft fills every album with different songs, within budget`, () => {
    const names = ['Ankit', 'Monia', 'Sam', 'Jo'].slice(0, count);
    for (const seed of ['xmas-1', 'xmas-2', 'xmas-3']) {
      const { party, turns, handoffs } = playParty(names, `${seed}-${count}`);
      assert.equal(turns.length, count * ARTIST_ROLES.length);
      const expected = ARTIST_ROLES.flatMap((_, round) => turnOrder(round, count));
      assert.deepEqual(turns, expected, 'snake order');
      // The phone is passed whenever the player changes, and not when the same player goes twice.
      turns.forEach((player, index) => assert.equal(handoffs[index], index === 0 || turns[index - 1] !== player));
      const seen = new Set<string>();
      for (const player of party.players) {
        assert.equal(player.picks.length, ARTIST_ROLES.length);
        assert.deepEqual(player.picks.map((pick) => pick.role), ARTIST_ROLES.map((role) => role.id));
        assert.ok(totalSpent(player.picks) <= ARTIST_BUDGET, `${player.name} stayed within $${ARTIST_BUDGET}`);
        assert.ok(player.picks.filter((pick) => pick.wildcard).length <= 1, 'one Wildcard each');
        for (const pick of player.picks) {
          assert.ok(!seen.has(pick.song.id), 'a song taken by one player is gone for everyone');
          seen.add(pick.song.id);
        }
      }
      const standings = finishParty(party)!;
      assert.equal(standings.length, count);
      assert.ok(standings.every((entry, index) => index === 0 || standings[index - 1].result.units >= entry.result.units), 'best seller first');
      assert.equal(standings[0].place, 1);
      assert.match(partyHeadline(standings), /wins|tie|heat/i);
    }
  });
}

test('pass-the-phone: hands stay hidden until the next player opens them, and no pick goes through before', () => {
  const party = startParty(ARTIST_CATALOGS[0], ['A', 'B'], DATE, 'hidden');
  assert.equal(party.handoff, true);
  assert.equal(canPartyReshuffle(party), false);
  assert.equal(partyPick(party, party.hand[0]), party);
  const opened = openHand(party);
  const view = partyView(opened);
  const song = handSongs(view).find((entry) => canAfford(view, entry))!;
  const after = partyPick(opened, song.id);
  assert.equal(currentPlayer(after), 1);
  assert.equal(after.handoff, true, 'B gets a hand-off screen');
  assert.deepEqual(movesSinceLastTurn(after).map((move) => move.pick.song.id), [song.id], 'B sees what A took');
});

test('pass-the-phone: a song not in your hand needs the Wildcard, and the Wildcard costs its fee', () => {
  let party = openHand(startParty(getArtistCatalog('drake')!, ['A', 'B', 'C'], DATE, 'wild'));
  const view = partyView(party);
  const outside = wildcardSongs(view).find((song) => !party.hand.includes(song.id))!;
  assert.ok(outside);
  assert.equal(partyPick(party, outside.id), party, 'not without the Wildcard');
  party = partyPick(party, outside.id, { wildcard: true });
  const pick = party.players[0].picks[0];
  assert.equal(pick.wildcard, true);
  assert.equal(totalSpent(party.players[0].picks), totalSpent([{ song: outside }]) + WILDCARD_FEE);
});

test('pass-the-phone: ties share first place', () => {
  const fake = (name: string, units: number, place: number) => ({ player: 0, name, place, result: { units } }) as unknown as PartyStanding;
  assert.equal(partyHeadline([fake('Maya', 10, 1), fake('Sam', 5, 2)]), 'Maya wins');
  assert.equal(partyHeadline([fake('Maya', 10, 1), fake('Sam', 10, 1), fake('Jo', 5, 3)]), 'Maya and Sam tie for first');
  assert.equal(partyHeadline([fake('Maya', 10, 1), fake('Sam', 10, 1)]), 'Dead heat');
});

test('pass-the-phone: a rematch keeps the players and artist, and the last picker goes first', () => {
  const { party } = playParty(['A', 'B', 'C'], 'rematch');
  const next: PartyMatch = partyRematch(party, DATE, 'rematch-2');
  assert.deepEqual(next.players.map((player) => player.name), ['C', 'A', 'B']);
  assert.equal(next.catalog.id, party.catalog.id);
  assert.ok(next.players.every((player) => player.picks.length === 0));
});

test('pass-the-phone: every artist can host a 4-player draft', () => {
  for (const catalog of ARTIST_CATALOGS) {
    const { party } = playParty(['A', 'B', 'C', 'D'], `all-${catalog.id}`, catalog.id);
    assert.ok(finishParty(party), catalog.name);
  }
});

test('pass-the-phone: each player flips one hype card, and the breakdown adds up', () => {
  for (const seed of ['hype-a', 'hype-b', 'hype-c']) {
    const { party } = playParty(['A', 'B', 'C'], seed);
    const standings = finishParty(party);
    assert.ok(standings);
    if (!standings) return;
    assert.equal(new Set(standings.map((entry) => entry.hype.id)).size, 3, 'different cards');
    for (const entry of standings) {
      const parts = entry.result.parts;
      assert.equal(parts.songs + parts.fit + parts.promo + parts.rest, entry.beforeHype, 'the four parts add up to sales before the card');
      assert.equal(entry.result.units - entry.beforeHype, Math.round(entry.beforeHype * entry.hype.share));
    }
  }
});

test('nobody can spend more than the budget, however many play and whatever they buy', () => {
  for (const [index, base] of ARTIST_CATALOGS.entries()) {
    const catalog = playableCatalog(base);
    for (let game = 0; game < 4; game += 1) {
      const names = Array.from({ length: 2 + ((index + game) % 3) }, (_, seat) => `P${seat + 1}`);
      let party = startParty(catalog, names, new Date(2026, 11, 22), `spend-${base.id}-${game}`);
      while (!isPartyDone(party)) {
        party = openHand(party);
        if (game % 2 === 0) party = partyReshuffle(party);
        const view = partyView(party);
        const dearest = handSongs(view).filter((song) => canAfford(view, song)).sort((a, b) => b.fame - a.fame)[0];
        const next = partyPick(party, dearest.id);
        assert.notEqual(next, party);
        party = next;
      }
      for (const player of party.players) {
        assert.ok(totalSpent(player.picks) <= ARTIST_BUDGET, `${base.name}, ${names.length} players: ${player.name} spent $${totalSpent(player.picks)}`);
      }
    }
  }
});
