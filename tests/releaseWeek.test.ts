import assert from 'node:assert/strict';
import test from 'node:test';
import { ARTIST_CATALOGS } from '../src/data/artistCatalogs.ts';
import { runSnakeDraft, scoreDraftedAlbum } from '../src/lib/artistMode/draft.ts';
import { HYPE_CARDS, hypeUnits } from '../src/lib/artistMode/hype.ts';
import { WEEK_DAYS, leaderOn, salesAt, salesByDay } from '../src/lib/artistMode/releaseWeek.ts';
import { createSeededRandom } from '../src/lib/seededRandom.ts';

const RIVALS = ['cpu-hitmaker', 'cpu-crate', 'cpu-vibe', 'balanced', 'fit'] as const;

/** Two drafted albums and their weeks. */
function draft(round: number, player: 'hits' | 'fit' = 'hits') {
  const catalog = ARTIST_CATALOGS[round % ARTIST_CATALOGS.length];
  const seed = `week-${player}-${round}`;
  const context = { catalog, weekKey: '2027-W1', matchSeed: seed };
  const albums = runSnakeDraft(catalog.songs, player, RIVALS[round % RIVALS.length], createSeededRandom(seed), context);
  return albums.map((album) => scoreDraftedAlbum(album, context));
}

test('the week only goes up and ends on the exact final number, with any hype card', () => {
  for (let round = 0; round < 48; round += 1) {
    for (const album of draft(round)) {
      for (const card of [null, ...HYPE_CARDS]) {
        const hype = card ? hypeUnits(album.units, card) : 0;
        const days = salesByDay(album.parts, album.units + hype, hype);
        assert.equal(days.length, WEEK_DAYS.length);
        assert.equal(days[6], album.units + hype);
        assert.ok(days[0] > 0 && days[0] < days[6] * 0.5, `Friday ${days[0]} of ${days[6]}`);
        for (let day = 1; day < 7; day += 1) assert.ok(days[day] >= days[day - 1], `${card?.name} ${days.join()}`);
      }
    }
  }
});

test('a moment in the week falls between the days around it', () => {
  const days = [10, 20, 40, 50, 60, 70, 100];
  assert.equal(salesAt(days, 0), 0);
  assert.equal(salesAt(days, 1), 10);
  assert.equal(salesAt(days, 2.5), 30);
  assert.equal(salesAt(days, 7), 100);
  assert.equal(salesAt(days, 99), 100);
  assert.equal(leaderOn([[1], [2], [1]], 0), 1);
  assert.equal(leaderOn([[2], [2]], 0), null);
});

test('whoever leads on Friday can lose the week, but not so often that Friday means nothing', () => {
  let turned = 0;
  const rounds = 240;
  for (let round = 0; round < rounds; round += 1) {
    const week = draft(round, round % 2 ? 'hits' : 'fit').map((album) => salesByDay(album.parts, album.units));
    if (leaderOn(week, 0) !== leaderOn(week, 6)) turned += 1;
  }
  assert.ok(turned / rounds > 0.15 && turned / rounds < 0.6, `${turned} of ${rounds}`);
});
