import test from 'node:test';
import assert from 'node:assert/strict';
import { ARTIST_CATALOGS } from '../src/data/artistCatalogs.ts';
import type { ArtistRoleId, ArtistSong } from '../src/lib/artistMode/types.ts';

const SLOTS: ArtistRoleId[] = ['intro', 'lead', 'banger', 'feature', 'slow', 'deep', 'outro'];

function tagged(songs: ArtistSong[], role: ArtistRoleId): ArtistSong[] {
  return songs.filter((song) => song.roles.includes(role));
}

function averageEnergy(songs: ArtistSong[]): number {
  return songs.reduce((sum, song) => sum + song.energy, 0) / songs.length;
}

test('every artist has at least 6 songs for every slot', () => {
  for (const catalog of ARTIST_CATALOGS) {
    for (const role of SLOTS) {
      const count = tagged(catalog.songs, role).length;
      assert.ok(count >= 6, `${catalog.name} has only ${count} songs tagged ${role}`);
    }
  }
});

test('a song tagged for the feature slot always has a featured artist', () => {
  for (const catalog of ARTIST_CATALOGS) {
    for (const song of tagged(catalog.songs, 'feature')) {
      assert.ok(song.features.length > 0, `${catalog.name}: ${song.title} is tagged feature but has no featured artist`);
    }
  }
});

test('bangers are high energy and slow songs are low energy', () => {
  for (const catalog of ARTIST_CATALOGS) {
    const bangers = tagged(catalog.songs, 'banger');
    const slow = tagged(catalog.songs, 'slow');
    assert.ok(averageEnergy(bangers) >= 78, `${catalog.name} bangers average ${averageEnergy(bangers).toFixed(0)} energy`);
    assert.ok(averageEnergy(slow) <= 58, `${catalog.name} slow songs average ${averageEnergy(slow).toFixed(0)} energy`);
    for (const song of bangers) assert.ok(song.energy >= 75, `${catalog.name}: banger ${song.title} has only ${song.energy} energy`);
    for (const song of slow) assert.ok(song.energy <= 65, `${catalog.name}: slow song ${song.title} has ${song.energy} energy`);
  }
});

test('no song is tagged both banger and slow', () => {
  for (const catalog of ARTIST_CATALOGS) {
    for (const song of catalog.songs) {
      assert.ok(!(song.roles.includes('banger') && song.roles.includes('slow')), `${catalog.name}: ${song.title} is tagged banger and slow`);
    }
  }
});
