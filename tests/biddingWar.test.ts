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
  maxBid,
  nominate,
  openSlots,
  place,
  raise,
  slotChoices,
  songOf,
  songSales,
  songsLeft,
  standings,
  startBidMatch,
  suits,
  talkingPoints,
  type BidMatch,
} from '../src/lib/biddingWar/auction.ts';
import { bidChallengeUrl, readBidChallenge } from '../src/lib/biddingWar/challenge.ts';
import { maskedTitle, sleeveTitle } from '../src/lib/biddingWar/media.ts';
import { bidLimit, chooseNomination, chooseSlot, fairPrice, type BidLevel } from '../src/lib/biddingWar/rival.ts';

const CATALOGS = ARTIST_CATALOGS.map(playableCatalog);
type Bidder = BidLevel | 'waits' | 'reads-the-room' | 'by-feel';

/** Plays a whole match. Raises are taken in seat order, which is as good as any with fixed limits. */
function playOut(seed: string, bidders: Bidder[], catalog = CATALOGS[0], first = 0, look?: (match: BidMatch) => void): BidMatch {
  let match = startBidMatch(catalog, bidders.map((_, index) => `P${index}`), seed, first);
  const limit = (seat: number) => {
    const who = bidders[seat];
    if (who === 'waits') return 2;
    if (who === 'reads-the-room') return Math.round(fairPrice(match, seat, songOf(match, match.lot!.songId)));
    return bidLimit(match, seat, who === 'by-feel' ? 'easy' : who);
  };
  for (let steps = 0; !isOver(match); steps += 1) {
    assert.ok(steps < 100, 'the match ends');
    const who = bidders[match.turn];
    match = nominate(match, chooseNomination(match, match.turn, who === 'easy' || who === 'normal' || who === 'hard' ? who : 'hard'));
    assert.ok(match.lot, 'a song always goes up');
    for (;;) {
      const next = match.seats.findIndex((_, seat) => canRaise(match, seat) && limit(seat) > match.lot!.price);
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
  const winRate = (me: Bidder, rival: BidLevel, games = 120) => {
    let wins = 0;
    for (let n = 0; n < games; n += 1) {
      const table = standings(playOut(`${me}-${rival}-${n}`, [me, rival], CATALOGS[n % CATALOGS.length], n));
      if (table[0].seat === 0) wins += 1;
    }
    return wins / games;
  };

  it('never pays to sit and wait for cheap songs', () => {
    for (const level of ['easy', 'normal', 'hard'] as BidLevel[]) assert.ok(winRate('waits', level) < 0.15, level);
  });

  it('rewards reading the room, and the levels get harder', () => {
    assert.ok(winRate('reads-the-room', 'normal') > 0.75);
    const easy = winRate('by-feel', 'easy');
    const hard = winRate('by-feel', 'hard');
    assert.ok(easy > 0.35 && easy < 0.65, `by feel against easy: ${easy}`);
    assert.ok(hard < easy - 0.1, `by feel against hard: ${hard}`);
  });
});

describe('bidding war challenge link', () => {
  const match = playOut('link-seed', ['normal', 'normal'], CATALOGS[2], 1);
  const link = bidChallengeUrl('https://game.test', match, 'hard', 1, ' Maya <b>')!;

  it('brings back the same board, rival and number', () => {
    const read = readBidChallenge(new URL(link).search, CATALOGS)!;
    assert.equal(read.units, albumSales(match.seats[0]));
    assert.deepEqual([read.level, read.first, read.name], ['hard', 1, 'Maya b']);
    assert.deepEqual(startBidMatch(read.catalog, ['', ''], read.seed).board.map((song) => song.id), match.board.map((song) => song.id));
  });

  it('turns down damaged links', () => {
    const value = new URL(link).searchParams.get('b')!;
    const [version, artist, level, first, seed] = value.split('.');
    const bad = ['', 'x', value + '.1', value.replace('hard', 'boss'), value.replace(artist, 'nobody'), [version, artist, level, first, seed, '00123'].join('.'), [version, artist, level, first, seed, 'zzzzz'].join('.'), [version, artist, level, '7', seed, '01234'].join('.')];
    for (const entry of bad) assert.equal(readBidChallenge(`?${new URLSearchParams({ b: entry })}`, CATALOGS), null, entry);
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
