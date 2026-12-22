import type { Song, BudgetReport, DraftedTrack } from '../types/draft.ts';

export const INITIAL_BUDGET = 15;

/**
 * Computes deterministic budget price ($1 to $5) for any song based on impact and cultural recognition.
 */
export function getSongBudgetPrice(song: Song): number {
  if (typeof song.budgetCost === 'number' && song.budgetCost >= 0 && song.budgetCost <= 5) {
    return song.budgetCost;
  }

  // Set so the catalog spreads over all five prices (two thirds of it used to
  // cost $5, which left a $15 album of five songs with nothing to choose).
  const power = (song.impact + song.recognition) / 2;
  if (power >= 97) return 5; // the biggest records there are
  if (power >= 93.5) return 4;
  if (power >= 89) return 3;
  if (power >= 84) return 2;
  return 1; // sleepers and steals
}

/**
 * Calculates remaining budget based on already drafted tracks.
 */
export function calculateRemainingBudget(
  draftedTracks: { song: Song }[],
  initialBudget: number = INITIAL_BUDGET
): number {
  const spent = draftedTracks.reduce((sum, t) => sum + getSongBudgetPrice(t.song), 0);
  return Math.max(0, initialBudget - spent);
}

/**
 * Most a pick can cost: every spot still to fill after it keeps $1, so a
 * budget draft can always be finished.
 */
export function budgetCap(budgetRemaining: number, spotsAfterThis: number): number {
  return Math.max(0, budgetRemaining - Math.max(0, spotsAfterThis));
}

/** The song at a price the player can pay, marked as on sale when that's less than its usual one. */
export function putOnSale(song: Song, maxPrice: number): Song {
  return getSongBudgetPrice(song) <= maxPrice ? song : { ...song, budgetCost: Math.max(0, maxPrice), onSale: true };
}

/**
 * Checks if a candidate song can be drafted given the remaining budget.
 */
export function canAffordSong(song: Song, budgetRemaining: number): boolean {
  return getSongBudgetPrice(song) <= budgetRemaining;
}

/**
 * Generates an end-of-draft budget report with efficiency score and executive rating.
 */
export function computeBudgetReport(
  draftedTracks: DraftedTrack[],
  rawScore: number,
  initialBudget: number = INITIAL_BUDGET
): BudgetReport {
  const perTrackCost = draftedTracks.map((t) => ({
    title: t.song.title,
    cost: getSongBudgetPrice(t.song),
  }));

  const totalSpent = perTrackCost.reduce((sum, item) => sum + item.cost, 0);
  const remainingBudget = Math.max(0, initialBudget - totalSpent);

  let efficiencyScore = Math.round((rawScore / 10) * 80 + (totalSpent / initialBudget) * 20);
  efficiencyScore = Math.min(100, Math.max(20, efficiencyScore));

  let rating = 'Sound Executive';
  if (totalSpent === initialBudget && rawScore >= 8.5) {
    rating = 'Master Capital Allocator (100% Deployed)';
  } else if (remainingBudget >= 3 && rawScore >= 8.0) {
    rating = 'Thrifty Hitmaker (Massive ROI)';
  } else if (remainingBudget >= 4) {
    rating = 'Left Capital on the Table';
  } else if (rawScore >= 9.0) {
    rating = 'Elite A&R Strategist';
  }

  return {
    initialBudget,
    totalSpent,
    remainingBudget,
    efficiencyScore,
    rating,
    executiveRating: rating,
    perTrackCost,
  };
}
