import assert from 'node:assert/strict';
import test from 'node:test';
import { bestMatch } from '../src/lib/previewLookup.ts';

const read = (song: { title: string; artist: string }) => song;

test('a lookup takes the right song, not a namesake or the artist\'s other hit', () => {
  const luke = [{ title: 'Country Girl (Shake It for Me)', artist: 'Luke Bryan' }, { title: 'Beautiful Crazy', artist: 'Luke Combs' }];
  assert.equal(bestMatch(luke, read, 'Beautiful Crazy', 'Luke Combs'), luke[1]);
  assert.equal(bestMatch(luke.slice(0, 1), read, 'Beautiful Crazy', 'Luke Combs'), undefined);
  const drake = [{ title: 'One Dance', artist: 'Drake' }, { title: 'Hotline Bling', artist: 'Drake' }];
  assert.equal(bestMatch(drake, read, 'Hotline Bling', 'Drake'), drake[1]);
});

test('remasters, features, guests and censored spellings still match', () => {
  assert.ok(bestMatch([{ title: 'Jolene (Remastered)', artist: 'Dolly Parton' }], read, 'Jolene', 'Dolly Parton'));
  assert.ok(bestMatch([{ title: 'Lean On (feat. MØ)', artist: 'Major Lazer & DJ Snake' }], read, 'Lean On', 'Major Lazer'));
  assert.ok(bestMatch([{ title: 'American Boy (feat. Kanye West)', artist: 'Estelle' }], read, 'American Boy', 'Kanye West', ['Estelle']));
  assert.ok(bestMatch([{ title: "F**kin' Problems", artist: 'A$AP Rocky' }], read, "Fuckin' Problems", 'A$AP Rocky'));
});

test('the album\'s own copy wins over a party mix, so the cover is right', () => {
  const results = [
    { title: 'Hey Ya!', artist: 'OutKast', album: '00s Party Mixtape' },
    { title: 'Hey Ya!', artist: 'OutKast', album: 'Speakerboxxx/The Love Below' },
  ];
  const readAll = (song: typeof results[number]) => song;
  assert.equal(bestMatch(results, readAll, 'Hey Ya!', 'OutKast', [], 'Speakerboxxx/The Love Below'), results[1]);
  assert.equal(bestMatch(results.slice(0, 1), readAll, 'Hey Ya!', 'OutKast', [], 'Speakerboxxx/The Love Below'), results[0]);
});

test('another song by the same artist is never taken for this one', () => {
  const tyler = [{ title: "You're a Mean One, Mr. Grinch", artist: 'Tyler, The Creator' }, { title: 'See You Again', artist: 'Tyler, The Creator' }];
  assert.equal(bestMatch(tyler, read, 'SIR BAUDELAIRE', 'Tyler, The Creator'), undefined);
  assert.ok(bestMatch([{ title: 'Father Stretch My Hands Part 1', artist: 'Kanye West' }], read, 'Father Stretch My Hands Pt. 1', 'Kanye West'));
});
