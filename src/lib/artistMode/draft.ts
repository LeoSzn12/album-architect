import { ARTIST_BUDGET, ARTIST_ROLES, maxAffordable, roleFit, songPrice } from './rules.ts';
import { bestLeadSingle, simulateArtistAlbum, type ArtistAlbumResult, type ArtistMatchContext } from './scoring.ts';
import { recommendForRole } from './recommend.ts';
import type { ArtistPick, ArtistRoleId, ArtistSong } from './types.ts';

export type ArtistStrategyId = 'hits' | 'recommended' | 'fit' | 'balanced' | 'random' | 'cpu-hitmaker' | 'cpu-crate' | 'cpu-vibe';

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
  switch (strategy) {
    case 'hits':
    case 'cpu-hitmaker':
      return best(pool, (song) => song.fame);
    case 'recommended':
      return recommendForRole(role, state.available, state.budgetLeft, state.roundsLeftAfterThis)[0]?.song;
    case 'fit':
    case 'cpu-vibe':
      return best(pool, (song) => roleFit(song, role));
    case 'cpu-crate':
      return best(pool, (song) => song.acclaim + (100 - song.fame) * 0.5 + roleFit(song, role) * 3);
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
