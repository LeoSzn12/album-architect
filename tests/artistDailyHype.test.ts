import assert from 'node:assert/strict';
import test from 'node:test';
import { ARTIST_CATALOGS } from '../src/data/artistCatalogs.ts';
import { dailyArtist, dailyKey, dailyLabel, dailySeed, dailyStreak, recordDaily } from '../src/lib/artistMode/daily.ts';
import { HYPE_CARDS, dealHypeCards, hypeShareText, hypeUnits } from '../src/lib/artistMode/hype.ts';

test('daily artist: same artist for the same day, a new one the next day', () => {
  const key = '2026-12-18';
  assert.equal(dailyArtist(ARTIST_CATALOGS, key).id, dailyArtist([...ARTIST_CATALOGS].reverse(), key).id, 'order of the list does not matter');
  const days = Array.from({ length: 60 }, (_, index) => dailyKey(new Date(2026, 11, 1 + index)));
  for (let index = 1; index < days.length; index += 1) {
    assert.notEqual(dailyArtist(ARTIST_CATALOGS, days[index]).id, dailyArtist(ARTIST_CATALOGS, days[index - 1]).id, 'never the same two days running');
  }
  const seen = new Set(days.slice(0, ARTIST_CATALOGS.length).map((day) => dailyArtist(ARTIST_CATALOGS, day).id));
  assert.equal(seen.size, ARTIST_CATALOGS.length, 'every artist comes round');
  assert.equal(dailySeed(key), 'daily-2026-12-18');
  assert.equal(dailyLabel(key), 'Dec 18');
  assert.equal(dailyKey(new Date(2027, 0, 5, 23, 59)), '2027-01-05');
});

test('daily artist: best score and streak', () => {
  let record = { best: {} as Record<string, number> };
  record = recordDaily(record, '2026-12-16', 300_000);
  record = recordDaily(record, '2026-12-17', 310_000);
  record = recordDaily(record, '2026-12-17', 200_000);
  assert.equal(record.best['2026-12-17'], 310_000, 'a lower score does not replace the best');
  assert.equal(dailyStreak(record, '2026-12-17'), 2);
  assert.equal(dailyStreak(record, '2026-12-18'), 2, 'today not played yet keeps the streak');
  assert.equal(dailyStreak(record, '2026-12-19'), 0);
});

test('hype cards: a mix of good and bad, modest swings, different per player', () => {
  const good = HYPE_CARDS.filter((card) => card.share > 0).length;
  const bad = HYPE_CARDS.filter((card) => card.share < 0).length;
  assert.ok(good >= 4 && bad >= 4);
  for (const card of HYPE_CARDS) assert.ok(Math.abs(card.share) <= 0.1, `${card.name} swings 10% at most`);
  const average = HYPE_CARDS.reduce((sum, card) => sum + card.share, 0) / HYPE_CARDS.length;
  assert.ok(Math.abs(average) <= 0.02, 'about even on average');
  const cards = dealHypeCards('seed-1', 4);
  assert.equal(new Set(cards.map((card) => card.id)).size, 4);
  assert.deepEqual(dealHypeCards('seed-1', 4), cards, 'same seed, same cards');
  assert.equal(hypeUnits(400_000, { id: 'x', name: 'x', text: '', share: -0.07 }), -28_000);
  assert.equal(hypeShareText({ id: 'x', name: 'x', text: '', share: 0.08 }), '+8%');
});
