/**
 * Plays thousands of Outsell matches between the computer and a few kinds of
 * player, and prints how much of a fight they were. No screen and no sound: it
 * uses the game's own rules, its own clock and the computer's own hearing.
 *
 *   node --experimental-strip-types scripts/bidBalance.ts [matches]
 */
import { ARTIST_CATALOGS } from '../src/data/artistCatalogs.ts';
import { playableCatalog } from '../src/lib/artistMode/songCheck.ts';
import type { ArtistSong } from '../src/lib/artistMode/types.ts';
import { nameSteps } from '../src/lib/biddingWar/media.ts';
import { finishAlone, hearsAt, hunch, limitFor, startingMoney, thinkingTime, type Level } from '../src/lib/biddingWar/rival.ts';
import { albumSales, bid, canBid, current, dropsLeft, hammer, isFull, isOver, maxBid, openSpots, pull, SPOTS, startMatch, tierOf, type Match } from '../src/lib/biddingWar/rules.ts';
import { createSeededRandom } from '../src/lib/seededRandom.ts';

const LISTEN = 8;
const ANSWER = 3.5;
const CATALOGS = ARTIST_CATALOGS.map(playableCatalog);

interface Player {
  /** The most it pays for this song now. */
  limit: (match: Match, song: ArtistSong) => number;
  /** Seconds until it knows a song: at best and at worst. */
  hears: [number, number];
}

const byTier = (match: Match, song: ArtistSong, smash: number, hit: number, deep: number) => ({ smash, hit, deep })[tierOf(match, song)];
/** Every song from here on is needed to fill the album. */
const forced = (match: Match) => dropsLeft(match) <= openSpots(match.seats[0]);

/** What a good player keeps in mind: how many big songs are probably still to come. */
const paced = (match: Match, song: ArtistSong) => {
  const seat = match.seats[0];
  const low = seat.album.length < SPOTS ? 0 : Math.min(...seat.album.map((win) => pull(win.song)));
  if (pull(song) <= low) return 0;
  const seen = match.sales.filter((_, at) => tierOf(match, match.drops[at]) === 'smash').length;
  const coming = Math.min(dropsLeft(match) - 1, Math.max(0, match.drops.length * 0.42 - seen - 1));
  const spare = seat.cash - Math.max(0, SPOTS - seat.album.length);
  const smash = 1 + Math.round(spare / (1 + coming * 0.6));
  return Math.max(forced(match) ? 2 : 0, byTier(match, song, smash, Math.ceil(smash * 0.4), low === 0 && dropsLeft(match) < 8 ? 1 : 0));
};

const PLAYERS: Record<string, Player> = {
  'paces money': { hears: [2, 5], limit: paced },
  'paces, quick ear': { hears: [0.8, 2.2], limit: paced },
  'saves for smashes': { hears: [2, 5], limit: (m, s) => (forced(m) ? Math.max(2, byTier(m, s, 9, 3, 1)) : byTier(m, s, 9, 2, 0)) },
  'holds back early': { hears: [2, 5], limit: (m, s) => (m.sales.length < 4 && !forced(m) ? byTier(m, s, 3, 0, 0) : paced(m, s)) },
  'spreads money': { hears: [2, 5], limit: (m, s) => Math.max(1, byTier(m, s, 5, 4, 1)) },
};

/** One song, in seconds. Returns the match before the hammer, and who bid. */
function sellOne(start: Match, player: Player, level: Level, random: () => number): { match: Match; bidders: Set<number> } {
  const song = current(start)!;
  const cpu = { limit: limitFor(start, 1, song, level), hears: hearsAt(start, song, level), hunch: hunch(start, song) };
  const mine = player.limit(start, song);
  const ear = player.hears[0] + (player.hears[1] - player.hears[0]) * (0.6 * random() + 0.4 * (1 - song.fame / 100));
  const bidders = new Set<number>();
  let match = start;
  let now = 0;
  let deadline = LISTEN;
  while (now < deadline) {
    const { price } = match.lot;
    const ready = now + thinkingTime(price, Math.max(1, cpu.limit), random);
    let cpuAt = Infinity;
    if (canBid(match, 1) && cpu.hunch > price && ready + 0.8 < cpu.hears) cpuAt = ready + 0.8;
    else if (canBid(match, 1) && cpu.limit > price) cpuAt = Math.max(ready, cpu.hears + 0.3);
    const myAt = canBid(match, 0) && mine > price ? Math.max(now + 0.6 + random() * 0.8, ear + 0.4) : Infinity;
    now = Math.min(cpuAt, myAt);
    if (now >= deadline) break;
    const who = myAt <= cpuAt ? 0 : 1;
    match = bid(match, who, nameSteps(now) === 0);
    bidders.add(who);
    deadline = now + ANSWER;
  }
  return { match, bidders };
}

const COUNT = Number(process.argv[2] ?? 1200);
const pct = (part: number, whole: number) => `${Math.round((100 * part) / Math.max(1, whole))}%`;

for (const level of ['easy', 'normal', 'hard'] as Level[]) {
  const table: Record<string, Record<string, string>> = {};
  for (const [name, player] of Object.entries(PLAYERS)) {
    const sum = { late: 0, fought: 0, free: 0, all: 0, allFought: 0, paid: 0, ear: 0, you: 0, cpu: 0, record: 0, win: 0, unspent: 0, left: 0 };
    for (let round = 0; round < COUNT; round += 1) {
      const random = createSeededRandom(`balance::${name}::${level}::${round}`);
      let match = startMatch(CATALOGS[round % CATALOGS.length], ['You', 'CPU'], `balance-${round}`, startingMoney(level));
      let filled = match.drops.length;
      while (!isOver(match) && maxBid(match.seats[0]) > 0) {
        const smash = tierOf(match, current(match)!) === 'smash';
        const late = match.sales.length >= match.drops.length / 2;
        const rivalCan = maxBid(match.seats[1]) >= 2;
        const { match: sold, bidders } = sellOne(match, player, level, random);
        const { holder, price, byEar } = sold.lot;
        const fought = bidders.size === 2 && price >= 4;
        if (smash) {
          sum.all += 1;
          sum.paid += price;
          sum.allFought += fought ? 1 : 0;
          if (late) {
            sum.late += 1;
            sum.fought += fought ? 1 : 0;
            sum.free += holder === 0 && price <= 2 && !rivalCan ? 1 : 0;
          }
          sum.ear += holder === 0 && byEar && price <= 4 ? 1 : 0;
        }
        match = hammer(sold);
        if (isFull(match.seats[1])) filled = Math.min(filled, match.sales.length);
      }
      sum.left += match.drops.length - filled;
      match = finishAlone(match, 1);
      const [mine, cpu] = match.seats.map((seat) => albumSales(match, seat));
      sum.you += mine / match.record.units;
      sum.cpu += cpu / match.record.units;
      sum.record += mine >= match.record.units ? 1 : 0;
      sum.win += mine > cpu ? 1 : 0;
      sum.unspent += match.seats[1].cash;
    }
    table[name] = {
      'late smash fought': pct(sum.fought, sum.late),
      'late smash free': pct(sum.free, sum.late),
      'all fought': pct(sum.allFought, sum.all),
      'smash price': (sum.paid / sum.all).toFixed(1),
      'ear steals': (sum.ear / COUNT).toFixed(2),
      you: (sum.you / COUNT).toFixed(2),
      cpu: (sum.cpu / COUNT).toFixed(2),
      'beat record': pct(sum.record, COUNT),
      'beat cpu': pct(sum.win, COUNT),
      'cpu unspent': (sum.unspent / COUNT).toFixed(1),
      'songs after cpu full': (sum.left / COUNT).toFixed(1),
    };
  }
  console.log(level);
  console.table(table);
}
