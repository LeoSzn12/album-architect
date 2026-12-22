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
  /** The dealt hand. Suggestions come only from it; the whole board still sets the budget. */
  choices?: ArtistSong[],
  /** How many others are drafting from the same songs. */
  others = 1,
): ArtistRecommendation[] {
  const cap = maxAffordable(budgetLeft, roundsLeftAfterThis, available, others);
  const offer = choices ?? available;
  const pool = offer.filter((song) => songPrice(song) <= cap && song.roles.includes(role));
  const cheapest = offer.length ? Math.min(...offer.map(songPrice)) : 0;
  // Never leave a round with nothing to suggest: if nothing fits the plan, offer the cheapest songs.
  const fallback = offer.filter((song) => songPrice(song) <= Math.max(cap, cheapest));
  // A deep cut round never suggests a hit, whatever its tags say.
  const fitsRound = (songs: ArtistSong[]) => (role === 'deep' ? songs.filter((song) => song.fame <= 70) : songs);
  const candidates = fitsRound(pool).length >= 3 ? fitsRound(pool) : fitsRound(fallback).length > 0 ? fitsRound(fallback) : fallback;
  const picks: ArtistRecommendation[] = [];
  const add = (song: ArtistSong | undefined, label: string) => {
    if (!song || picks.some((pick) => pick.song.id === song.id)) return;
    picks.push({ song, price: songPrice(song), label });
  };

  // The first suggestion keeps you on pace: it costs about your budget per round left.
  const perRound = Math.ceil(budgetLeft / (roundsLeftAfterThis + 1));
  const onPace = candidates.filter((song) => Math.abs(songPrice(song) - perRound) <= 1);
  const fact = FACT_PICK[role];
  const factPool = (onPace.some(fact.when) ? onPace : candidates).filter(fact.when);
  add(factPool.sort((a, b) => fact.rank(b) - fact.rank(a) || roleFit(b, role) - roleFit(a, role) || a.id.localeCompare(b.id))[0], fact.label);
  const famous = [...candidates].sort((a, b) => b.fame - a.fame || a.id.localeCompare(b.id))[0];
  add(famous, famous && songPrice(famous) >= 3 ? 'Big swing' : 'Best-known one left');
  add(
    [...candidates]
      .filter((song) => songPrice(song) <= 2)
      .sort((a, b) => roleFit(b, role) - roleFit(a, role) || a.id.localeCompare(b.id))[0],
    role === 'deep' && candidates.some(isDeepCut) ? 'Cheap fan favorite' : 'Value pick',
  );
  // Always offer three when there are three songs left to offer.
  // A fan favorite comes from the songs that suit this slot, never from the rest.
  const rest = [...candidates, ...fallback.filter((song) => !candidates.includes(song))];
  add([...candidates].filter((song) => !picks.some((pick) => pick.song.id === song.id)).sort((a, b) => b.acclaim - a.acclaim || a.id.localeCompare(b.id))[0], 'Fan favorite');
  add([...rest].filter((song) => !picks.some((pick) => pick.song.id === song.id)).sort((a, b) => songPrice(a) - songPrice(b) || roleFit(b, role) - roleFit(a, role) || a.id.localeCompare(b.id))[0], 'Cheapest left');
  return picks.slice(0, 3);
}
