/**
 * Plays many simulated artist-mode drafts and prints how each way of
 * picking does. Run: node --experimental-strip-types scripts/artistModeBalance.ts
 */
import { ARTIST_CATALOGS } from '../src/data/artistCatalogs.ts';
import { runSnakeDraft, scoreDraftedAlbum, type ArtistStrategyId } from '../src/lib/artistMode/draft.ts';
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

if (import.meta.url === `file://${process.argv[1]}`) {
  for (const row of runBalance()) {
    console.log(`${row.strategy.padEnd(12)} avg ${row.averageUnits.toLocaleString().padStart(9)}  wins vs CPU ${(row.winRate * 100).toFixed(0)}%`);
  }
}
