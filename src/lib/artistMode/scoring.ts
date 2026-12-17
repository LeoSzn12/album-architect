import { createSeededRandom } from '../seededRandom.ts';
import { dealMarket, marketEffect, type ArtistMarket } from './market.ts';
import { isDeepCut, roleFit } from './rules.ts';
import type { ArtistCatalog, ArtistPick, ArtistReason } from './types.ts';

export interface ArtistMatchContext {
  catalog: ArtistCatalog;
  weekKey: string;
  /** Same for both players in a match, so luck never decides between equal albums. */
  matchSeed: string;
}

export interface ArtistAlbumResult {
  grade: number;
  fitAverage: number;
  flow: number;
  units: number;
  leadSingleId: string;
  market: ArtistMarket;
  reasons: ArtistReason[];
}

const HIT_WEIGHTS = [1, 0.7, 0.5, 0.3, 0.2, 0.15, 0.1];

function flowScore(picks: ArtistPick[]): number {
  const energies = picks.map((pick) => pick.song.energy);
  if (energies.length === 0) return 0;
  let flow = 8;
  const peak = energies.indexOf(Math.max(...energies));
  if (peak > 0 && peak < energies.length - 1) flow += 0.7;
  for (let i = 2; i < energies.length; i += 1) {
    if (energies[i] >= 85 && energies[i - 1] >= 85 && energies[i - 2] >= 85) {
      flow -= 1.5;
      break;
    }
  }
  const average = energies.reduce((sum, value) => sum + value, 0) / energies.length;
  if (average < 50) flow -= 1;
  const first = energies[0] ?? 0;
  const last = energies[energies.length - 1] ?? 0;
  if (last > first + 25) flow -= 0.5;
  return Math.max(0, Math.min(10, flow));
}

function eraBonus(picks: ArtistPick[]): number {
  const years = picks.map((pick) => pick.song.year);
  const span = Math.max(...years) - Math.min(...years);
  if (span <= 6) return 0.5;
  if (span > 15) return -0.5;
  return 0;
}

export function artistAlbumGrade(picks: ArtistPick[]): { grade: number; fitAverage: number; flow: number } {
  if (picks.length === 0) return { grade: 0, fitAverage: 0, flow: 0 };
  const fitAverage = picks.reduce((sum, pick) => sum + roleFit(pick.song, pick.role), 0) / picks.length;
  const flow = flowScore(picks);
  const grade = Math.max(0, Math.min(10, fitAverage * 0.65 + flow * 0.35 + eraBonus(picks)));
  return { grade, fitAverage, flow };
}

/**
 * First-week units for an album built from one artist's songs.
 * The player picks their lead single after the draft; it must be one of their songs.
 */
export function simulateArtistAlbum(
  picks: ArtistPick[],
  leadSingleId: string,
  context: ArtistMatchContext,
): ArtistAlbumResult {
  const { catalog } = context;
  const lead = picks.find((pick) => pick.song.id === leadSingleId);
  if (!lead) throw new Error('The lead single has to be one of your picks.');

  const { grade, fitAverage, flow } = artistAlbumGrade(picks);
  const reasons: ArtistReason[] = [];

  const quality = Math.round(catalog.demand * (0.6 + 0.8 * (grade / 10)));
  reasons.push({ label: `${catalog.name} fans plus album quality (${grade.toFixed(1)}/10)`, units: quality });

  const hitPull = Math.round(
    [...picks]
      .map((pick) => pick.song.fame)
      .sort((a, b) => b - a)
      .reduce((sum, fame, index) => sum + (HIT_WEIGHTS[index] ?? 0) * Math.max(0, fame - 55) * 1800, 0),
  );
  reasons.push({ label: 'Hits people already know', units: hitPull });

  const leadUnits = Math.round((lead.song.fame - 65) * 2400 + (lead.song.energy >= 70 ? 10_000 : -10_000));
  reasons.push({ label: `Lead single "${lead.song.title}"`, units: leadUnits });

  const deepCuts = picks.filter((pick) => isDeepCut(pick.song)).length;
  const fanShare = deepCuts === 0 ? -0.08 : deepCuts === 1 ? 0.05 : 0.08;

  const market = dealMarket(catalog, context.weekKey);
  const effect = marketEffect(market, catalog, picks);

  const base = quality + hitPull + leadUnits;
  const fanUnits = Math.round(base * fanShare);
  reasons.push({
    label: deepCuts === 0 ? 'Core fans missed the deep cuts' : `Core fans loved ${deepCuts} deep cut${deepCuts === 1 ? '' : 's'}`,
    units: fanUnits,
  });
  const marketUnits = Math.round(base * effect.share);
  reasons.push({ label: `${market.name}: ${effect.note}`, units: marketUnits });

  const random = createSeededRandom(`${catalog.id}::${context.weekKey}::${context.matchSeed}::luck`);
  const luckShare = (random() - 0.5) * 0.1;
  const luckUnits = Math.round(base * luckShare);
  reasons.push({ label: 'Release-week luck', units: luckUnits });

  const units = Math.max(10_000, base + fanUnits + marketUnits + luckUnits);
  return { grade, fitAverage, flow, units, leadSingleId, market, reasons };
}

/** The lead single that would sell the most for these picks; used by the CPU and as a hint. */
export function bestLeadSingle(picks: ArtistPick[]): string {
  return [...picks].sort(
    (a, b) =>
      b.song.fame * 2400 + (b.song.energy >= 70 ? 20_000 : 0) - (a.song.fame * 2400 + (a.song.energy >= 70 ? 20_000 : 0)),
  )[0]?.song.id ?? '';
}
