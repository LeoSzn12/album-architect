import assert from 'node:assert/strict';
import test from 'node:test';

import { getArtistCatalog } from '../src/data/artistCatalogs.ts';
import { ARTIST_ROLES } from '../src/lib/artistMode/rules.ts';
import type { ArtistPick, ArtistRoleId } from '../src/lib/artistMode/types.ts';
import { albumVerdict, verdictCaption, verdictRoast } from '../src/lib/artistMode/verdict.ts';

const kanye = getArtistCatalog('kanye-west')!;
const song = (title: string) => {
  const found = kanye.songs.find((entry) => entry.title === title);
  assert.ok(found, `${title} should be in the Kanye list`);
  return found;
};
const album = (titles: string[], extra: Partial<Record<number, Partial<ArtistPick>>> = {}): ArtistPick[] =>
  titles.map((title, index) => ({ role: ARTIST_ROLES[index].id as ArtistRoleId, song: song(title), ...(extra[index] ?? {}) }));

test('the caption follows how far ahead or behind the album finished', () => {
  assert.equal(verdictCaption(560_000, 500_000).caption, 'Went Diamond');
  assert.equal(verdictCaption(520_000, 500_000).caption, 'Went Platinum');
  assert.equal(verdictCaption(505_000, 500_000).caption, 'Won by a Hair');
  assert.equal(verdictCaption(500_000, 500_000).caption, 'Dead Heat');
  assert.equal(verdictCaption(495_000, 500_000).caption, 'Robbed');
  assert.equal(verdictCaption(470_000, 500_000).caption, 'Mixed Reviews');
  assert.equal(verdictCaption(400_000, 500_000).caption, 'Total Flop');
  assert.equal(verdictCaption(400_000, null).caption, 'Dropped It');
});

test('the roast names what stands out about the picks', () => {
  const picks = album(['Dark Fantasy', 'Runaway', 'Black Skinhead', 'Ghost Town', 'Everything I Am', 'Hold My Liquor', 'Saint Pablo']);
  const lead = picks[1].song.id;
  assert.equal(verdictRoast({ units: 2, rivalUnits: 1, picks, leadSingleId: picks[0].song.id }), 'Made your intro the lead single. Bold.');
  const wild = album(['Dark Fantasy', 'Runaway'], { 1: { wildcard: true } });
  assert.equal(verdictRoast({ units: 2, rivalUnits: 1, picks: wild, leadSingleId: wild[1].song.id }), 'Wildcard on Runaway. Genius move.');
  assert.equal(verdictRoast({ units: 1, rivalUnits: 2, picks: wild, leadSingleId: wild[1].song.id }), 'Burned the Wildcard on Runaway.');
  const plain = verdictRoast({ units: 2, rivalUnits: 1, picks, leadSingleId: lead });
  assert.ok(plain.length > 10 && plain.length <= 60, plain);
});

test('every verdict is short enough for one line on a phone', () => {
  for (const [units, rival] of [[600, 500], [500, 500], [400, 500]] as const) {
    const verdict = albumVerdict({ units, rivalUnits: rival, picks: album(['Stronger', 'Gold Digger']), leadSingleId: song('Gold Digger').id });
    assert.ok(verdict.caption.length <= 20, verdict.caption);
    assert.ok(verdict.roast.length <= 70, verdict.roast);
    assert.ok(verdict.emoji.length > 0);
    assert.doesNotMatch(`${verdict.caption} ${verdict.roast}`, /official|certified|announc|leak|out now/i);
  }
});

test('the share text and story card carry the verdict and seven home-made album tiles', async () => {
  const { artistStoryText, formatArtistShareText } = await import('../src/lib/artistMode/artistShare.ts');
  const picks = album(['Dark Fantasy', 'Runaway', 'Black Skinhead', 'Ghost Town', 'Everything I Am', 'Hold My Liquor', 'Saint Pablo']);
  const input = { artistName: 'Kanye West', picks, leadSingleId: picks[1].song.id, units: 560_000, versus: { name: 'Hitmaker', units: 500_000 } };
  const story = artistStoryText(input);
  assert.equal(story.verdict.caption, 'Went Diamond');
  assert.equal(story.albums.length, 7);
  assert.equal(story.albums[0].icon, '🎬');
  assert.match(formatArtistShareText(input), /💎 Went Diamond: /);
});
