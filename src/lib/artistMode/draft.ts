import { ARTIST_BUDGET, ARTIST_ROLES, maxAffordable, roleFit, songPrice } from './rules.ts';
import { bestLeadSingle, simulateArtistAlbum, type ArtistAlbumResult, type ArtistMatchContext } from './scoring.ts';
import { recommendForRole } from './recommend.ts';
import type { ArtistPick, ArtistRoleId, ArtistSong } from './types.ts';

export type ArtistStrategyId = 'hits' | 'recommended' | 'fit' | 'balanced' | 'random' | 'cpu-hitmaker' | 'cpu-crate' | 'cpu-vibe';

/** The three computer rivals, easiest first. Tested against simple player strategies in tests/artistMode.test.ts. */
export const CPU_LEVELS: { id: ArtistStrategyId; name: string; level: 'easy' | 'normal' | 'hard' }[] = [
  { id: 'cpu-crate', name: 'Crate Digger', level: 'easy' },
  { id: 'cpu-hitmaker', name: 'Hitmaker', level: 'normal' },
  { id: 'cpu-vibe', name: 'Vibe Curator', level: 'hard' },
];

export interface DraftState {
  role: ArtistRoleId;
  available: ArtistSong[];
  budgetLeft: number;
  roundsLeftAfterThis: number;
  random: () => number;
  /** The chooser's own picks so far. The computer uses them to plan the rest of its album. */
  picks?: ArtistPick[];
  /** The match being played. With it the computer can price its plan in first-week sales. */
  context?: ArtistMatchContext;
  /**
   * The dealt hand, when there is one. The chooser picks from these; the
   * whole board (available) still sets what it can afford and how it plans.
   */
  choices?: ArtistSong[];
}

/** Songs you can pay for this round. If none fit the plan, the cheapest songs left, so a draft never gets stuck. */
export function affordableSongs(available: ArtistSong[], budgetLeft: number, roundsLeftAfterThis: number, others = 1): ArtistSong[] {
  const cap = maxAffordable(budgetLeft, roundsLeftAfterThis, available, others);
  const pool = available.filter((song) => songPrice(song) <= cap);
  if (pool.length > 0 || available.length === 0) return pool;
  const cheapest = Math.min(...available.map(songPrice));
  return available.filter((song) => songPrice(song) === cheapest);
}

function affordable(state: DraftState): ArtistSong[] {
  const pool = affordableSongs(state.available, state.budgetLeft, state.roundsLeftAfterThis);
  if (!state.choices) return pool;
  const ids = new Set(state.choices.map((song) => song.id));
  const inHand = pool.filter((song) => ids.has(song.id));
  if (inHand.length > 0 || state.choices.length === 0) return inHand;
  const cheapest = Math.min(...state.choices.map(songPrice));
  return state.choices.filter((song) => songPrice(song) === cheapest);
}

function ranked(songs: ArtistSong[], score: (song: ArtistSong) => number): ArtistSong[] {
  return [...songs].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id));
}

function best(songs: ArtistSong[], score: (song: ArtistSong) => number): ArtistSong | undefined {
  return ranked(songs, score)[0];
}

/** Picks from the top of a ranked list by fixed odds, so the computer isn't the same every match. */
function weightedTop(songs: ArtistSong[], odds: number[], random: () => number): ArtistSong | undefined {
  const top = songs.slice(0, odds.length);
  if (top.length === 0) return undefined;
  const weights = odds.slice(0, top.length);
  const total = weights.reduce((sum, weight) => sum + weight, 0);
  let roll = random() * total;
  for (let i = 0; i < top.length; i += 1) {
    roll -= weights[i];
    if (roll < 0) return top[i];
  }
  return top[top.length - 1];
}

/** A sensible pick for filling out a plan: suits the slot, is known, and keeps the budget on pace. */
function fillerScore(song: ArtistSong, role: ArtistRoleId, budgetLeft: number, roundsLeftAfterThis: number): number {
  const target = budgetLeft / (roundsLeftAfterThis + 1);
  return roleFit(song, role) * 6 + song.fame * 0.4 - Math.abs(songPrice(song) - target) * 4;
}

/**
 * First-week sales the computer expects if it takes this song now and fills
 * its other slots sensibly. It plans with everything left on the board, so
 * it is an estimate, not a promise.
 */
function plannedUnits(song: ArtistSong, state: DraftState, context: ArtistMatchContext): number {
  const picks: ArtistPick[] = [...(state.picks ?? []), { role: state.role, song }];
  let available = state.available.filter((candidate) => candidate.id !== song.id);
  let budget = state.budgetLeft - songPrice(song);
  const roundIndex = ARTIST_ROLES.findIndex((role) => role.id === state.role);
  const later = ARTIST_ROLES.slice(roundIndex + 1);
  later.forEach((role, index) => {
    const roundsAfter = later.length - index - 1;
    const filler = best(affordableSongs(available, budget, roundsAfter), (candidate) => fillerScore(candidate, role.id, budget, roundsAfter));
    if (!filler) return;
    picks.push({ role: role.id, song: filler });
    budget -= songPrice(filler);
    available = available.filter((candidate) => candidate.id !== filler.id);
  });
  if (picks.length !== ARTIST_ROLES.length) return 0;
  return simulateArtistAlbum(picks, bestLeadSingle(picks), context).units;
}

/** Ranks songs by planned sales; looks at the likeliest few, plus the cheapest, so saving money is on the table. */
function rankByPlanWithUnits(pool: ArtistSong[], state: DraftState, context: ArtistMatchContext, width: number): { song: ArtistSong; units: number }[] {
  const shortlist = ranked(pool, (song) => fillerScore(song, state.role, state.budgetLeft, state.roundsLeftAfterThis)).slice(0, width);
  for (const cheap of ranked(pool, (song) => -songPrice(song) * 100 + roleFit(song, state.role)).slice(0, 3)) {
    if (!shortlist.includes(cheap)) shortlist.push(cheap);
  }
  const value = new Map(shortlist.map((song) => [song.id, plannedUnits(song, state, context)]));
  return ranked(shortlist, (song) => value.get(song.id) ?? 0).map((song) => ({ song, units: value.get(song.id) ?? 0 }));
}

function rankByPlan(pool: ArtistSong[], state: DraftState, context: ArtistMatchContext, width: number): ArtistSong[] {
  return rankByPlanWithUnits(pool, state, context, width).map((entry) => entry.song);
}

/**
 * The best album plan reachable from this state, in planned first-week units.
 * The hard computer uses it to judge whether the Wildcard is worth its fee.
 */
export function bestPlannedPick(state: DraftState, width = 10): { song: ArtistSong; units: number } | undefined {
  if (!state.context) return undefined;
  return rankByPlanWithUnits(affordable(state), state, state.context, width)[0];
}

/** How each kind of player (or CPU rival) chooses a song for a round. */
export function chooseSong(strategy: ArtistStrategyId, state: DraftState): ArtistSong | undefined {
  const pool = affordable(state);
  const { role } = state;
  const target = state.budgetLeft / (state.roundsLeftAfterThis + 1);
  const pace = (song: ArtistSong) => -Math.abs(songPrice(song) - target) * 3;
  switch (strategy) {
    case 'hits':
      return best(pool, (song) => song.fame);
    case 'recommended':
      return recommendForRole(role, state.available, state.budgetLeft, state.roundsLeftAfterThis, state.choices)[0]?.song ?? pool[0];
    case 'fit':
      return best(pool, (song) => roleFit(song, role));
    case 'balanced':
      return best(pool, (song) => fillerScore(song, role, state.budgetLeft, state.roundsLeftAfterThis));
    // Easy: likes respected songs that suit the slot, and isn't always sure which.
    case 'cpu-crate':
      return weightedTop(ranked(pool, (song) => song.acclaim * 0.5 + song.fame * 0.3 + roleFit(song, role) * 6 + pace(song)), [2, 2, 2, 2, 2, 2, 1, 1], state.random);
    // Normal: plans its album in sales, but often settles for its second or third idea.
    case 'cpu-hitmaker':
      if (!state.context) return best(pool, (song) => song.fame * 0.8 + roleFit(song, role) * 5 + pace(song));
      return weightedTop(rankByPlan(pool, state, state.context, 6), [3, 3, 2, 2, 1], state.random);
    // Hard: plans its whole album in sales and nearly always takes its best plan.
    case 'cpu-vibe':
      if (!state.context) return best(pool, (song) => roleFit(song, role) * 8 + song.fame * 0.4 + pace(song));
      return rankByPlan(pool, state, state.context, 12)[0];
    default:
      return pool[Math.floor(state.random() * pool.length)];
  }
}

export interface DraftedAlbum {
  picks: ArtistPick[];
  spent: number;
}

/**
 * Snake draft: two players take turns over one artist's songs, and a song
 * taken by one is gone for the other. Player B picks first on even rounds.
 */
export function runSnakeDraft(
  songs: ArtistSong[],
  strategyA: ArtistStrategyId,
  strategyB: ArtistStrategyId,
  random: () => number,
  context?: ArtistMatchContext,
): [DraftedAlbum, DraftedAlbum] {
  const albums: [DraftedAlbum, DraftedAlbum] = [
    { picks: [], spent: 0 },
    { picks: [], spent: 0 },
  ];
  const strategies = [strategyA, strategyB];
  let available = [...songs];
  ARTIST_ROLES.forEach((role, round) => {
    const order = round % 2 === 0 ? [0, 1] : [1, 0];
    for (const player of order) {
      const album = albums[player];
      const song = chooseSong(strategies[player], {
        role: role.id,
        available,
        budgetLeft: ARTIST_BUDGET - album.spent,
        roundsLeftAfterThis: ARTIST_ROLES.length - round - 1,
        random,
        picks: album.picks,
        context,
      });
      if (!song) throw new Error(`No affordable song for ${role.id}`);
      album.picks.push({ role: role.id, song });
      album.spent += songPrice(song);
      available = available.filter((candidate) => candidate.id !== song.id);
    }
  });
  return albums;
}

export function scoreDraftedAlbum(album: DraftedAlbum, context: ArtistMatchContext): ArtistAlbumResult {
  return simulateArtistAlbum(album.picks, bestLeadSingle(album.picks), context);
}
