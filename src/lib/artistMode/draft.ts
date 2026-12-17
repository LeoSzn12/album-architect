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
}

function affordable(state: DraftState): ArtistSong[] {
  const cap = maxAffordable(state.budgetLeft, state.roundsLeftAfterThis);
  return state.available.filter((song) => songPrice(song) <= cap);
}

function best(songs: ArtistSong[], score: (song: ArtistSong) => number): ArtistSong | undefined {
  return [...songs].sort((a, b) => score(b) - score(a) || a.id.localeCompare(b.id))[0];
}

/** How each kind of player (or CPU rival) chooses a song for a round. */
export function chooseSong(strategy: ArtistStrategyId, state: DraftState): ArtistSong | undefined {
  const pool = affordable(state);
  const { role } = state;
  // CPU rivals each have a style, but all of them pace their budget and
  // stick to songs that suit the round, the way a decent player would.
  const target = state.budgetLeft / (state.roundsLeftAfterThis + 1);
  const pace = (song: ArtistSong) => -Math.abs(songPrice(song) - target) * 3;
  switch (strategy) {
    case 'hits':
      return best(pool, (song) => song.fame);
    case 'cpu-hitmaker':
      return best(pool, (song) => song.fame * 0.8 + roleFit(song, role) * 5 + pace(song));
    case 'recommended':
      return recommendForRole(role, state.available, state.budgetLeft, state.roundsLeftAfterThis)[0]?.song;
    case 'fit':
      return best(pool, (song) => roleFit(song, role));
    case 'cpu-vibe':
      return best(pool, (song) => roleFit(song, role) * 8 + song.fame * 0.4 + pace(song));
    case 'cpu-crate':
      return best(pool, (song) => song.acclaim * 0.5 + song.fame * 0.3 + roleFit(song, role) * 6 + pace(song));
    case 'balanced': {
      // Spend the budget evenly: aim near the average price left per round.
      const target = state.budgetLeft / (state.roundsLeftAfterThis + 1);
      return best(pool, (song) => roleFit(song, role) * 6 + song.fame * 0.4 - Math.abs(songPrice(song) - target) * 4);
    }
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
