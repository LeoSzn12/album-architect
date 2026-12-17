import assert from 'node:assert/strict';
import test from 'node:test';

import { ARTIST_CATALOGS, getArtistCatalog } from '../src/data/artistCatalogs.ts';
import { runSnakeDraft, scoreDraftedAlbum } from '../src/lib/artistMode/draft.ts';
import { recommendForRole } from '../src/lib/artistMode/recommend.ts';
import { ARTIST_BUDGET, ARTIST_ROLES, roleFit, songPrice } from '../src/lib/artistMode/rules.ts';
import { simulateArtistAlbum, type ArtistMatchContext } from '../src/lib/artistMode/scoring.ts';
import type { ArtistPick } from '../src/lib/artistMode/types.ts';
import { createSeededRandom } from '../src/lib/seededRandom.ts';
import { runBalance } from '../scripts/artistModeBalance.ts';

const kanye = getArtistCatalog('kanye-west')!;
const context: ArtistMatchContext = { catalog: kanye, weekKey: '2027-W2', matchSeed: 'test' };

function draftFor(strategy: 'balanced' | 'hits'): ArtistPick[] {
  const [album] = runSnakeDraft(kanye.songs, strategy, 'cpu-vibe', createSeededRandom('fixed'));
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
    const [a, b] = runSnakeDraft(catalog.songs, 'hits', 'cpu-hitmaker', createSeededRandom(catalog.id));
    assert.ok(a.spent <= ARTIST_BUDGET && b.spent <= ARTIST_BUDGET);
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
    const base = reasons.slice(0, 3).reduce((sum, reason) => sum + reason.units, 0);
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
      assert.ok(recs.length >= 2, `${catalog.id} ${role.id} got ${recs.length}`);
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
  const rows = runBalance(20);
  const sorted = [...rows].sort((a, b) => b.averageUnits - a.averageUnits);
  assert.ok(sorted[0].averageUnits / sorted[1].averageUnits < 1.15, JSON.stringify(sorted));
  assert.equal(sorted[sorted.length - 1].strategy, 'random', JSON.stringify(sorted));
});
