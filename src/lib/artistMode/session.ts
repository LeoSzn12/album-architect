/**
 * One artist-mode match as plain data, so the screens stay simple and the
 * whole flow can be tested without a browser.
 *
 * choose artist + computer level -> 7 snake-draft rounds -> pick lead single -> results
 */
import { createSeededRandom } from '../seededRandom.ts';
import { CPU_LEVELS, affordableSongs, chooseSong, type ArtistStrategyId } from './draft.ts';
import { dealMarket, type ArtistMarket } from './market.ts';
import { recommendForRole, type ArtistRecommendation } from './recommend.ts';
import { ARTIST_BUDGET, ARTIST_ROLES, songPrice } from './rules.ts';
import { bestLeadSingle, simulateArtistAlbum, type ArtistAlbumResult } from './scoring.ts';
import type { ArtistCatalog, ArtistPick, ArtistSong } from './types.ts';

export type CpuLevel = 'easy' | 'normal' | 'hard';

export interface ArtistMatch {
  catalog: ArtistCatalog;
  cpu: { id: ArtistStrategyId; name: string; level: CpuLevel };
  weekKey: string;
  matchSeed: string;
  market: ArtistMarket;
  round: number;
  available: ArtistSong[];
  player: ArtistPick[];
  rival: ArtistPick[];
  /** What the computer took since the player's last pick, newest last. */
  rivalJustTook: ArtistPick[];
  leadSingleId: string | null;
}

export interface ArtistMatchResult {
  player: ArtistAlbumResult;
  rival: ArtistAlbumResult;
  playerWon: boolean;
  /** Both albums sold exactly the same. */
  tie: boolean;
  margin: number;
}

/** The context both albums in a match are scored in. */
export const matchContext = (match: ArtistMatch) => ({ catalog: match.catalog, weekKey: match.weekKey, matchSeed: match.matchSeed });

/** Monday-based week label, e.g. 2027-W02, so everyone gets the same market that week. */
export function weekKeyFor(date: Date): string {
  const day = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const weekday = day.getUTCDay() || 7;
  day.setUTCDate(day.getUTCDate() + 4 - weekday);
  const yearStart = new Date(Date.UTC(day.getUTCFullYear(), 0, 1));
  const week = Math.ceil(((day.getTime() - yearStart.getTime()) / 86_400_000 + 1) / 7);
  return `${day.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

export const spent = (picks: ArtistPick[]) => picks.reduce((sum, pick) => sum + songPrice(pick.song), 0);
export const budgetLeft = (picks: ArtistPick[]) => ARTIST_BUDGET - spent(picks);
export const roundsLeftAfter = (round: number) => ARTIST_ROLES.length - round - 1;
export const isDraftDone = (match: ArtistMatch) => match.player.length === ARTIST_ROLES.length;

/** The computer goes first on even rounds after the first (snake order: you, CPU CPU, you you, ...). */
const playerPicksFirst = (round: number) => round % 2 === 0;

function rivalPick(match: ArtistMatch): ArtistMatch {
  const role = ARTIST_ROLES[match.round];
  const random = createSeededRandom(`${match.matchSeed}::cpu::${match.round}`);
  const song = chooseSong(match.cpu.id, {
    role: role.id,
    available: match.available,
    budgetLeft: budgetLeft(match.rival),
    roundsLeftAfterThis: roundsLeftAfter(match.round),
    random,
    picks: match.rival,
    context: matchContext(match),
  });
  if (!song) return match;
  const pick = { role: role.id, song };
  return {
    ...match,
    available: match.available.filter((candidate) => candidate.id !== song.id),
    rival: [...match.rival, pick],
    rivalJustTook: [...match.rivalJustTook, pick],
  };
}

export function startMatch(catalog: ArtistCatalog, level: CpuLevel, date: Date, matchSeed: string): ArtistMatch {
  const cpu = CPU_LEVELS.find((entry) => entry.level === level) ?? CPU_LEVELS[1];
  const weekKey = weekKeyFor(date);
  return {
    catalog,
    cpu,
    weekKey,
    matchSeed,
    market: dealMarket(catalog, weekKey, matchSeed),
    round: 0,
    available: [...catalog.songs],
    player: [],
    rival: [],
    rivalJustTook: [],
    leadSingleId: null,
  };
}

/** Most a song can cost this round so every later slot can still be filled. */
export function priceCap(match: ArtistMatch): number {
  const pool = affordableSongs(match.available, budgetLeft(match.player), roundsLeftAfter(match.round));
  return pool.reduce((most, song) => Math.max(most, songPrice(song)), 0);
}

export function canAfford(match: ArtistMatch, song: ArtistSong): boolean {
  return affordableSongs(match.available, budgetLeft(match.player), roundsLeftAfter(match.round)).some((entry) => entry.id === song.id);
}

export function suggestions(match: ArtistMatch): ArtistRecommendation[] {
  if (isDraftDone(match)) return [];
  return recommendForRole(ARTIST_ROLES[match.round].id, match.available, budgetLeft(match.player), roundsLeftAfter(match.round));
}

/** Songs to show this round: ones tagged for the slot first, then the rest. */
export function songsForRound(match: ArtistMatch, showAll: boolean): ArtistSong[] {
  if (isDraftDone(match)) return [];
  const role = ARTIST_ROLES[match.round].id;
  const tagged = match.available.filter((song) => song.roles.includes(role));
  const list = showAll ? [...tagged, ...match.available.filter((song) => !song.roles.includes(role))] : tagged;
  return [...list].sort((a, b) => Number(canAfford(match, b)) - Number(canAfford(match, a)) || b.fame - a.fame);
}

/** The player takes a song; the computer answers, following snake order. */
export function playerPick(match: ArtistMatch, songId: string): ArtistMatch {
  if (isDraftDone(match)) return match;
  const song = match.available.find((candidate) => candidate.id === songId);
  if (!song || !canAfford(match, song)) return match;
  const role = ARTIST_ROLES[match.round].id;
  let next: ArtistMatch = {
    ...match,
    available: match.available.filter((candidate) => candidate.id !== songId),
    player: [...match.player, { role, song }],
    rivalJustTook: [],
  };
  // In rounds where you pick first, the computer picks after you, then also opens the next round.
  if (playerPicksFirst(next.round)) next = rivalPick(next);
  next = { ...next, round: next.round + 1 };
  if (next.round < ARTIST_ROLES.length && !playerPicksFirst(next.round)) next = rivalPick(next);
  if (isDraftDone(next) && !next.leadSingleId) {
    // Start on the song drafted for the lead single slot; the player can change it.
    next = { ...next, leadSingleId: next.player.find((entry) => entry.role === 'lead')?.song.id ?? next.player[0]?.song.id ?? null };
  }
  return next;
}

export function chooseLeadSingle(match: ArtistMatch, songId: string): ArtistMatch {
  if (!match.player.some((pick) => pick.song.id === songId)) return match;
  return { ...match, leadSingleId: songId };
}

export function finishMatch(match: ArtistMatch): ArtistMatchResult | null {
  if (!isDraftDone(match) || match.rival.length !== ARTIST_ROLES.length || !match.leadSingleId) return null;
  const context = matchContext(match);
  const player = simulateArtistAlbum(match.player, match.leadSingleId, context);
  const rival = simulateArtistAlbum(match.rival, bestLeadSingle(match.rival), context);
  return { player, rival, playerWon: player.units > rival.units, tie: player.units === rival.units, margin: player.units - rival.units };
}
