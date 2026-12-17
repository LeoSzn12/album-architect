import { isDeepCut, maxAffordable, roleFit, songPrice } from './rules.ts';
import type { ArtistRoleId, ArtistSong } from './types.ts';

export interface ArtistRecommendation {
  song: ArtistSong;
  price: number;
  /** Why it's suggested, said as a fact about the song, never as a score. */
  label: string;
}

const FACT_PICK: Record<ArtistRoleId, { label: string; rank: (song: ArtistSong) => number; when: (song: ArtistSong) => boolean }> = {
  intro: { label: 'Opened its album', rank: (s) => s.acclaim, when: (s) => s.isAlbumOpener },
  outro: { label: 'Closed its album', rank: (s) => s.acclaim, when: (s) => s.isAlbumCloser },
  lead: { label: 'Was a single', rank: (s) => s.energy, when: (s) => s.isSingle },
  slow: { label: 'Slowest one left', rank: (s) => 100 - s.energy, when: () => true },
  deep: { label: 'Fan favorite, never a hit', rank: (s) => s.acclaim, when: (s) => s.fame <= 60 },
  feature: { label: 'Best-loved collab', rank: (s) => s.acclaim, when: (s) => s.features.length > 0 },
  banger: { label: 'Highest energy', rank: (s) => s.energy, when: () => true },
};

/**
 * Up to three suggestions for a round, each for a different reason:
 * a big swing, a value pick, and one picked by a plain fact about the song
 * (it opened an album, it was a single). Fit scores stay hidden, so the
 * suggestions help without handing over the answer.
 */
export function recommendForRole(
  role: ArtistRoleId,
  available: ArtistSong[],
  budgetLeft: number,
  roundsLeftAfterThis: number,
): ArtistRecommendation[] {
  const cap = maxAffordable(budgetLeft, roundsLeftAfterThis);
  const pool = available.filter((song) => songPrice(song) <= cap && song.roles.includes(role));
  const fallback = available.filter((song) => songPrice(song) <= cap);
  const candidates = pool.length >= 3 ? pool : fallback;
  const picks: ArtistRecommendation[] = [];
  const add = (song: ArtistSong | undefined, label: string) => {
    if (!song || picks.some((pick) => pick.song.id === song.id)) return;
    picks.push({ song, price: songPrice(song), label });
  };

  const fact = FACT_PICK[role];
  add([...candidates].filter(fact.when).sort((a, b) => fact.rank(b) - fact.rank(a) || a.id.localeCompare(b.id))[0], fact.label);
  add([...candidates].sort((a, b) => b.fame - a.fame || a.id.localeCompare(b.id))[0], 'Big swing');
  add(
    [...candidates]
      .filter((song) => songPrice(song) <= 2)
      .sort((a, b) => roleFit(b, role) - roleFit(a, role) || a.id.localeCompare(b.id))[0],
    role === 'deep' && candidates.some(isDeepCut) ? 'Cheap fan favorite' : 'Value pick',
  );
  return picks;
}
