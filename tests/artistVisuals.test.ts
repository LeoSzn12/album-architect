import assert from 'node:assert/strict';
import test from 'node:test';

import { HYPE_CARDS } from '../src/lib/artistMode/hype.ts';
import { recommendForRole } from '../src/lib/artistMode/recommend.ts';
import { ARTIST_ROLES } from '../src/lib/artistMode/rules.ts';
import { getArtistCatalog } from '../src/data/artistCatalogs.ts';
import { HYPE_ICON, ROLE_ICON, barWidth, hypeIcon, initialsOf, marketIcon, shortReason } from '../src/lib/artistMode/visuals.ts';

test('every slot and every hype card has its own picture', () => {
  for (const role of ARTIST_ROLES) assert.ok(ROLE_ICON[role.id], `slot ${role.id} needs an icon`);
  assert.equal(new Set(Object.values(ROLE_ICON)).size, ARTIST_ROLES.length, 'slot icons should all differ');
  for (const card of HYPE_CARDS) assert.ok(HYPE_ICON[card.id], `hype card ${card.id} needs an icon`);
  assert.equal(hypeIcon('unknown'), '🃏');
  assert.equal(marketIcon('late-night'), '🌙');
  assert.equal(marketIcon('unknown'), '🔥');
});

test('every suggestion reason has a short version of at most three words', () => {
  const catalog = getArtistCatalog('kanye-west');
  assert.ok(catalog, 'Kanye catalog should exist');
  const seen = new Set<string>();
  for (const role of ARTIST_ROLES) {
    for (const budget of [22, 12, 6, 3]) {
      for (const rec of recommendForRole(role.id, catalog.songs, budget, 3)) seen.add(rec.label);
    }
  }
  assert.ok(seen.size > 3);
  for (const label of seen) {
    const short = shortReason(label);
    assert.notEqual(short, label, `"${label}" should have a short version`);
    assert.ok(short.split(' ').length <= 3, `"${short}" is too long`);
  }
  assert.equal(shortReason('Something new'), 'Something new');
});

test('cover stand-ins use up to two letters', () => {
  assert.equal(initialsOf('My Beautiful Dark Twisted Fantasy'), 'MB');
  assert.equal(initialsOf('ye'), 'Y');
  assert.equal(initialsOf('808s & Heartbreak'), '8H');
  assert.equal(initialsOf('!!!'), '♪');
});

test('breakdown bars share one scale per row and skip negatives', () => {
  assert.equal(barWidth(179, [179, 135]), 100);
  assert.equal(barWidth(135, [179, 135]), 75);
  assert.equal(barWidth(-5, [10, -5]), 0);
  assert.equal(barWidth(0, [0, 0]), 0);
  assert.equal(barWidth(1, [100, 1]), 4, 'a tiny value still shows a sliver');
});
