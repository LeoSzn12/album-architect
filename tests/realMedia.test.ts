import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import test from 'node:test';
import { dealRuleCards } from '../src/lib/firstWeek/ruleCards.ts';
import { FULL_PLAYERS, REAL_COVERS, SONG_CLIPS } from '../src/lib/realMedia.ts';
import { INKS, lookAt, lookFor, sleeveDataUrl, sleeveMarkup, songSleeve } from '../src/lib/sleeveArt.ts';
import { shipMediaLinks, shippedMedia, songArtwork } from '../src/lib/songMedia.ts';
import type { Song } from '../src/types/draft.ts';

const song = { id: 'x', title: 'Song', artist: 'Someone', featuredArtists: [], artwork: 'https://is1-ssl.mzstatic.com/a/600x600bb.jpg' } as unknown as Song;

test('real covers and song clips are on, the Spotify and YouTube players are off', () => {
  assert.equal(REAL_COVERS, true);
  assert.equal(SONG_CLIPS, true);
  assert.equal(FULL_PLAYERS, false);
});

test('covers and clips go by song id, so a saved album gets the right ones', () => {
  assert.equal(songArtwork(song), song.artwork);
  shipMediaLinks({ x: { artwork: 'https://is1-ssl.mzstatic.com/b/600x600bb.jpg', appleMusicPreviewUrl: 'https://audio-ssl.itunes.apple.com/x.m4a' }, y: {} });
  try {
    assert.equal(songArtwork(song), 'https://is1-ssl.mzstatic.com/b/600x600bb.jpg');
    assert.equal(shippedMedia(song).appleMusicPreviewUrl, 'https://audio-ssl.itunes.apple.com/x.m4a');
    // A cover that was taken out because it was wrong doesn't come back from an old save.
    assert.equal(songArtwork({ ...song, id: 'y' }), null);
  } finally {
    shipMediaLinks({});
  }
});

test('the players and store lookups all sit behind a switch', () => {
  const files = readdirSync('src', { recursive: true, encoding: 'utf8' }).filter((file) => /\.tsx?$/.test(file) && !file.startsWith('app/api') && !file.startsWith('data/'));
  for (const file of files) {
    const source = readFileSync(`src/${file}`, 'utf8');
    if (/<(RealSongPlayerModal|DockedMusicPlayer|EarRound|PlayButton)\b/.test(source) || /(itunes\.apple|api\.deezer)\.com/.test(source)) {
      assert.match(source, /REAL_COVERS|SONG_CLIPS/, `${file} doesn't check the switches`);
    }
    if (/<iframe/.test(source)) assert.match(source, /FULL_PLAYERS/, `${file} doesn't check the player switch`);
  }
});

test('without clips no seed deals a Snippet Round, and every other deal stays the same', () => {
  let swapped = 0;
  for (let index = 0; index < 400; index += 1) {
    const seed = `SEED-${index}`;
    const before = dealRuleCards(seed, true);
    const now = dealRuleCards(seed, false);
    assert.ok(!now.includes('snippet-round'));
    assert.equal(now.length, before.length);
    assert.equal(new Set(now).size, now.length);
    assert.ok(now.filter((id) => id.startsWith('mood-')).length < 2);
    if (before.includes('snippet-round')) swapped += 1;
    else assert.deepEqual(now, before);
  }
  assert.ok(swapped > 20);
});

test('drawn sleeves: the same album always looks the same, and albums differ', () => {
  assert.deepEqual(lookFor('Take Care'), lookFor(' take care '));
  assert.deepEqual(songSleeve({ title: 'A', artist: 'B', album: 'C' }), songSleeve({ title: 'Z', artist: 'B', album: 'C' }));
  const names = Array.from({ length: 200 }, (_, index) => `Album ${index}`);
  assert.ok(new Set(names.map((name) => JSON.stringify(lookFor(name)))).size > 130);
  assert.notDeepEqual(lookAt(0), lookAt(1));
});

test('drawn sleeves: every look is drawn, with no words and no outside address', () => {
  for (let ink = 0; ink < INKS.length; ink += 1) {
    for (let art = 0; art < 12; art += 1) {
      for (let layout = 0; layout < 4; layout += 1) {
        const markup = sleeveMarkup({ ink, art, layout });
        assert.doesNotMatch(markup, /undefined|NaN|http|<text|<image/);
      }
    }
  }
  assert.match(sleeveDataUrl(lookFor('x')), /^data:image\/svg\+xml,/);
});
