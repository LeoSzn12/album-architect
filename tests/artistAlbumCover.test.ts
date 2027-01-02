import assert from 'node:assert/strict';
import test from 'node:test';

import { ARTIST_CATALOGS, getArtistCatalog } from '../src/data/artistCatalogs.ts';
import { albumQuery, baseAlbumTitle, coverKey, pickAlbum } from '../src/lib/artistMode/albumCover.ts';

const kanye = getArtistCatalog('kanye-west')!;
const song = (title: string) => {
  const found = kanye.songs.find((entry) => entry.title === title);
  assert.ok(found, `${title} should be in the Kanye list`);
  return found;
};

test('a guest verse is looked up on the host artist\'s album', () => {
  assert.deepEqual(albumQuery(song('American Boy')), { title: 'Shine', owner: 'Estelle', guest: true });
  assert.deepEqual(albumQuery(song('Run This Town')), { title: 'The Blueprint 3', owner: 'Jay-Z', guest: true });
  assert.deepEqual(albumQuery(song('Runaway')), { title: 'My Beautiful Dark Twisted Fantasy', owner: 'Kanye West', guest: false });
});

test('edition words in brackets stay part of the title', () => {
  assert.deepEqual(albumQuery({ album: "1989 (Taylor's Version)", artist: 'Taylor Swift' }), {
    title: "1989 (Taylor's Version)",
    owner: 'Taylor Swift',
    guest: false,
  });
  assert.equal(albumQuery({ album: 'Views (Deluxe)', artist: 'Drake' }).guest, false);
  assert.equal(albumQuery({ album: 'Insecure (Music from the HBO Original Series)', artist: 'SZA' }).guest, false);
});

test('store titles lose "- Single" and edition brackets before matching', () => {
  assert.equal(baseAlbumTitle('I Love It - Single'), 'iloveit');
  assert.equal(baseAlbumTitle('Graduation (Deluxe Edition)'), 'graduation');
  assert.equal(baseAlbumTitle("1989 (Taylor's Version)"), baseAlbumTitle("1989 (Taylor's Version)"));
});

test('the right album wins over a compilation or a stranger with the same title', () => {
  const art = (name: string) => `https://is1.example.com/${name}/100x100bb.jpg`;
  const runThisTown = pickAlbum(
    [
      { title: 'The Hits Collection, Volume One', artist: 'JAY-Z', artworkUrl: art('hits') },
      { title: 'The Blueprint 3', artist: 'JAY-Z', artworkUrl: art('bp3') },
    ],
    song('Run This Town'),
  );
  assert.equal(runThisTown?.artworkUrl, art('bp3'));

  const americanBoy = pickAlbum(
    [
      { title: 'Shine', artist: 'Some Band', artworkUrl: art('stranger') },
      { title: 'Shine', artist: 'Estelle', artworkUrl: art('estelle') },
    ],
    song('American Boy'),
  );
  assert.equal(americanBoy?.artworkUrl, art('estelle'));

  const deluxe = pickAlbum([{ title: 'Graduation (Deluxe)', artist: 'Kanye West', artworkUrl: art('grad') }], { album: 'Graduation', artist: 'Kanye West' });
  assert.equal(deluxe?.artworkUrl, art('grad'));

  assert.equal(pickAlbum([{ title: 'Kanye West Greatest Hits', artist: 'Kanye West', artworkUrl: art('x') }], song('Runaway')), null, 'no match beats a wrong cover');
  assert.equal(pickAlbum([{ title: 'Shine', artist: 'Estelle', artworkUrl: 'http://insecure.example.com/a.jpg' }], song('American Boy')), null);
});

test('songs on one album share one cover lookup', () => {
  assert.equal(coverKey(song('Runaway')), coverKey(song('POWER')));
  assert.notEqual(coverKey(song('Runaway')), coverKey(song('Stronger')));
});

test('every guest album names a host', () => {
  let guests = 0;
  for (const catalog of ARTIST_CATALOGS) {
    for (const entry of catalog.songs) {
      const query = albumQuery(entry);
      assert.ok(query.title.length > 0, `${entry.id} needs an album title`);
      if (query.guest) {
        guests += 1;
        assert.notEqual(query.owner, '', `${entry.id} needs a host`);
      }
    }
  }
  assert.ok(guests > 50, 'the lists hold many guest verses');
});

test('the next album in a series is not the one we asked for', () => {
  const wayne = (title: string) => ({ title, artist: 'Lil Wayne', artworkUrl: `https://is1.example.com/${title.length}/100x100bb.jpg` });
  const asked = { album: 'Tha Carter', artist: 'Lil Wayne' };
  assert.equal(pickAlbum([wayne('Tha Carter IV'), wayne('Tha Carter III (Deluxe)')], asked), null);
  assert.equal(pickAlbum([wayne('Tha Carter IV'), wayne('Tha Carter')], asked)?.title, 'Tha Carter');
  assert.ok(pickAlbum([{ ...wayne('The Blueprint (Explicit Version)'), artist: 'JAY-Z' }], { album: 'The Blueprint', artist: 'Jay-Z' }));
});
