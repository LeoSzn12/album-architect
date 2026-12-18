import assert from 'node:assert/strict';
import test from 'node:test';

import { ARTIST_CATALOGS, getArtistCatalog } from '../src/data/artistCatalogs.ts';
import { CPU_LEVELS, runSnakeDraft, scoreDraftedAlbum, type ArtistStrategyId } from '../src/lib/artistMode/draft.ts';
import { recommendForRole } from '../src/lib/artistMode/recommend.ts';
import { ARTIST_BUDGET, ARTIST_ROLES, roleFit, songPrice } from '../src/lib/artistMode/rules.ts';
import { PROMO_UNITS_PER_DOLLAR, promoUnitsFor, simulateArtistAlbum, type ArtistMatchContext } from '../src/lib/artistMode/scoring.ts';
import type { ArtistPick } from '../src/lib/artistMode/types.ts';
import { createSeededRandom } from '../src/lib/seededRandom.ts';
import { runBalance } from '../scripts/artistModeBalance.ts';

const kanye = getArtistCatalog('kanye-west')!;
const context: ArtistMatchContext = { catalog: kanye, weekKey: '2027-W2', matchSeed: 'test' };

function draftFor(strategy: 'balanced' | 'hits'): ArtistPick[] {
  const [album] = runSnakeDraft(kanye.songs, strategy, 'cpu-vibe', createSeededRandom('fixed'), context);
  return album.picks;
}

test('every launch artist has unique ids and enough songs for every role', () => {
  assert.ok(ARTIST_CATALOGS.length >= 3);
  for (const catalog of ARTIST_CATALOGS) {
    assert.ok(catalog.songs.length >= 40, `${catalog.id} has ${catalog.songs.length} songs`);
    assert.equal(new Set(catalog.songs.map((song) => song.id)).size, catalog.songs.length, `${catalog.id} has duplicate ids`);
    for (const role of ARTIST_ROLES) {
      const tagged = catalog.songs.filter((song) => song.roles.includes(role.id)).length;
      assert.ok(tagged >= 5, `${catalog.id} has only ${tagged} songs for ${role.id}`);
    }
  }
});

test('the budget stops anyone from taking all seven biggest hits', () => {
  for (const catalog of ARTIST_CATALOGS) {
    const topSeven = [...catalog.songs].sort((a, b) => b.fame - a.fame).slice(0, 7);
    const cost = topSeven.reduce((sum, song) => sum + songPrice(song), 0);
    assert.ok(cost > ARTIST_BUDGET, `${catalog.id}: top 7 cost $${cost}`);
  }
});

test('drafts stay within budget and never share a song between players', () => {
  for (const catalog of ARTIST_CATALOGS) {
    for (const [mine, theirs] of [['hits', 'cpu-hitmaker'], ['random', 'cpu-crate'], ['fit', 'cpu-vibe']] as const) {
      const ctx = { catalog, weekKey: '2027-W03', matchSeed: catalog.id };
      const [a, b] = runSnakeDraft(catalog.songs, mine, theirs, createSeededRandom(`${catalog.id}-${mine}`), ctx);
      assert.ok(a.spent <= ARTIST_BUDGET && b.spent <= ARTIST_BUDGET, `${catalog.id} ${mine} vs ${theirs}: $${a.spent} and $${b.spent}`);
      assert.equal(b.picks.length, 7);
    }
    const [a, b] = runSnakeDraft(catalog.songs, 'hits', 'cpu-hitmaker', createSeededRandom(catalog.id), { catalog, weekKey: '2027-W03', matchSeed: catalog.id });
    assert.equal(a.picks.length, 7);
    const ids = new Set([...a.picks, ...b.picks].map((pick) => pick.song.id));
    assert.equal(ids.size, 14);
  }
});

test('a one-artist album is not punished for being one artist', () => {
  const result = scoreDraftedAlbum({ picks: draftFor('balanced'), spent: 0 }, context);
  assert.ok(result.grade >= 6, `grade ${result.grade}`);
  assert.ok(result.units > kanye.demand * 0.8);
});

test('the lead single has to be one of your picks', () => {
  const picks = draftFor('balanced');
  const outside = kanye.songs.find((song) => !picks.some((pick) => pick.song.id === song.id))!;
  assert.throws(() => simulateArtistAlbum(picks, outside.id, context));
});

test('the same album and match always sell the same, and song order does not change luck', () => {
  const picks = draftFor('balanced');
  const lead = picks[1].song.id;
  const first = simulateArtistAlbum(picks, lead, context).units;
  assert.equal(simulateArtistAlbum(picks, lead, context).units, first);
  const luckShare = (p: ArtistPick[]) => {
    const reasons = simulateArtistAlbum(p, lead, context).reasons;
    // Fans, market and luck are the last three lines, each a share of everything before them.
    const base = reasons.slice(0, -3).reduce((sum, reason) => sum + reason.units, 0);
    return reasons.find((reason) => reason.label === 'Release-week luck')!.units / base;
  };
  const swapped = picks.map((pick, index) => (index === 3 ? { ...picks[4], role: pick.role } : index === 4 ? { ...picks[3], role: pick.role } : pick));
  assert.ok(Math.abs(luckShare(picks) - luckShare(swapped)) < 0.0001);
});

test('every receipt line adds up to the total', () => {
  const picks = draftFor('hits');
  const result = simulateArtistAlbum(picks, picks[1].song.id, context);
  const sum = result.reasons.reduce((total, reason) => total + reason.units, 0);
  assert.equal(result.units, Math.max(10_000, sum));
});

test('recommendations give up to three different, affordable songs with a reason each', () => {
  for (const catalog of ARTIST_CATALOGS) {
    for (const role of ARTIST_ROLES) {
      const recs = recommendForRole(role.id, catalog.songs, ARTIST_BUDGET, 6);
      assert.equal(recs.length, 3, `${catalog.id} ${role.id} got ${recs.length}`);
      assert.equal(new Set(recs.map((rec) => rec.song.id)).size, recs.length);
      for (const rec of recs) {
        assert.ok(rec.price <= ARTIST_BUDGET - 6);
        assert.ok(rec.label.length > 0);
      }
    }
    const tightBudget = recommendForRole('outro', catalog.songs, 2, 1);
    for (const rec of tightBudget) assert.ok(rec.price <= 1);
  }
});

test('the intro suggestion that says it opened an album really did', () => {
  const recs = recommendForRole('intro', kanye.songs, ARTIST_BUDGET, 6);
  const opener = recs.find((rec) => rec.label === 'Opened its album');
  assert.ok(opener?.song.isAlbumOpener);
  assert.ok(roleFit(opener!.song, 'intro') >= 7);
});

test('balance: no single way of picking runs away with it, and random picks do worst', () => {
  const rows = runBalance(6);
  const sorted = [...rows].sort((a, b) => b.averageUnits - a.averageUnits);
  assert.ok(sorted[0].averageUnits / sorted[1].averageUnits < 1.15, JSON.stringify(sorted));
  assert.equal(sorted[sorted.length - 1].strategy, 'random', JSON.stringify(sorted));
});

function winRate(player: ArtistStrategyId, cpu: ArtistStrategyId, matches = 8): number {
  let wins = 0;
  let games = 0;
  for (const catalog of ARTIST_CATALOGS) {
    for (let match = 0; match < matches; match += 1) {
      const seed = `${catalog.id}-${player}-${cpu}-${match}`;
      const ctx = { catalog, weekKey: `2027-W${match + 1}`, matchSeed: seed };
      const [a, b] = runSnakeDraft(catalog.songs, player, cpu, createSeededRandom(seed), ctx);
      games += 1;
      if (scoreDraftedAlbum(a, ctx).units > scoreDraftedAlbum(b, ctx).units) wins += 1;
    }
  }
  return wins / games;
}

test('the computer gets harder from easy to hard, and grabbing only hits loses', () => {
  const rates = CPU_LEVELS.map((cpu) => winRate('balanced', cpu.id));
  assert.ok(rates[0] > rates[1] && rates[1] > rates[2], `balanced player win rates ${rates.join(', ')}`);
  for (const cpu of CPU_LEVELS) assert.ok(winRate('hits', cpu.id) < 0.3, `hit-grabbing beats ${cpu.name} too often`);
});

test('a clearly better album rarely loses to a worse one', () => {
  // The weekly market is announced before the draft, so it can still swing a close call.
  let close = 0;
  let upsets = 0;
  for (const catalog of ARTIST_CATALOGS) {
    for (let match = 0; match < 20; match += 1) {
      const seed = `${catalog.id}-upset-${match}`;
      const ctx = { catalog, weekKey: `2027-W${match + 1}`, matchSeed: seed };
      const [a, b] = runSnakeDraft(catalog.songs, 'hits', 'cpu-vibe', createSeededRandom(seed), ctx);
      const ra = scoreDraftedAlbum(a, ctx);
      const rb = scoreDraftedAlbum(b, ctx);
      if (Math.abs(ra.grade - rb.grade) < 1.5) continue;
      close += 1;
      if (Math.sign(ra.units - rb.units) !== Math.sign(ra.grade - rb.grade)) upsets += 1;
    }
  }
  assert.ok(close > 0);
  assert.ok(upsets / close <= 0.05, `${upsets} upsets in ${close} matches`);
});

test('money left over goes into promotion instead of vanishing', () => {
  const picks = draftFor('balanced').map((pick, index) => (index === 6 ? { ...pick, song: kanye.songs.find((song) => songPrice(song) === 1 && song.roles.includes('outro'))! } : pick));
  const spent = picks.reduce((sum, pick) => sum + songPrice(pick.song), 0);
  const result = simulateArtistAlbum(picks, picks[1].song.id, context);
  const promo = result.reasons.find((reason) => reason.label.includes('promotion'));
  if (spent < ARTIST_BUDGET) assert.equal(promo?.units, promoUnitsFor(ARTIST_BUDGET - spent));
  // The first few dollars pay in full, then each extra dollar pays less.
  assert.equal(promoUnitsFor(2), 2 * PROMO_UNITS_PER_DOLLAR);
  assert.ok(promoUnitsFor(6) - promoUnitsFor(5) < PROMO_UNITS_PER_DOLLAR);
});

test('a full match plays from first pick to results in snake order', async () => {
  const { startMatch, playerPick, suggestions, chooseLeadSingle, finishMatch, budgetLeft, weekKeyFor } = await import('../src/lib/artistMode/session.ts');
  assert.equal(weekKeyFor(new Date(2027, 0, 4)), '2027-W01');
  let match = startMatch(kanye, 'normal', new Date(2027, 0, 13), 'seed-1');
  const firstRoundRival: number[] = [];
  while (match.player.length < 7) {
    const recs = suggestions(match);
    assert.equal(recs.length, 3);
    const before = match.rival.length;
    match = playerPick(match, recs[0].song.id);
    firstRoundRival.push(match.rival.length - before);
    assert.ok(budgetLeft(match.player) >= 0);
  }
  // You, then CPU CPU, you you, CPU CPU... the last round ends with the CPU.
  assert.deepEqual(firstRoundRival, [2, 0, 2, 0, 2, 0, 1]);
  assert.equal(match.rival.length, 7);
  const ids = new Set([...match.player, ...match.rival].map((pick) => pick.song.id));
  assert.equal(ids.size, 14);
  assert.ok(match.leadSingleId);
  const other = match.player.find((pick) => pick.song.id !== match.leadSingleId)!;
  match = chooseLeadSingle(match, other.song.id);
  assert.equal(match.leadSingleId, other.song.id);
  const result = finishMatch(match)!;
  assert.ok(result.player.units > 0 && result.rival.units > 0);
  assert.equal(result.margin, result.player.units - result.rival.units);
});

test('a pick you cannot afford or that is gone is ignored', async () => {
  const { startMatch, playerPick } = await import('../src/lib/artistMode/session.ts');
  let match = startMatch(kanye, 'easy', new Date(2027, 0, 13), 'seed-2');
  match = { ...match, player: [{ role: 'intro', song: { ...kanye.songs[0], fame: 99 } }, { role: 'intro', song: { ...kanye.songs[1], fame: 99 } }, { role: 'intro', song: { ...kanye.songs[2], fame: 99 } }, { role: 'intro', song: { ...kanye.songs[3], fame: 99 } }] };
  const expensive = match.available.find((song) => songPrice(song) === 5)!;
  assert.equal(playerPick(match, expensive.id), match);
  assert.equal(playerPick(match, 'not-a-song'), match);
});

test('a fan favorite suggestion always suits the slot when enough songs do', () => {
  for (const catalog of ARTIST_CATALOGS) {
    for (const role of ARTIST_ROLES) {
      for (const [budget, after] of [[22, 6], [11, 3], [5, 1]] as const) {
        const recs = recommendForRole(role.id, catalog.songs, budget, after);
        const suiting = catalog.songs.filter((song) => song.roles.includes(role.id) && songPrice(song) <= budget - after);
        if (suiting.length < 3) continue;
        for (const rec of recs.filter((r) => r.label === 'Fan favorite')) {
          assert.ok(rec.song.roles.includes(role.id), `${catalog.name} ${role.id}: ${rec.song.title} doesn't suit the slot`);
        }
      }
    }
  }
});

test('no draft ever gets stuck, even when one side hoards the cheapest songs', async () => {
  const { startMatch, playerPick, finishMatch, canAfford, songsForRound, budgetLeft } = await import('../src/lib/artistMode/session.ts');
  for (const catalog of ARTIST_CATALOGS) {
    for (const level of ['easy', 'normal', 'hard'] as const) {
      for (const style of ['cheapest', 'priciest'] as const) {
        let match = startMatch(catalog, level, new Date(2027, 0, 13), `stuck-${catalog.id}-${level}-${style}`);
        while (match.player.length < 7) {
          const options = songsForRound(match).filter((song) => canAfford(match, song));
          assert.ok(options.length > 0, `${catalog.id} ${level} ${style}: nothing to pick in round ${match.round + 1}`);
          options.sort((a, b) => (style === 'cheapest' ? songPrice(a) - songPrice(b) : songPrice(b) - songPrice(a)));
          match = playerPick(match, options[0].id);
          assert.ok(budgetLeft(match.player) >= 0 && budgetLeft(match.rival) >= 0, `${catalog.id} ${level} ${style}: over budget`);
        }
        assert.equal(match.rival.length, 7, `${catalog.id} ${level} ${style}: the computer got stuck`);
        assert.ok(finishMatch(match), `${catalog.id} ${level} ${style}: no result`);
      }
    }
  }
});

test('each match plays differently: the computer and the market change with the match', async () => {
  const { startMatch, playerPick, suggestions } = await import('../src/lib/artistMode/session.ts');
  const albums = new Set<string>();
  const markets = new Set<string>();
  for (let i = 0; i < 12; i += 1) {
    let match = startMatch(kanye, 'normal', new Date(2027, 0, 13), `vary-${i}`);
    markets.add(match.market.id);
    while (match.player.length < 7) match = playerPick(match, suggestions(match)[0].song.id);
    albums.add(match.rival.map((pick) => pick.song.id).join(','));
  }
  assert.ok(albums.size >= 4, `only ${albums.size} different computer albums in 12 matches`);
  assert.ok(markets.size >= 3, `only ${markets.size} different markets in 12 matches`);
});

test('two different albums in the same match get their own luck', () => {
  const ctx = { catalog: kanye, weekKey: '2027-W05', matchSeed: 'luck' };
  const [a, b] = runSnakeDraft(kanye.songs, 'balanced', 'cpu-crate', createSeededRandom('luck'), ctx);
  const luck = (picks: ArtistPick[]) => {
    const reasons = simulateArtistAlbum(picks, picks[1].song.id, ctx).reasons;
    const base = reasons.slice(0, -3).reduce((sum, reason) => sum + reason.units, 0);
    return reasons.find((reason) => reason.label === 'Release-week luck')!.units / base;
  };
  assert.notEqual(luck(a.picks).toFixed(4), luck(b.picks).toFixed(4));
});

test('the lead single starts on the song you drafted for that slot', async () => {
  const { startMatch, playerPick, suggestions } = await import('../src/lib/artistMode/session.ts');
  for (const catalog of ARTIST_CATALOGS.slice(0, 6)) {
    let match = startMatch(catalog, 'easy', new Date(2027, 0, 13), `lead-${catalog.id}`);
    while (match.player.length < 7) match = playerPick(match, suggestions(match)[0].song.id);
    assert.equal(match.leadSingleId, match.player.find((pick) => pick.role === 'lead')!.song.id);
  }
});

test('a weak lead single hurts more when it was not drafted for the lead slot', async () => {
  const { leadSingleUnits } = await import('../src/lib/artistMode/scoring.ts');
  const weak = kanye.songs.find((song) => song.fame < 50 && song.energy < 70)!;
  assert.ok(leadSingleUnits({ role: 'outro', song: weak }) < leadSingleUnits({ role: 'lead', song: weak }));
  const hit = kanye.songs.find((song) => song.fame >= 90 && song.energy >= 70)!;
  assert.ok(leadSingleUnits({ role: 'outro', song: hit }) < leadSingleUnits({ role: 'lead', song: hit }));
});

test('the computer levels get harder in real matches for every artist group', async () => {
  const { startMatch, playerPick, chooseLeadSingle, finishMatch, canAfford, songsForRound, handSongs } = await import('../src/lib/artistMode/session.ts');
  const { chooseSong } = await import('../src/lib/artistMode/draft.ts');
  const { budgetLeft, roundsLeftAfter, matchContext } = await import('../src/lib/artistMode/session.ts');
  const rate = (level: 'easy' | 'normal' | 'hard') => {
    let wins = 0;
    let games = 0;
    for (const catalog of ARTIST_CATALOGS) {
      for (let i = 0; i < 6; i += 1) {
        let match = startMatch(catalog, level, new Date(2027, 0, 13), `lvl-${catalog.id}-${i}`);
        while (match.player.length < 7) {
          const song = chooseSong('balanced', {
            role: ARTIST_ROLES[match.round].id,
            available: match.available,
            budgetLeft: budgetLeft(match.player),
            roundsLeftAfterThis: roundsLeftAfter(match.round),
            random: createSeededRandom('x'),
            picks: match.player,
            context: matchContext(match),
            choices: handSongs(match),
          })!;
          assert.ok(canAfford(match, song) || songsForRound(match).length === 0);
          const before = match.player.length;
          match = playerPick(match, song.id);
          assert.equal(match.player.length, before + 1, 'the pick was refused');
        }
        const result = finishMatch(chooseLeadSingle(match, match.leadSingleId!))!;
        games += 1;
        if (result.playerWon) wins += 1;
      }
    }
    return wins / games;
  };
  const rates = [rate('easy'), rate('normal'), rate('hard')];
  assert.ok(rates[0] > rates[1] && rates[1] > rates[2], `win rates ${rates.join(', ')}`);
  assert.ok(rates[0] >= 0.6 && rates[2] <= 0.4, `win rates ${rates.join(', ')}`);
});
