import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { ARTIST_CATALOGS } from '../src/data/artistCatalogs.ts';
import { playableCatalog } from '../src/lib/artistMode/songCheck.ts';
import {
  BID_BUDGET,
  BID_SLOTS,
  albumSales,
  boardSize,
  canRaise,
  dealBoard,
  hammer,
  isFull,
  isOver,
  isUncontested,
  lastBuyer,
  maxBid,
  nominate,
  openSlots,
  place,
  openingBid,
  raise,
  replaySales,
  slotChoices,
  songOf,
  songSales,
  songsLeft,
  standings,
  startBidMatch,
  suits,
  takeAlone,
  talkingPoints,
  worthTo,
  type BidMatch,
} from '../src/lib/biddingWar/auction.ts';
import { bidChallengeUrl, bidDare, readBidChallenge } from '../src/lib/biddingWar/challenge.ts';
import { maskedTitle, sleeveTitle } from '../src/lib/biddingWar/media.ts';
import { packBid, unpackBid } from '../src/lib/biddingWar/savedBid.ts';
import { asSeen, bidLimit, chooseNomination, chooseSlot, walkAwayPrice, type BidLevel } from '../src/lib/biddingWar/rival.ts';

const CATALOGS = ARTIST_CATALOGS.map(playableCatalog);
type Bidder = BidLevel | 'waits' | 'thinks-ahead' | 'reads-bars' | 'up-to-12';

/** Plays a whole match. Raises are taken in seat order, which is as good as any with fixed limits. */
function playOut(seed: string, bidders: Bidder[], catalog = CATALOGS[0], first = 0, look?: (match: BidMatch) => void): BidMatch {
  let match = startBidMatch(catalog, bidders.map((_, index) => `P${index}`), seed, first);
  const think = (seat: number) => {
    const who = bidders[seat];
    if (isFull(match.seats[seat])) return 0;
    const song = songOf(match, match.lot!.songId);
    if (who === 'waits') return 2;
    if (who === 'up-to-12') return openingBid(song) >= 2 ? 12 : 1;
    if (who === 'thinks-ahead') return walkAwayPrice({ ...match, lot: null }, seat, song);
    // Pays more for longer bars and keeps some money for every open slot.
    if (who === 'reads-bars') return (match.seats[seat].cash / openSlots(match.seats[seat]).length) * (worthTo(match.seats[seat], song).sales / 62_000) ** 2;
    return bidLimit(match, seat, who);
  };
  for (let steps = 0; !isOver(match); steps += 1) {
    assert.ok(steps < 100, 'the match ends');
    const who = bidders[match.turn];
    match = nominate(match, chooseNomination(match, match.turn, who === 'easy' || who === 'normal' || who === 'hard' ? who : 'hard'));
    assert.ok(match.lot, 'a song always goes up');
    const limits = match.seats.map((_, seat) => think(seat));
    for (;;) {
      const next = match.seats.findIndex((_, seat) => canRaise(match, seat) && limits[seat] > match.lot!.price);
      if (next < 0) break;
      match = raise(match, next);
    }
    match = hammer(match);
    if (match.placing) match = place(match, chooseSlot(match, match.placing.holder, songOf(match, match.placing.songId)));
    look?.(match);
  }
  return match;
}

describe('bidding war board', () => {
  it('deals every artist a full board with enough songs for every slot', () => {
    for (const catalog of CATALOGS) {
      for (const players of [2, 3, 4]) {
        for (let n = 0; n < 5; n += 1) {
          const board = dealBoard(catalog.songs, players, `${n}`);
          assert.equal(board.length, boardSize(players), catalog.name);
          assert.equal(new Set(board.map((song) => song.id)).size, board.length);
          for (const slot of BID_SLOTS) assert.ok(board.filter((song) => suits(song, slot.id)).length >= players, `${catalog.name} ${slot.id} for ${players}`);
        }
      }
    }
  });

  it('is the same for the same seed and different for another', () => {
    const ids = (seed: string) => dealBoard(CATALOGS[1].songs, 2, seed).map((song) => song.id).join();
    assert.equal(ids('a'), ids('a'));
    assert.notEqual(ids('a'), ids('b'));
  });
});

describe('bidding war rules', () => {
  const start = () => startBidMatch(CATALOGS[1], ['Maya', 'Dev'], 'rules');

  it('gives the opener the bid and lets the other raise by $1', () => {
    const open = nominate(start(), start().board[0].id);
    assert.equal(open.lot?.holder, 0);
    assert.equal(raise(open, 0), open, 'you cannot outbid yourself');
    const raised = raise(open, 1);
    assert.equal(raised.lot?.holder, 1);
    assert.equal(raised.lot?.price, open.lot!.price + 1);
    assert.equal(nominate(raised, raised.board[1].id), raised, 'one song at a time');
  });

  it('always keeps $1 back for every open slot', () => {
    let match = nominate(start(), start().board[0].id);
    for (let turn = 1; turn < 200; turn += 1) match = raise(match, turn % 2);
    assert.equal(match.lot?.price, BID_BUDGET - (BID_SLOTS.length - 1));
    assert.ok(isUncontested(match));
  });

  it('only offers slots the song suits, unless it suits none that are open', () => {
    const match = start();
    for (const song of match.board) {
      const won = hammer(nominate(match, song.id));
      if (won.placing) assert.ok(slotChoices(won).every((slot) => suits(song, slot)));
      else assert.ok(suits(song, won.sales[0].slot));
    }
  });

  it('finishes with full albums, nobody in debt and no song sold twice', () => {
    for (let n = 0; n < 60; n += 1) {
      const bidders = (['normal', 'hard', 'easy', 'waits'] as Bidder[]).slice(0, 2 + (n % 3));
      const match = playOut(`end-${n}`, bidders, CATALOGS[n % CATALOGS.length], n, (now) => {
        for (const seat of now.seats) assert.ok(isFull(seat) || maxBid(seat) >= 1, 'everyone can still finish');
      });
      assert.ok(match.seats.every((seat) => seat.cash >= 0 && openSlots(seat).length === 0));
      assert.equal(new Set(match.sales.map((sale) => sale.songId)).size, match.seats.length * BID_SLOTS.length);
      assert.equal(songsLeft(match).length, match.board.length - match.sales.length);
      match.seats.forEach((seat, index) => {
        const paid = match.sales.filter((sale) => sale.holder === index).reduce((sum, sale) => sum + sale.price, 0);
        assert.equal(seat.cash, BID_BUDGET - paid);
      });
      const table = standings(match);
      assert.equal(table[0].units, Math.max(...match.seats.map(albumSales)));
      assert.ok(talkingPoints(match)?.steal);
    }
  });

  it('pays more for a song where it belongs', () => {
    const slow = CATALOGS[1].songs.find((song) => suits(song, 'slow') && !suits(song, 'banger'))!;
    assert.ok(songSales(slow, 'slow') > songSales(slow, 'banger'));
  });
});

describe('bidding war balance', () => {
  const winRate = (me: Bidder, rival: BidLevel, games = 72) => {
    let wins = 0;
    for (let n = 0; n < games; n += 1) {
      const table = standings(playOut(`${me}-${rival}-${n}`, [me, rival], CATALOGS[n % CATALOGS.length], n));
      if (table[0].seat === 0) wins += 1;
    }
    return wins / games;
  };

  it('never pays to sit and wait for cheap songs', () => {
    for (const level of ['easy', 'normal', 'hard'] as BidLevel[]) assert.ok(winRate('waits', level, 36) < 0.15, level);
  });

  it('gets harder by level, and no single rule beats it', () => {
    const easy = winRate('reads-bars', 'easy');
    const normal = winRate('reads-bars', 'normal');
    const hard = winRate('reads-bars', 'hard');
    assert.ok(easy > 0.55, `reading the bars against easy: ${easy}`);
    assert.ok(normal < easy && hard < normal, `${easy}, ${normal}, ${hard}`);
    assert.ok(winRate('up-to-12', 'normal') < 0.68);
    assert.ok(winRate('up-to-12', 'hard') < 0.5);
    assert.ok(winRate('thinks-ahead', 'normal') > 0.55, 'thinking ahead pays');
  });

  it('does not let the computer know the mystery song', () => {
    for (let n = 0; n < 20; n += 1) {
      const match = startBidMatch(CATALOGS[n % CATALOGS.length], ['You', 'Rival'], `mystery-${n}`);
      const real = songOf(match, match.mysteryId);
      // Same opening bid and slots, very different song: the computer must bid the same.
      const twin = { ...real, acclaim: real.acclaim > 80 ? 40 : 99 };
      const other = { ...match, board: match.board.map((song) => (song.id === real.id ? twin : song)) };
      assert.equal(bidLimit(nominate(match, real.id), 1, 'hard'), bidLimit(nominate(other, twin.id), 1, 'hard'));
      assert.notEqual(asSeen(match, real).acclaim, undefined);
    }
  });
});

describe('bidding war to the end and back', () => {
  it('lets the last buyer take songs without an auction', () => {
    let match = playOut('solo-end', ['waits', 'hard'], CATALOGS[3]);
    const cut = match.sales.findIndex((_, at) => lastBuyer(replaySales(startBidMatch(CATALOGS[3], ['P0', 'P1'], 'solo-end'), match.sales.slice(0, at))!) !== null);
    match = replaySales(startBidMatch(CATALOGS[3], ['P0', 'P1'], 'solo-end'), match.sales.slice(0, cut))!;
    const seat = lastBuyer(match)!;
    const open = openSlots(match.seats[seat]).length;
    const next = takeAlone(match, songsLeft(match)[0].id);
    assert.equal(openSlots(next.seats[seat]).length, open - 1);
    assert.equal(next.placing, null);
  });

  it('saves a match after any sale and brings it back the same', () => {
    const done = playOut('save-me', ['normal', 'hard', 'easy'], CATALOGS[4], 2);
    for (let at = 0; at <= done.sales.length; at += 1) {
      const match = replaySales(startBidMatch(CATALOGS[4], ['P0', 'P1', 'P2'], 'save-me', 2), done.sales.slice(0, at))!;
      const back = unpackBid(packBid({ match, mode: 'table', level: 'normal', first: 2, slow: true, toBeat: null, tries: 1 }), CATALOGS)!;
      assert.deepEqual(back.match.seats, match.seats);
      assert.equal(back.match.turn, match.turn);
      assert.equal(back.slow, true);
    }
  });

  it('turns down damaged saves', () => {
    const match = playOut('save-bad', ['normal', 'hard'], CATALOGS[0]);
    const good = JSON.parse(packBid({ match, mode: 'computer', level: 'hard', first: 0, slow: false, toBeat: null, tries: 1 }));
    assert.ok(unpackBid(JSON.stringify(good), CATALOGS));
    const sale = good.sales[0];
    for (const bad of [null, 'x', '{}', { ...good, v: 2 }, { ...good, artist: 'nobody' }, { ...good, sales: [[...sale.slice(0, 2), 99, sale[3]]] }, { ...good, sales: [sale, sale] }, { ...good, sales: [[99, 0, 1, 0]] }, { ...good, names: ['a'] }]) {
      assert.equal(unpackBid(typeof bad === 'string' || bad === null ? bad : JSON.stringify(bad), CATALOGS), null);
    }
  });
});

describe('bidding war challenge link', () => {
  const match = playOut('link-seed', ['normal', 'normal'], CATALOGS[2], 1);
  const link = bidChallengeUrl('https://game.test', match, 'hard', 1, ' Maya <b>', 3)!;

  it('brings back the same board, rival and number', () => {
    const read = readBidChallenge(new URL(link).search, CATALOGS)!;
    assert.equal(read.units, albumSales(match.seats[0]));
    assert.deepEqual([read.level, read.first, read.name, read.tries], ['hard', 1, 'Maya b', 3]);
    assert.deepEqual(startBidMatch(read.catalog, ['', ''], read.seed).board.map((song) => song.id), match.board.map((song) => song.id));
  });

  it('turns down damaged links', () => {
    const value = new URL(link).searchParams.get('b')!;
    const [version, artist, level, first, seed, picks, paid] = value.split('.');
    const bad = ['', 'x', value + '.1', value.replace('hard', 'boss'), value.replace(artist, 'nobody'), [version, artist, level, first, seed, '00123', paid, 1].join('.'), [version, artist, level, first, seed, 'zzzzz', paid, 1].join('.'), [version, artist, level, '7', seed, picks, paid, 1].join('.'), [version, artist, level, first, seed, picks, '99999', 1].join('.'), [version, artist, level, first, seed, picks].join('.')];
    for (const entry of bad) assert.equal(readBidChallenge(`?${new URLSearchParams({ b: entry })}`, CATALOGS), null, entry);
  });
});

describe('bidding war dare', () => {
  it('says how it ended and names the best buy', () => {
    const match = playOut('dare', ['thinks-ahead', 'easy'], CATALOGS[1]);
    const lead = albumSales(match.seats[0]) - albumSales(match.seats[1]);
    assert.match(bidDare(match), lead > 0 ? /^I got .+ for \$\d+ and beat P1 by \d+K\. Bet you can't\.$/ : /and still lost to P1/);
  });
});

describe('mystery song', () => {
  it('turns over a letter with each bid and never gives the whole name away', () => {
    assert.equal(maskedTitle("God's Plan", 0), "G__'_ P___");
    const count = (text: string) => [...text].filter((char) => char === '_').length;
    assert.equal(count(maskedTitle("God's Plan", 2)), count(maskedTitle("God's Plan", 0)) - 2);
    assert.equal(count(maskedTitle("God's Plan", 99)), 1);
  });

  it('shortens long titles for a sleeve', () => {
    assert.equal(sleeveTitle('Pound Cake / Paris Morton Music 2'), 'Pound Cake');
    assert.equal(sleeveTitle('(No One Knows Me) Like the Piano'), '(No One Knows Me) Like the Piano');
  });
});
