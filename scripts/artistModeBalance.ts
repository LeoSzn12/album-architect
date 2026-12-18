/**
 * Plays many simulated artist-mode drafts and prints how each way of
 * picking does. Run: node --experimental-strip-types scripts/artistModeBalance.ts
 */
import { ARTIST_CATALOGS } from '../src/data/artistCatalogs.ts';
import { runSnakeDraft, scoreDraftedAlbum, type ArtistStrategyId } from '../src/lib/artistMode/draft.ts';
import { dealHypeCards, hypeUnits } from '../src/lib/artistMode/hype.ts';
import { createSeededRandom } from '../src/lib/seededRandom.ts';

export const PLAYER_STRATEGIES: ArtistStrategyId[] = ['hits', 'recommended', 'fit', 'balanced', 'random'];
export const CPU_RIVALS: ArtistStrategyId[] = ['cpu-hitmaker', 'cpu-crate', 'cpu-vibe'];

export interface BalanceRow {
  strategy: ArtistStrategyId;
  averageUnits: number;
  winRate: number;
}

export function runBalance(matchesPerPair = 40): BalanceRow[] {
  const totals = new Map<ArtistStrategyId, { units: number; wins: number; games: number }>();
  for (const strategy of PLAYER_STRATEGIES) totals.set(strategy, { units: 0, wins: 0, games: 0 });
  for (const catalog of ARTIST_CATALOGS) {
    for (const player of PLAYER_STRATEGIES) {
      for (const rival of CPU_RIVALS) {
        for (let match = 0; match < matchesPerPair; match += 1) {
          const seed = `${catalog.id}-${player}-${rival}-${match}`;
          const random = createSeededRandom(seed);
          const weekKey = `2027-W${(match % 52) + 1}`;
          const context = { catalog, weekKey, matchSeed: seed };
          const [a, b] = runSnakeDraft(catalog.songs, player, rival, random, context);
          const unitsA = scoreDraftedAlbum(a, context).units;
          const unitsB = scoreDraftedAlbum(b, context).units;
          const row = totals.get(player)!;
          row.units += unitsA;
          row.games += 1;
          if (unitsA > unitsB) row.wins += 1;
        }
      }
    }
  }
  return PLAYER_STRATEGIES.map((strategy) => {
    const row = totals.get(strategy)!;
    return { strategy, averageUnits: Math.round(row.units / row.games), winRate: row.wins / row.games };
  });
}

export interface HypeBalanceRow {
  strategy: ArtistStrategyId;
  /** Win rate against the computer levels with no hype cards. */
  winRate: number;
  /** The same games with one hype card per album. */
  withHype: number;
}

/**
 * The same drafts as runBalance, scored twice: plain, then with each album's
 * hype card. Shows how much the cards move win rates, and how often a card
 * changes who wins.
 */
export function runHypeBalance(matchesPerPair = 40): { rows: HypeBalanceRow[]; flipRate: number } {
  const totals = new Map<ArtistStrategyId, { wins: number; hypeWins: number; games: number }>();
  for (const strategy of PLAYER_STRATEGIES) totals.set(strategy, { wins: 0, hypeWins: 0, games: 0 });
  let flips = 0;
  let decided = 0;
  for (const catalog of ARTIST_CATALOGS) {
    for (const player of PLAYER_STRATEGIES) {
      for (const rival of CPU_RIVALS) {
        for (let match = 0; match < matchesPerPair; match += 1) {
          const seed = `${catalog.id}-${player}-${rival}-${match}`;
          const random = createSeededRandom(seed);
          const weekKey = `2027-W${(match % 52) + 1}`;
          const context = { catalog, weekKey, matchSeed: seed };
          const [a, b] = runSnakeDraft(catalog.songs, player, rival, random, context);
          const unitsA = scoreDraftedAlbum(a, context).units;
          const unitsB = scoreDraftedAlbum(b, context).units;
          const [cardA, cardB] = dealHypeCards(seed, 2);
          const hypeA = unitsA + hypeUnits(unitsA, cardA);
          const hypeB = unitsB + hypeUnits(unitsB, cardB);
          const row = totals.get(player)!;
          row.games += 1;
          if (unitsA > unitsB) row.wins += 1;
          if (hypeA > hypeB) row.hypeWins += 1;
          if (unitsA !== unitsB) {
            decided += 1;
            if (unitsA > unitsB !== hypeA > hypeB) flips += 1;
          }
        }
      }
    }
  }
  const rows = PLAYER_STRATEGIES.map((strategy) => {
    const row = totals.get(strategy)!;
    return { strategy, winRate: row.wins / row.games, withHype: row.hypeWins / row.games };
  });
  return { rows, flipRate: decided ? flips / decided : 0 };
}

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const row of runBalance()) {
    console.log(`${row.strategy.padEnd(12)} avg ${row.averageUnits.toLocaleString().padStart(9)}  wins vs CPU ${(row.winRate * 100).toFixed(0)}%`);
  }
  const hype = runHypeBalance();
  console.log('\nWith hype cards (one per album):');
  for (const row of hype.rows) {
    console.log(`${row.strategy.padEnd(12)} wins vs CPU ${(row.winRate * 100).toFixed(0)}% -> ${(row.withHype * 100).toFixed(0)}%`);
  }
  console.log(`Hype card changed the winner in ${(hype.flipRate * 100).toFixed(1)}% of games`);
}
