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
import { closesAt, nameSteps } from '../src/lib/biddingWar/media.ts';
import { finishAlone, hearsAt, hunch, limitFor, startingMoney, thinkingTime, type Level } from '../src/lib/biddingWar/rival.ts';
import { albumSales, bid, canBid, current, dropsLeft, hammer, isOver, maxBid, openSpots, pull, SPOTS, startMatch, tierOf, type Match } from '../src/lib/biddingWar/rules.ts';
import { SONG_CLIPS } from '../src/lib/realMedia.ts';
import { createSeededRandom } from '../src/lib/seededRandom.ts';

const LISTEN = 8;
const ANSWER = 3.5;
const CATALOGS = ARTIST_CATALOGS.map(playableCatalog);

interface Player {
  /** The most it pays for this song now. */
  limit: (match: Match, song: ArtistSong) => number;
  /** Has a finger on the button before the song comes up. */
  instant?: boolean;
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
  // Taps before it could know anything, on every song.
  'taps blind to $1': { hears: [0, 0], limit: () => 1 },
  'taps blind to $3': { hears: [0, 0], limit: () => 3 },
  'taps blind to $5': { hears: [0, 0], limit: () => 5 },
  // The same, as fast as a finger goes.
  'mashes to $3': { hears: [0, 0], instant: true, limit: () => 3 },
  'mashes to $5': { hears: [0, 0], instant: true, limit: () => 5 },
  'spreads money': { hears: [2, 5], limit: (m, s) => Math.max(1, byTier(m, s, 5, 4, 1)) },
};

/** One song, in seconds. Returns the match before the hammer, and who bid. */
function sellOne(start: Match, player: Player, level: Level, random: () => number, clips: boolean): { match: Match; bidders: Set<number> } {
  const song = current(start)!;
  const cpu = { limit: limitFor(start, 1, song, level), hears: hearsAt(start, song, level, clips), opens: hunch(start, 1, song, level, false), follows: hunch(start, 1, song, level, true) };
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
    if (canBid(match, 1) && (match.lot.holder === 0 ? cpu.follows : cpu.opens) > price && ready + 0.8 < cpu.hears) cpuAt = ready + 0.8;
    else if (canBid(match, 1) && cpu.limit > price) cpuAt = Math.max(ready, cpu.hears + 0.3);
    const myAt = canBid(match, 0) && mine > price ? player.instant ? now + 0.3 : Math.max(now + 0.6 + random() * 0.8, ear + 0.4) : Infinity;
    now = Math.min(cpuAt, myAt);
    if (now >= deadline) break;
    const who = myAt <= cpuAt ? 0 : 1;
    match = bid(match, who, nameSteps(now) === 0);
    bidders.add(who);
    deadline = closesAt(now, ANSWER, clips);
  }
  return { match, bidders };
}

export interface BidBalance {
  /** Of the smashes in the second half: how many both sides bid on up to $4 or more, and how many you got for $2 or less from a rival who couldn't bid. */
  lateFought: number;
  lateFree: number;
  smashPrice: number;
  /** Smashes bought by ear for $4 or less, per match. */
  earSteals: number;
  beatsRecord: number;
  beatsComputer: number;
}

/** Plays whole matches as one kind of player and says how they went, with song clips or without. */
export function runBidBalance(name: string, level: Level, matches: number, clips = SONG_CLIPS): BidBalance {
  const player = PLAYERS[name];
  const sum = { smashes: 0, paid: 0, late: 0, fought: 0, free: 0, ear: 0, record: 0, win: 0 };
  for (let round = 0; round < matches; round += 1) {
    const random = createSeededRandom(`balance::${name}::${level}::${round}`);
    let match = startMatch(CATALOGS[round % CATALOGS.length], ['You', 'CPU'], `balance-${round}`, startingMoney(level));
    while (!isOver(match) && maxBid(match.seats[0]) > 0) {
      const smash = tierOf(match, current(match)!) === 'smash';
      const late = match.sales.length >= match.drops.length / 2;
      const rivalCan = maxBid(match.seats[1]) >= 2;
      const { match: sold, bidders } = sellOne(match, player, level, random, clips);
      const { holder, price, byEar } = sold.lot;
      if (smash) {
        sum.smashes += 1;
        sum.paid += price;
        if (late) sum.late += 1;
        if (late && bidders.size === 2 && price >= 4) sum.fought += 1;
        if (late && holder === 0 && price <= 2 && !rivalCan) sum.free += 1;
        if (holder === 0 && byEar && price <= 4) sum.ear += 1;
      }
      match = hammer(sold);
    }
    match = finishAlone(match, 1);
    const [mine, cpu] = match.seats.map((seat) => albumSales(match, seat));
    if (mine >= match.record.units) sum.record += 1;
    if (mine > cpu) sum.win += 1;
  }
  return {
    lateFought: sum.fought / Math.max(1, sum.late),
    lateFree: sum.free / Math.max(1, sum.late),
    smashPrice: sum.paid / Math.max(1, sum.smashes),
    earSteals: sum.ear / matches,
    beatsRecord: sum.record / matches,
    beatsComputer: sum.win / matches,
  };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const percent = (part: number) => `${Math.round(100 * part)}%`;
  for (const level of ['easy', 'normal', 'hard'] as Level[]) {
    console.log(level);
    console.table(Object.fromEntries(Object.keys(PLAYERS).map((name) => {
      const row = runBidBalance(name, level, Number(process.argv[2] ?? 1200));
      return [name, {
        'late smash fought': percent(row.lateFought),
        'late smash free': percent(row.lateFree),
        'smash price': row.smashPrice.toFixed(1),
        'ear steals': row.earSteals.toFixed(2),
        'beats record': percent(row.beatsRecord),
        'beats computer': percent(row.beatsComputer),
      }];
    })));
  }
}
