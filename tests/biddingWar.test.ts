import assert from 'node:assert/strict';
import test from 'node:test';
import { runBidBalance } from '../scripts/bidBalance.ts';
import { ARTIST_CATALOGS } from '../src/data/artistCatalogs.ts';
import { FIRST_WEEK_RECORDS } from '../src/data/firstWeekRecords.ts';
import { playableCatalog } from '../src/lib/artistMode/songCheck.ts';
import { makeBeat } from '../src/lib/biddingWar/beat.ts';
import { GROUP_MAX, challengeUrl, dare, groupOf, readChallenge, reply, units } from '../src/lib/biddingWar/challenge.ts';
import { FIRST_LETTERS, maskedTitle, nameSteps, sleeveTitle } from '../src/lib/biddingWar/media.ts';
import { finishAlone, hearsAt, hunch, limitFor, startingMoney, thinkingTime, type Level } from '../src/lib/biddingWar/rival.ts';
import { BUDGET, SPOTS, albumSales, bid, canBid, current, dropCount, gotAway, hammer, isOver, maxBid, openSpots, pull, replay, revealOrder, songSales, standings, startMatch, tierOf, wouldAdd, type Match } from '../src/lib/biddingWar/rules.ts';
import { countsToday, dailyNumber, dailyText, dayOf, logDaily, marksOf, outsellArtist, outsellSeed, readLog, resultOf, streakOf } from '../src/lib/biddingWar/daily.ts';
import { WORTH_SHOWS, closesAt } from '../src/lib/biddingWar/media.ts';
import { packBid, unpackBid } from '../src/lib/biddingWar/savedBid.ts';

const CATALOGS = ARTIST_CATALOGS.map(playableCatalog);
const DRAKE = CATALOGS.find((catalog) => catalog.id === 'drake')!;
const LEVELS: Level[] = ['easy', 'normal', 'hard'];

const solo = (seed: string, level: Level = 'normal', catalog = DRAKE) => startMatch(catalog, ['You', 'Hitmaker'], seed, startingMoney(level));
const sell = (match: Match, seat: number, price: number, blind = false) => {
  let now = match;
  while (now.lot.price < price) now = { ...now, lot: { price: price, holder: seat, ears: blind ? [seat] : [] } };
  return hammer(now);
};

/** A whole match against the computer. The player pays up to `mine` for a song it knows. */
function playOut(match: Match, level: Level, mine: (now: Match) => number): Match {
  let now = match;
  while (!isOver(now) && maxBid(now.seats[0]) > 0) {
    const song = current(now)!;
    const limits = [mine(now), limitFor(now, 1, song, level)];
    for (let turn = 0; ; turn = 1 - turn) {
      const other = 1 - turn;
      if (canBid(now, turn) && now.lot.price < limits[turn]) now = bid(now, turn, false);
      else if (!(canBid(now, other) && now.lot.price < limits[other])) break;
    }
    now = hammer(now);
  }
  return finishAlone(now, 1);
}

test('every artist has a real first week to beat, and it can be beaten but not by just any album', () => {
  for (const catalog of CATALOGS) {
    const record = FIRST_WEEK_RECORDS[catalog.id];
    assert.ok(record?.units > 100_000, catalog.id);
    const match = startMatch(catalog, ['a', 'b'], 'record');
    const sales = catalog.songs.map((song) => songSales(match, song)).sort((a, b) => b - a);
    const sum = (list: number[]) => list.reduce((total, value) => total + value, 0);
    assert.ok(sum(sales.slice(0, 5)) > record.units * 1.3, `${catalog.id}: the best five beat it`);
    const middle = Math.floor(sales.length / 2);
    assert.ok(sum(sales.slice(middle, middle + 5)) < record.units * 0.7, `${catalog.id}: five middling songs don't`);
  }
});

test('the songs are the same for the same seed, all different, with smashes and deep cuts in every match', () => {
  for (const catalog of CATALOGS) {
    for (const players of [2, 3, 4]) {
      for (let round = 0; round < 12; round += 1) {
        const names = Array.from({ length: players }, (_, index) => `P${index}`);
        const match = startMatch(catalog, names, `deal-${round}`);
        assert.equal(match.drops.length, dropCount(players));
        assert.equal(new Set(match.drops.map((song) => song.id)).size, match.drops.length);
        assert.deepEqual(startMatch(catalog, names, `deal-${round}`).drops, match.drops);
        const tiers = match.drops.map((song) => tierOf(match, song));
        assert.ok(tiers.filter((tier) => tier === 'smash').length >= 2, `${catalog.id} smashes`);
        assert.ok(tiers.includes('deep'), `${catalog.id} deep cuts`);
      }
    }
  }
});

test('bids go up a dollar at a time, nobody outbids themselves, and $1 stays back for every open spot', () => {
  let match = solo('money');
  assert.equal(maxBid(match.seats[0]), BUDGET - 4);
  match = bid(match, 0, true);
  assert.deepEqual(match.lot, { price: 1, holder: 0, ears: [0] });
  assert.equal(bid(match, 0, true), match);
  match = bid(match, 1, false);
  assert.deepEqual(match.lot, { price: 2, holder: 1, ears: [0] });
  for (let turn = 0; turn < 60; turn += 1) match = bid(match, turn % 2, false);
  assert.equal(match.lot.price, BUDGET - 4);
  const sold = hammer(match);
  assert.equal(openSpots(sold.seats[match.lot.holder!]), 4);
  assert.equal(sold.seats[match.lot.holder!].cash, 4);
});

test('a full album can still bid: the best five stay, and the match goes on to the last song', () => {
  for (let round = 0; round < 20; round += 1) {
    let match = solo(`full-${round}`, 'normal', CATALOGS[round % CATALOGS.length]);
    const bought: number[] = [];
    while (!isOver(match)) {
      bought.push(songSales(match, current(match)!));
      match = sell(match, 0, 1);
      assert.deepEqual(match.seats[0].album.map((win) => songSales(match, win.song)).sort((a, b) => b - a), [...bought].sort((a, b) => b - a).slice(0, SPOTS));
    }
    assert.equal(match.sales.length, match.drops.length);
    assert.equal(match.seats[0].cash, BUDGET - match.drops.length);
  }
  // With nothing left to spend, a full album is done.
  let broke = solo('broke');
  for (const price of [16, 1, 1, 1, 1]) broke = sell(broke, 0, price);
  assert.equal(maxBid(broke.seats[0]), 0);
  assert.equal(canBid(broke, 0), false);
  assert.equal(isOver(broke), false);
});

test('without clips: big songs in the second half are fought over, and knowing songs beats tapping everything', () => {
  const MATCHES = 360;
  const careful = runBidBalance('holds back early', 'normal', MATCHES, false);
  // Nearly all of these used to go for a dollar, because the computer's album was full.
  assert.ok(careful.lateFree < 0.05, `free: ${careful.lateFree}`);
  assert.ok(careful.lateFought > 0.65, `fought: ${careful.lateFought}`);
  const fan = runBidBalance('paces, quick ear', 'normal', MATCHES, false);
  const paced = runBidBalance('paces money', 'normal', MATCHES, false);
  // With no clip to hear, everyone reads the same letters, and nobody is paid for an early guess.
  assert.ok(Math.abs(fan.beatsRecord - paced.beatsRecord) < 0.08, `a quick eye ${fan.beatsRecord}, without one ${paced.beatsRecord}`);
  for (const name of ['taps blind to $1', 'taps blind to $3', 'taps blind to $5', 'mashes to $3', 'mashes to $5']) {
    const masher = runBidBalance(name, 'normal', MATCHES, false);
    assert.ok(masher.beatsRecord < fan.beatsRecord - 0.1, `${name}: ${masher.beatsRecord}, a quick eye ${fan.beatsRecord}`);
    // This used to win most matches: a tap in the first second closed the sale before anyone could read a letter.
    assert.ok(masher.beatsComputer < 0.35, `${name} beats the computer ${masher.beatsComputer}`);
  }
  assert.ok(paced.beatsComputer > 0.5, `a fair fight: ${paced.beatsComputer}`);
});

test('with clips: big songs are fought over too, and a quick ear gets them cheap', () => {
  const MATCHES = 360;
  const careful = runBidBalance('holds back early', 'normal', MATCHES, true);
  assert.ok(careful.lateFree < 0.05, `free: ${careful.lateFree}`);
  assert.ok(careful.lateFought > 0.65, `fought: ${careful.lateFought}`);
  const fan = runBidBalance('paces, quick ear', 'normal', MATCHES, true);
  const paced = runBidBalance('paces money', 'normal', MATCHES, true);
  assert.ok(fan.beatsRecord > paced.beatsRecord + 0.04, `a quick ear ${fan.beatsRecord}, without one ${paced.beatsRecord}`);
  assert.ok(fan.earSteals > 0.35, `steals: ${fan.earSteals}`);
  // Someone who knows none of the songs waits for the worth to show, and still has a game.
  const stranger = runBidBalance('knows no songs', 'normal', MATCHES, true);
  assert.ok(stranger.beatsComputer > 0.33, `knows no songs: ${stranger.beatsComputer}`);
  assert.ok(fan.beatsComputer > stranger.beatsComputer + 0.15, `a quick ear ${fan.beatsComputer}, knows no songs ${stranger.beatsComputer}`);
  for (const name of ['taps blind to $1', 'taps blind to $3', 'taps blind to $5', 'mashes to $3', 'mashes to $5']) {
    const masher = runBidBalance(name, 'normal', MATCHES, true);
    assert.ok(masher.beatsComputer < fan.beatsComputer - 0.15, `${name} beats the computer ${masher.beatsComputer}, a quick ear ${fan.beatsComputer}`);
    assert.ok(masher.beatsRecord < fan.beatsRecord - 0.1, `${name}: ${masher.beatsRecord}, a quick ear ${fan.beatsRecord}`);
  }
});

test('one song is the gold record: it sells double, it is one people know, and it never comes first or last', () => {
  for (const catalog of CATALOGS) {
    for (const players of [2, 3, 4]) {
      for (let round = 0; round < 12; round += 1) {
        const names = Array.from({ length: players }, (_, index) => `P${index}`);
        const match = startMatch(catalog, names, `gold-${round}`);
        const song = match.drops[match.gold!];
        assert.ok(match.gold! >= Math.floor(match.drops.length * 0.6) && match.gold! < match.drops.length - 1, `${match.gold} of ${match.drops.length}`);
        assert.notEqual(tierOf({ ...match, gold: null }, song), 'deep', song.title);
        assert.ok(Math.abs(songSales(match, song) - 2 * songSales({ ...match, gold: null }, song)) <= 1);
        // The same songs as before there was one, in case an old link opens.
        const old = startMatch(catalog, names, `gold-${round}`, [], false);
        assert.equal(old.gold, null);
        assert.deepEqual(new Set(old.drops), new Set(match.drops));
      }
    }
  }
});

test('the gold record matters without deciding the match by itself', () => {
  const fan = runBidBalance('paces money', 'normal', 360, true);
  assert.ok(fan.goldWins > 0.5 && fan.goldWins < 0.8, `whoever has it wins ${fan.goldWins}`);
  assert.ok(fan.goldPrice > 5, `it goes for ${fan.goldPrice}`);
  assert.ok(fan.turns > 0.35, `whoever leads at halfway loses ${fan.turns}`);
});

test('what a song would add is all of it, or what it beats the smallest by once the album is full', () => {
  let match = solo('adds');
  assert.equal(wouldAdd(match, 0, current(match)!), songSales(match, current(match)!));
  for (let song = 0; song < SPOTS; song += 1) match = sell(match, 0, 1);
  while (!isOver(match)) {
    const before = albumSales(match, match.seats[0]);
    const adds = wouldAdd(match, 0, current(match)!);
    match = sell(match, 0, 1);
    assert.equal(albumSales(match, match.seats[0]), before + adds);
  }
});

test('a bid by ear pays a dollar back, but never less than a dollar, and only when a clip played', () => {
  const two = bid(bid(bid(solo('back'), 0, true), 1, false), 0, false);
  assert.equal(hammer(two, true).seats[0].cash, BUDGET - 2);
  assert.equal(hammer(two, true).sales[0].price, 2);
  assert.equal(hammer(two, false).sales[0].price, 3);
  assert.equal(hammer(bid(solo('back'), 0, true), true).sales[0].price, 1);
  assert.equal(hammer(bid(solo('back'), 0, false), true).sales[0].byEar, false);
});

test('a song nobody wants goes by, and the match ends when the songs do', () => {
  let match = solo('quiet');
  while (!isOver(match)) match = hammer(match);
  assert.equal(match.sales.length, match.drops.length);
  assert.ok(match.sales.every((sale) => sale.holder === null && sale.price === 0));
  assert.equal(current(match), null);
  assert.equal(hammer(match), match);
});

test('a song counts as bought by ear when the buyer was in before the letters', () => {
  assert.equal(nameSteps(FIRST_LETTERS - 0.01), 0);
  assert.equal(nameSteps(FIRST_LETTERS), 1);
  const early = hammer(bid(solo('ear'), 0, true));
  assert.equal(early.seats[0].album[0].byEar, true);
  const held = hammer(bid(bid(bid(solo('ear'), 0, true), 1, true), 0, false));
  assert.equal(held.seats[0].album[0].byEar, true);
  const late = hammer(bid(bid(solo('ear'), 0, true), 1, false));
  assert.equal(late.seats[1].album[0].byEar, false);
});

test('the name starts blank, opens letter by letter, and never gives itself away', () => {
  assert.equal(maskedTitle("God's Plan", 0), "___'_ ____");
  assert.equal(maskedTitle("God's Plan", 1), "G__'_ P___");
  for (const catalog of CATALOGS) {
    for (const song of catalog.songs) {
      const title = sleeveTitle(song.title);
      assert.equal(/[\p{L}\p{N}]/u.test(maskedTitle(song.title, 0)), false, title);
      if ((title.match(/[\p{L}\p{N}]/gu) ?? []).length > title.split(/\s+/).length + 1) assert.ok(maskedTitle(song.title, 99).includes('_'), title);
    }
  }
});

test('the computer keeps to its money, hears big songs sooner, and always fills its album', () => {
  for (const level of LEVELS) {
    for (let round = 0; round < 25; round += 1) {
      const catalog = CATALOGS[round % CATALOGS.length];
      const match = playOut(solo(`cpu-${round}`, level, catalog), level, (now) => (pull(current(now)!) > 0.5 ? 6 : 1));
      for (const seat of match.seats) assert.ok(seat.cash >= 0 && seat.album.length <= SPOTS);
      assert.ok(match.seats[1].album.length >= 4, `${level} ${round}: ${match.seats[1].album.length} songs`);
      for (const song of match.drops) {
        const at = hearsAt(match, song, level);
        assert.ok(at > 0.5 && at < 11);
        assert.ok(hunch(match, 1, song, level, false) <= 2);
        assert.ok(hunch(match, 1, song, level, true) <= maxBid(match.seats[1]));
      }
    }
  }
  const match = solo('quick');
  assert.ok(hearsAt(match, match.drops[0], 'hard') < hearsAt(match, match.drops[0], 'easy'));
  assert.ok(thinkingTime(9, 10, () => 0.5) > thinkingTime(1, 10, () => 0.5));
});

test('grabbing any song for a dollar or four does not beat the artist', () => {
  for (const cap of [1, 4]) {
    let beaten = 0;
    const rounds = 120;
    for (let round = 0; round < rounds; round += 1) {
      const match = playOut(solo(`lazy-${round}`, 'normal', CATALOGS[round % CATALOGS.length]), 'normal', () => cap);
      if (albumSales(match, match.seats[0]) >= match.record.units) beaten += 1;
    }
    assert.ok(beaten / rounds < 0.12, `$${cap} on everything beats the record ${beaten} of ${rounds} times`);
  }
});

test('saving up for the big songs sells far more than bidding the same on everything', () => {
  const average = (mine: (now: Match) => number) => {
    let sum = 0;
    for (let round = 0; round < 240; round += 1) {
      const match = playOut(solo(`sharp-${round}`, 'normal', CATALOGS[round % CATALOGS.length]), 'normal', mine);
      sum += albumSales(match, match.seats[0]) / match.record.units;
    }
    return sum / 240;
  };
  assert.ok(average((now) => ({ smash: 5, hit: 3, deep: 1 })[tierOf(now, current(now)!)]) > 1.3 * average(() => 4));
});

test('standings, the reveal order and the one that got away follow from the sales', () => {
  let match = solo('end');
  while (!isOver(match)) match = sell(match, match.sales.length % 2, 1);
  const table = standings(match);
  assert.ok(table[0].units >= table[1].units);
  assert.equal(table[0].place, 1);
  const order = revealOrder(match, match.seats[0]).map((win) => songSales(match, win.song));
  assert.deepEqual(order, [...order].sort((a, b) => a - b));
  const missed = gotAway(match, 0)!;
  assert.notEqual(missed.sale.holder, 0);
  assert.ok(match.sales.every((sale, at) => sale.holder === 0 || songSales(match, match.drops[at]) <= songSales(match, missed.song)));
});

test('a challenge link carries the same songs and a number the songs can give', () => {
  const match = playOut(solo('dare-1'), 'normal', () => 5);
  const url = challengeUrl('https://example.test', match, 'normal', 'Maya <b>', 3)!;
  const found = readChallenge(new URL(url).search, CATALOGS)!;
  assert.equal(found.name, 'Maya b');
  assert.equal(found.tries, 3);
  assert.equal(found.units, albumSales(match, match.seats[0]));
  assert.deepEqual(startMatch(found.catalog, ['a', 'b'], found.seed).drops, match.drops);
  assert.match(dare(match), /Drake/);
  const code = new URL(url).searchParams.get('b')!;
  const parts = code.split('.');
  const broken = [
    code.replace(/^3/, '1'),
    code.replace('drake', 'nobody'),
    [...parts.slice(0, 4), '00', '11', '1'].join('.'),
    [...parts.slice(0, 4), 'z1', '11', '1'].join('.'),
    [...parts.slice(0, 4), '012', '99z', '1'].join('.'),
    [...parts.slice(0, 4), '012', '11', '1'].join('.'),
    `${code}.x`,
  ];
  for (const bad of broken) assert.equal(readChallenge(`?b=${bad}`, CATALOGS), null, bad);
  assert.equal(challengeUrl('https://example.test', solo('fresh'), 'normal', ''), null);
  assert.equal(new URL(url).pathname, '/outsell/drake/');
});

test('a saved match comes back as it was, and a damaged one is dropped', () => {
  let match = solo('save-1', 'hard');
  match = sell(match, 1, 7);
  match = hammer(match);
  match = sell(match, 0, 3, true);
  const raw = packBid({ match, mode: 'computer', level: 'hard', slow: true, toBeat: null, tries: 2 });
  const back = unpackBid(raw, CATALOGS)!;
  assert.deepEqual(back.match, match);
  assert.equal(back.match.seats[1].cash, startingMoney('hard')[1] - 7);
  assert.equal(back.slow, true);
  assert.equal(back.tries, 2);
  const data = JSON.parse(raw);
  for (const change of [{ artist: 'nobody' }, { v: 1 }, { v: 4 }, { sales: [[0, 99, 0]] }, { sales: [[5, 1, 0]] }, { names: ['a'] }, { sales: 'x' }]) assert.equal(unpackBid(JSON.stringify({ ...data, ...change }), CATALOGS), null, JSON.stringify(change));
  assert.equal(unpackBid('not json', CATALOGS), null);
  assert.equal(unpackBid(null, CATALOGS), null);
  assert.equal(replay(match, Array.from({ length: 40 }, () => ({ holder: null, price: 0, byEar: false }))), null);
});

test('links and saves from before the gold record still play and count by the old rules', () => {
  const match = playOut(startMatch(DRAKE, ['You', 'Hitmaker'], 'old-1', startingMoney('normal'), false), 'normal', () => 5);
  const url = challengeUrl('https://example.test', match, 'normal', 'Maya')!;
  assert.match(new URL(url).searchParams.get('b')!, /^2\./);
  const found = readChallenge(new URL(url).search, CATALOGS)!;
  assert.equal(found.golden, false);
  assert.equal(found.units, albumSales(match, match.seats[0]));
  const back = unpackBid(packBid({ match, mode: 'computer', level: 'normal', slow: false, toBeat: null, tries: 1 }), CATALOGS)!;
  assert.deepEqual(back.match, match);
});

test('big numbers read short', () => {
  assert.equal(units(1_040_000), '1.04M');
  assert.equal(units(4_000_000), '4M');
  assert.equal(units(1_100_000), '1.1M');
  assert.equal(units(999_700), '1M');
  assert.equal(units(490_500), '491K');
});

test('the stand-in beat is the same for a song every time, never clips, and follows its energy', () => {
  const calm = makeBeat({ id: 'calm', energy: 20 });
  const wild = makeBeat({ id: 'wild', energy: 95 });
  assert.deepEqual(makeBeat({ id: 'calm', energy: 20 }), calm);
  assert.ok(wild.length < calm.length);
  for (const beat of [calm, wild]) assert.ok(beat.every((value) => Number.isFinite(value) && Math.abs(value) <= 1));
});

test('no sale closes before everyone has seen what the song is worth and had time to answer', () => {
  assert.ok(WORTH_SHOWS > FIRST_LETTERS);
  assert.ok(closesAt(0.3, 3.5) >= WORTH_SHOWS + 1.5);
  assert.equal(closesAt(5, 3.5), 8.5);
});

test('a link sent on carries everyone before it, worked out again from their songs', () => {
  const play = (paid: number) => playOut(solo('group-1'), 'normal', () => paid);
  const base = 'https://example.test';
  const open = (url: string) => readChallenge(new URL(url).search, CATALOGS)!;
  const maya = open(challengeUrl(base, play(5), 'normal', 'Maya')!);
  assert.deepEqual(maya.others, []);
  const leo = open(challengeUrl(base, play(3), 'normal', 'Leo', 2, groupOf(maya))!);
  assert.deepEqual(leo.others.map((entry) => entry.name), ['Maya']);
  assert.equal(leo.others[0].units, maya.units);
  // Maya answers: she is on the table once, with her best.
  const back = open(challengeUrl(base, play(4), 'normal', 'maya', 1, groupOf(leo))!);
  assert.deepEqual(groupOf(back).map((entry) => entry.name.toLowerCase()).sort(), ['leo', 'maya']);
  // A long chain stays short, and names that would break the link don't.
  let chain = maya;
  for (const name of ['A.B', 'C_D', 'Zoë', "D'Angelo", 'E', 'F', 'G', 'H', 'I']) chain = open(challengeUrl(base, play(4), 'normal', name, 1, groupOf(chain))!);
  assert.equal(chain.others.length, GROUP_MAX);
  assert.ok(chain.search.length < 500, `${chain.search.length}`);
  // A made-up result is left out, and the dare still works.
  const forged = open(`${challengeUrl(base, play(5), 'normal', 'Maya')!}&g=Cheat.01234.zzzzz.1_Dup.00.11.1_ok`);
  assert.equal(forged.name, 'Maya');
  assert.deepEqual(forged.others, []);
  assert.match(reply(play(5), { ...maya, units: 1 }), /^Beat your /);
  assert.match(reply(play(5), { ...maya, units: 9e9 }), /still have me/);
});

test('the daily is the same for everyone, changes every day, and counts the first go', () => {
  const day = (offset: number) => new Date(Date.UTC(2026, 11, 24 + offset)).toISOString().slice(0, 10);
  assert.equal(dailyNumber('2026-12-24'), 1);
  assert.equal(dailyNumber('2027-01-22'), 30);
  assert.equal(dayOf(outsellSeed('2027-01-22')), '2027-01-22');
  for (const seed of ['outsell-', 'outsell-2027-13-45', 'dare-1', 'daily-2027-01-22']) assert.equal(dayOf(seed), null, seed);
  const seen = new Set<string>();
  for (let offset = 0; offset < CATALOGS.length; offset += 1) {
    const artist = outsellArtist(CATALOGS, day(offset));
    assert.equal(outsellArtist([...CATALOGS].reverse(), day(offset)).id, artist.id);
    assert.notEqual(outsellArtist(CATALOGS, day(offset + 1)).id, artist.id);
    seen.add(artist.id);
  }
  assert.equal(seen.size, CATALOGS.length);
  assert.equal(outsellArtist(CATALOGS, day(3), { [day(3)]: 'sza' }).id, 'sza');
  assert.ok(outsellArtist(CATALOGS, day(3), { [day(3)]: 'nobody' }));

  const match = playOut(solo(outsellSeed(day(0))), 'normal', () => 5);
  const result = resultOf(match);
  const once = logDaily({}, day(0), result);
  assert.equal(logDaily(once, day(0), { ...result, units: 9e9 }), once);
  const three = logDaily(logDaily(once, day(1), result), day(2), result);
  assert.equal(streakOf(three, day(2)), 3);
  assert.equal(streakOf(three, day(3)), 3);
  assert.equal(streakOf(three, day(4)), 0);
  assert.deepEqual([-1, 0, 1, 2].map((ago) => countsToday(day(5 - ago), day(5))), [false, true, true, false]);
  assert.deepEqual(readLog(JSON.stringify(three)), three);
  for (const bad of ['x', 'null', '[]', '{"soon":{"units":1}}', '{"2026-12-24":{"units":"a"}}', '{"2026-12-24":null}']) assert.deepEqual(readLog(bad), {}, bad);
});

test("the daily's result says how it went without naming a song", () => {
  const match = playOut(solo(outsellSeed('2026-12-24')), 'normal', () => 5);
  assert.equal([...marksOf(match)].length, SPOTS);
  const text = dailyText(match, '2026-12-24', 1, units);
  assert.match(text, /^Outsell #1 · Drake\n/);
  assert.match(text, /\$\d+ of \$20$/);
  for (const song of match.drops) assert.ok(!text.includes(song.title), song.title);
  assert.match(dailyText(match, '2026-12-24', 3, units), /\(try 3\)/);
});
