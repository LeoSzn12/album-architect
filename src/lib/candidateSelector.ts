import type { Song, CandidateContext, CandidateDebugInfo, SlotId } from '../types/draft.ts';
import { SONG_LIBRARY, filterByEra, songsInTheme, songsNearTheme } from '../data/songs.ts';
import { getSongBudgetPrice, putOnSale } from './budgetEngine.ts';
import { seededShuffle } from './seededRandom.ts';
import { categoryPool } from './firstWeek/categories.ts';

function createPrng(seedStr: string) {
  let h = 2166136261 >>> 0;
  for (let i = 0; i < seedStr.length; i++) {
    h = Math.imul(h ^ seedStr.charCodeAt(i), 16777619);
  }
  return function () {
    h += h << 13;
    h ^= h >>> 7;
    h += h << 3;
    h ^= h >>> 17;
    const t = (h += h << 5) >>> 0;
    return t / 4294967296;
  };
}

/**
 * Calculates slot affinity for a song (0–100 scale).
 */
export function getSlotAffinity(song: Song, slotId: SlotId): number {
  if (song.slotAffinity && typeof song.slotAffinity[slotId] === 'number') {
    return song.slotAffinity[slotId]!;
  }
  if (song.slots.includes(slotId)) {
    return 75;
  }
  return 40;
}

/**
 * Strict eligibility tiers for candidate pools.
 */
export function getEligiblePool(slotId: SlotId, pool: Song[]): { tier1: Song[]; tier2: Song[]; tier3: Song[]; tier4: Song[] } {
  const tier1: Song[] = [];
  const tier2: Song[] = [];
  const tier3: Song[] = [];
  const tier4: Song[] = [];

  for (const song of pool) {
    const affinity = getSlotAffinity(song, slotId);

    if (affinity >= 70) {
      tier1.push(song);
    } else if (affinity >= 60) {
      tier2.push(song);
    } else if (song.slots.includes(slotId)) {
      tier3.push(song);
    } else if (affinity >= 40) {
      tier4.push(song);
    }
  }

  return { tier1, tier2, tier3, tier4 };
}

/**
 * Applies recent exposure penalty multiplier for solo mode drafts.
 * Tuned to achieve 5–8 repeated cards target between consecutive drafts.
 */
export function getRecentExposurePenalty(song: Song, context: CandidateContext): number {
  if (context.seed !== null) {
    // Shared challenge seed: 100% deterministic, no local history penalty
    return 1.0;
  }

  const { recentlyShownSongIds, recentlyShownArtists } = context;
  const songIdx = recentlyShownSongIds.indexOf(song.id);

  if (songIdx !== -1) {
    if (songIdx < 28) return 0.001; // Shown in immediately preceding draft
    if (songIdx < 56) return 0.05;  // Shown 2 drafts ago
    return 0.25;                   // Shown 3 drafts ago
  }

  if (recentlyShownArtists.includes(song.artist)) {
    // Light touch: a round already shows one song per artist, so a harsher
    // cut here starved big artists' other songs (some never surfaced).
    return 0.8;
  }

  return 1.0;
}

/**
 * Enforces Cinematic Intro quality & credibility requirements.
 * Replaces candidates in a loop until requirements (at least 2 actual openers and
 * 2 high recognition/impact tracks) are satisfied or replacements run out.
 */
function enforceCinematicIntroRequirements(selected: Song[], pool: Song[], context: CandidateContext, prng: () => number): Song[] {
  const result = [...selected];

  let countActualOpeners = result.filter((s) => s.isActualAlbumOpener).length;
  let countHighRecognized = result.filter((s) => s.recognition >= 65 || s.impact >= 65).length;

  const replacements = pool
    .filter((s) => !result.some((r) => r.id === s.id) && getSlotAffinity(s, 'cinematic-intro') >= 60)
    .map((s) => {
      const pen = getRecentExposurePenalty(s, context);
      const jitter = 0.4 + prng() * 1.2;
      const score = ((s.isActualAlbumOpener ? 40 : 0) + s.recognition + s.impact) * pen * jitter;
      return { song: s, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((item) => item.song);

  let replacementIdx = 0;

  while ((countActualOpeners < 2 || countHighRecognized < 2) && replacementIdx < replacements.length) {
    let targetIdx = result.findIndex((s) => !s.isActualAlbumOpener && s.recognition < 65);
    if (targetIdx === -1) {
      targetIdx = result.findIndex((s) => !s.isActualAlbumOpener);
    }
    if (targetIdx === -1) break;

    // Keep one song per artist in the round: skip replacements by an artist already shown.
    const otherArtists = new Set(result.filter((_, i) => i !== targetIdx).map((r) => r.artist));
    while (replacementIdx < replacements.length && otherArtists.has(replacements[replacementIdx].artist)) {
      replacementIdx++;
    }
    if (replacementIdx >= replacements.length) break;
    result[targetIdx] = replacements[replacementIdx++];
    countActualOpeners = result.filter((s) => s.isActualAlbumOpener).length;
    countHighRecognized = result.filter((s) => s.recognition >= 65 || s.impact >= 65).length;
  }

  return result;
}

/**
 * Enforces Cinematic Outro quality & credibility requirements.
 * Replaces candidates in a loop until requirements (at least 2 actual outros and
 * 2 high recognition/impact tracks) are satisfied or replacements run out.
 */
function enforceCinematicOutroRequirements(selected: Song[], pool: Song[], context: CandidateContext, prng: () => number): Song[] {
  const result = [...selected];

  let countActualOutros = result.filter((s) => s.isActualAlbumOutro).length;
  let countHighRecognized = result.filter((s) => s.recognition >= 65 || s.impact >= 65).length;

  const replacements = pool
    .filter((s) => !result.some((r) => r.id === s.id) && getSlotAffinity(s, 'cinematic-outro') >= 50)
    .map((s) => {
      const pen = getRecentExposurePenalty(s, context);
      const jitter = 0.4 + prng() * 1.2;
      const score = ((s.isActualAlbumOutro ? 40 : 0) + s.recognition + s.impact) * pen * jitter;
      return { song: s, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((item) => item.song);

  let replacementIdx = 0;

  while ((countActualOutros < 2 || countHighRecognized < 2) && replacementIdx < replacements.length) {
    let targetIdx = result.findIndex((s) => !s.isActualAlbumOutro && s.recognition < 65);
    if (targetIdx === -1) {
      targetIdx = result.findIndex((s) => !s.isActualAlbumOutro);
    }
    if (targetIdx === -1) break;

    // Keep one song per artist in the round: skip replacements by an artist already shown.
    const otherArtists = new Set(result.filter((_, i) => i !== targetIdx).map((r) => r.artist));
    while (replacementIdx < replacements.length && otherArtists.has(replacements[replacementIdx].artist)) {
      replacementIdx++;
    }
    if (replacementIdx >= replacements.length) break;
    result[targetIdx] = replacements[replacementIdx++];
    countActualOutros = result.filter((s) => s.isActualAlbumOutro).length;
    countHighRecognized = result.filter((s) => s.recognition >= 65 || s.impact >= 65).length;
  }

  return result;
}

/**
 * Strategic Candidate Selector (5 options per round).
 */
/**
 * Keep one song per artist in a round. When an artist comes up twice, the
 * song the player has seen less recently stays (a seeded coin flip settles a
 * tie, so an artist's deeper cuts still get shown), and the other is swapped for the best-ranked song by an
 * artist not yet in the round. If nobody new is left, the repeat stays so a
 * round never comes up short.
 */
export function dedupeArtists(
  pool: Song[],
  ranked: Song[],
  recentlyShownIds: readonly string[] = [],
  random: () => number = () => 1,
): Song[] {
  const result = [...pool];
  const recent = new Set(recentlyShownIds);
  const firstIndex = new Map<string, number>();
  for (let i = 0; i < result.length; i++) {
    const song = result[i];
    const earlier = firstIndex.get(song.artist);
    if (earlier === undefined) {
      firstIndex.set(song.artist, i);
      continue;
    }
    // Keep the fresher of the two; when both are equally fresh, pick one by
    // the round's seeded random so an artist's other songs still get a turn.
    const earlierRecent = recent.has(result[earlier].id);
    const laterRecent = recent.has(song.id);
    const keepLater = earlierRecent !== laterRecent ? earlierRecent : random() < 0.5;
    if (keepLater) {
      result[i] = result[earlier];
      result[earlier] = song;
    }
    const taken = new Set(result.map((s) => s.artist));
    const replacement = ranked.find((c) => !taken.has(c.artist) && !result.some((s) => s.id === c.id));
    if (replacement) {
      result[i] = replacement;
      firstIndex.set(replacement.artist, i);
    }
  }
  return result;
}

export function generateCandidatePool(context: CandidateContext, count: number = 5): Song[] {
  const { slotId, era, seed, rerollIndex, draftedSongIds, draftedArtists } = context;

  // 1. Initial era & theme filtering. A category, decade or genre is the whole
  // pool: it ignores the per-slot era, so a 90s draft only offers 90s songs.
  const themed = context.theme && context.theme !== 'standard' ? categoryPool(context.theme, SONG_LIBRARY) ?? songsInTheme(SONG_LIBRARY, context.theme) : null;
  const library = themed ?? SONG_LIBRARY;
  let pool = themed ?? filterByEra(SONG_LIBRARY, era);
  if (pool.length === 0) pool = library;

  // 2. Strict eligibility hierarchy
  const { tier1, tier2, tier3, tier4 } = getEligiblePool(slotId, pool);

  // Songs already drafted this playthrough are left out first; the pool widens
  // (weaker slot fits, then the whole library) before a taken song is shown again.
  const avoid = context.avoidSongIds ?? [];
  const undrafted = (songs: Song[]) => songs.filter((s) => !draftedSongIds.includes(s.id) && !avoid.includes(s.id));
  let eligible = [...tier1, ...tier2, ...tier3];
  if (undrafted(eligible).length < count) {
    eligible = [...eligible, ...tier4];
  }
  if (undrafted(eligible).length < count) {
    // Global fallback to ensure minimum count
    eligible = library.filter((s) => getSlotAffinity(s, slotId) >= 40);
  }
  // A small theme can run out late in a draft. Top it up with every themed song
  // left, then songs from the years around it, then anything, never a taken song.
  if (themed) {
    for (const wider of [themed, songsNearTheme(SONG_LIBRARY, context.theme), SONG_LIBRARY]) {
      if (undrafted(eligible).length >= count) break;
      const have = new Set(eligible.map((s) => s.id));
      eligible = [...eligible, ...wider.filter((s) => !have.has(s.id))];
    }
  }

  const undraftedEligible = undrafted(eligible);
  // A redeal avoids the songs just shown; if that leaves too few, they may come back, but a drafted song never does.
  const notTaken = eligible.filter((s) => !draftedSongIds.includes(s.id));
  const candidatePool = undraftedEligible.length >= count ? undraftedEligible : notTaken.length >= count ? notTaken : eligible;

  // 3. PRNG setup
  const prngKey = seed
    ? `${seed}:${slotId}:${era}:reroll-${rerollIndex}`
    : `solo:${slotId}:${context.recentlyShownSongIds.length}:${rerollIndex}:${Math.random()}`;

  // For the few choices made after the list is ranked.
  const prng = createPrng(prngKey);

  // 4. Pre-compute sampling weights & PRNG jitter BEFORE sorting (deterministic sort order)
  const scored = candidatePool.map((song) => {
    const affinity = getSlotAffinity(song, slotId);
    const recentPenalty = getRecentExposurePenalty(song, context);
    const freshnessBoost = context.seed === null && !context.recentlyShownSongIds.includes(song.id) ? 1.25 : 1.0;
    // Wide enough that a spot's best-known song isn't in every game. It belongs to the song, not to its place
    // in the list, so two friends on one seed keep seeing the same songs after they pick different ones.
    const jitter = 0.4 + createPrng(`${prngKey}:${song.id}`)() * 1.2;

    const baseWeight = affinity * recentPenalty * freshnessBoost;
    const finalWeight = baseWeight * (draftedArtists.includes(song.artist) ? 0.5 : 1.0);

    return {
      song,
      affinity,
      recentPenalty,
      jitter,
      baseWeight,
      finalWeight,
      headlinerScore: (song.recognition + song.impact) * recentPenalty * freshnessBoost * jitter,
      bestFitScore: affinity * recentPenalty * freshnessBoost * jitter,
      altScore: finalWeight * jitter,
    };
  });

  // 5. Select 4 strategic candidates (Headliner, Best Fit, Alternative Style, Sleeper)
  const selected: Song[] = [];
  const usedArtists = new Set<string>();
  const usedArchetypes = new Set<string>();

  // Bucket 1: Headliner
  const headlinerCandidates = [...scored].sort((a, b) => b.headlinerScore - a.headlinerScore);
  const headliner = headlinerCandidates.find((c) => c.affinity >= 60) || headlinerCandidates[0];
  if (headliner) {
    selected.push(headliner.song);
    usedArtists.add(headliner.song.artist);
    headliner.song.archetypes.forEach((arch) => usedArchetypes.add(arch));
  }

  // Bucket 2: Best Fit
  const bestFitCandidates = [...scored].sort((a, b) => b.bestFitScore - a.bestFitScore);
  const bestFit = bestFitCandidates.find((c) => !selected.some((s) => s.id === c.song.id) && !usedArtists.has(c.song.artist)) ||
                  bestFitCandidates.find((c) => !selected.some((s) => s.id === c.song.id));
  if (bestFit) {
    selected.push(bestFit.song);
    usedArtists.add(bestFit.song.artist);
    bestFit.song.archetypes.forEach((arch) => usedArchetypes.add(arch));
  }

  // Bucket 3: Alternative Style
  const altCandidates = [...scored].sort((a, b) => b.altScore - a.altScore).filter(
    (c) =>
      !selected.some((s) => s.id === c.song.id) &&
      !c.song.archetypes.some((arch) => usedArchetypes.has(arch))
  );

  const alt = altCandidates.find((c) => !usedArtists.has(c.song.artist)) ||
              scored.find((c) => !selected.some((s) => s.id === c.song.id) && !usedArtists.has(c.song.artist)) ||
              scored.find((c) => !selected.some((s) => s.id === c.song.id));
  if (alt) {
    selected.push(alt.song);
    usedArtists.add(alt.song.artist);
    alt.song.archetypes.forEach((arch) => usedArchetypes.add(arch));
  }

  // Bucket 4: Sleeper. The lesser-known half for this spot: a fixed cut-off left
  // some spots with one or two sleepers that turned up in every game.
  const byRecognition = scored.map((c) => c.song.recognition).sort((x, y) => x - y);
  const sleeperLine = Math.max(85, byRecognition[Math.floor(byRecognition.length / 2)] ?? 0);
  const sleeperCandidates = [...scored].sort((a, b) => b.altScore - a.altScore).filter(
    (c) =>
      !selected.some((s) => s.id === c.song.id) &&
      (c.song.recognition <= sleeperLine || c.song.archetypes.includes('value-pick'))
  );

  const sleeper = sleeperCandidates.find((c) => !usedArtists.has(c.song.artist)) ||
                  [...scored].sort((a, b) => b.altScore - a.altScore).find((c) => !selected.some((s) => s.id === c.song.id));
  if (sleeper) {
    selected.push(sleeper.song);
  }

  // Fill up if fewer than count
  const sortedScored = [...scored].sort((a, b) => b.altScore - a.altScore);
  for (const c of sortedScored) {
    if (selected.length >= count) break;
    if (!selected.some((s) => s.id === c.song.id)) {
      selected.push(c.song);
    }
  }

  // 5b. One song per artist in a round
  const deduped = dedupeArtists(selected, sortedScored.map((c) => c.song), context.recentlyShownSongIds, prng);

  // 6. Enforce slot-specific rules
  let finalPool = deduped;
  if (slotId === 'cinematic-intro') {
    finalPool = enforceCinematicIntroRequirements(deduped, candidatePool, context, prng);
  } else if (slotId === 'cinematic-outro') {
    finalPool = enforceCinematicOutroRequirements(deduped, candidatePool, context, prng);
  }

  // 6b. A small theme that's running out shows every song it has left, and only
  // then songs from the years around it.
  if (themed) {
    const own = themed.filter((s) => !draftedSongIds.includes(s.id));
    if (own.length < count) {
      const near = seededShuffle(songsNearTheme(SONG_LIBRARY, context.theme).filter((s) => !draftedSongIds.includes(s.id) && !own.some((o) => o.id === s.id)), `${seed ?? 'solo'}::near::${slotId}::${rerollIndex}`)
        .sort((a, b) => Number(getSlotAffinity(b, slotId) >= 60) - Number(getSlotAffinity(a, slotId) >= 60));
      finalPool = [...own, ...near, ...finalPool.filter((s) => !own.includes(s) && !near.includes(s))].slice(0, count);
    }
  }

  // 6c. Budget mode: at least two songs the player can pay for. When the round
  // has fewer, random ones go on sale for what's left.
  if (typeof context.budgetRemaining === 'number') {
    const cap = context.budgetRemaining;
    const want = Math.min(2, finalPool.length);
    const dear = seededShuffle(finalPool.filter((s) => getSongBudgetPrice(s) > cap), `${seed ?? 'solo'}::sale::${slotId}::${rerollIndex}`);
    const onSale = new Set(dear.slice(0, Math.max(0, want - (finalPool.length - dear.length))).map((s) => s.id));
    finalPool = finalPool.map((s) => (onSale.has(s.id) ? putOnSale(s, cap) : s));
  }

  // 7. Attach development CandidateDebugInfo
  const buckets: ('headliner' | 'best-fit' | 'alternative' | 'sleeper')[] = ['headliner', 'best-fit', 'alternative', 'sleeper'];
  return finalPool.slice(0, count).map((song, idx) => {
    const affinity = getSlotAffinity(song, slotId);
    const recentPenalty = getRecentExposurePenalty(song, context);

    const debugInfo: CandidateDebugInfo = {
      bucket: buckets[idx] || 'headliner',
      slotAffinity: affinity,
      selectionWeight: affinity * recentPenalty,
      recentlyShownPenalty: recentPenalty,
      reasons: [`Affinity: ${affinity}`, `RecentPenalty: ${recentPenalty}`],
    };

    return {
      ...song,
      debugInfo,
    };
  });
}
