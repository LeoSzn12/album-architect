/**
 * One artist-mode match as plain data, so the screens stay simple and the
 * whole flow can be tested without a browser.
 *
 * choose artist + computer level -> 7 snake-draft rounds -> pick lead single -> results
 *
 * Each round you are dealt a hand of songs (dealHand). You can pay
 * RESHUFFLE_FEE to redeal it, or once per draft pay WILDCARD_FEE to pick any
 * song still on the board. Fees come out of the same $22, so they cost
 * promotion money at the end. The computer is dealt its own hands.
 */
import { createSeededRandom } from '../seededRandom.ts';
import { CPU_LEVELS, affordableSongs, bestPlannedPick, chooseSong, type ArtistStrategyId } from './draft.ts';
import { canStillFinish, dealHand, hasFreshHand } from './hand.ts';
import { dealMarket, type ArtistMarket } from './market.ts';
import { recommendForRole, type ArtistRecommendation } from './recommend.ts';
import { ARTIST_BUDGET, ARTIST_ROLES, CPU_HAND_SIZE, EAR_PRICE, RESHUFFLE_FEE, WILDCARD_FEE, maxAffordable, songPrice, totalSpent } from './rules.ts';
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
  /** The player's dealt hand this round (song ids). */
  hand: string[];
  /** Reshuffles paid for this round, not yet attached to a pick. */
  reshuffles: number;
  /** Every song dealt to the player this round, so a redeal shows new ones first. */
  dealt: string[];
  /** This round's mystery song has been heard or let go, and the hand is showing. */
  heard?: boolean;
  /** How many others draft from the same songs; more than one only when the phone is passed around. */
  others?: number;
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

/** Songs plus fees. */
export const spent = (picks: ArtistPick[]) => totalSpent(picks);
export const budgetLeft = (picks: ArtistPick[]) => ARTIST_BUDGET - spent(picks);
/** The player's money right now, counting reshuffles paid this round. */
export const playerMoney = (match: ArtistMatch) => budgetLeft(match.player) - match.reshuffles * RESHUFFLE_FEE;
export const wildcardUsed = (picks: ArtistPick[]) => picks.some((pick) => pick.wildcard);
export const roundsLeftAfter = (round: number) => ARTIST_ROLES.length - round - 1;
export const isDraftDone = (match: ArtistMatch) => match.player.length === ARTIST_ROLES.length;

/** The computer goes first on even rounds after the first (snake order: you, CPU CPU, you you, ...). */
const playerPicksFirst = (round: number) => round % 2 === 0;

/**
 * The computer's turn. It is dealt its own hand. Easy plays the hand it gets.
 * Normal and hard pay to redeal when the hand has nothing for the slot they
 * can pay for. Hard also uses its Wildcard once, when the best song on the
 * board beats its hand by more than the fee costs it.
 */
function rivalPick(match: ArtistMatch): ArtistMatch {
  const role = ARTIST_ROLES[match.round];
  const random = createSeededRandom(`${match.matchSeed}::cpu::${match.round}`);
  const roundsLeft = roundsLeftAfter(match.round);
  const money = budgetLeft(match.rival);
  const level = match.cpu.level;
  const state = (budget: number, choices?: ArtistSong[]) => ({
    role: role.id,
    available: match.available,
    budgetLeft: budget,
    roundsLeftAfterThis: roundsLeft,
    random,
    picks: match.rival,
    context: matchContext(match),
    choices,
  });
  const deal = (redeals: number, avoid: Set<string>) =>
    dealHand({
      available: match.available,
      role: role.id,
      budgetLeft: money - redeals * RESHUFFLE_FEE,
      roundsLeftAfterThis: roundsLeft,
      seed: `${match.matchSeed}::cpu-hand::${match.round}::${redeals}`,
      avoid,
      size: CPU_HAND_SIZE,
    });
  let reshuffles = 0;
  let hand = deal(0, new Set());
  // Normal and hard redeal when the best album they can plan from this hand falls well short of the board's best.
  if (level !== 'easy' && canStillFinish(match.available, money, roundsLeft, RESHUFFLE_FEE)) {
    const fromHand = bestPlannedPick(state(money, hand), 6);
    const fromBoard = bestPlannedPick(state(money - RESHUFFLE_FEE), 6);
    if (fromHand && fromBoard && fromHand.units < fromBoard.units * CPU_RESHUFFLE_GAP[level]) {
      reshuffles = 1;
      hand = deal(1, new Set(hand.map((song) => song.id)));
    }
  }
  const budget = money - reshuffles * RESHUFFLE_FEE;
  let song: ArtistSong | undefined;
  let wildcard = false;
  if (level === 'hard' && !wildcardUsed(match.rival) && canStillFinish(match.available, budget, roundsLeft, WILDCARD_FEE)) {
    const fromHand = bestPlannedPick(state(budget, hand));
    const fromBoard = bestPlannedPick(state(budget - WILDCARD_FEE));
    if (fromBoard && fromHand && fromBoard.units > fromHand.units * CPU_WILDCARD_EDGE && !hand.includes(fromBoard.song)) {
      song = fromBoard.song;
      wildcard = true;
    }
  }
  song ??= chooseSong(match.cpu.id, state(budget, hand));
  if (!song) return match;
  const pick: ArtistPick = { role: role.id, song, ...(reshuffles ? { reshuffles } : {}), ...(wildcard ? { wildcard: true } : {}) };
  return {
    ...match,
    available: match.available.filter((candidate) => candidate.id !== song.id),
    rival: [...match.rival, pick],
    rivalJustTook: [...match.rivalJustTook, pick],
  };
}

/** How much better (planned units) the board must be before the hard computer pays for its Wildcard. */
export const CPU_WILDCARD_EDGE = 1.08;
/** The computer redeals when its hand's best plan is below this share of the board's best plan (after the fee). */
export const CPU_RESHUFFLE_GAP: Record<CpuLevel, number> = { easy: 0, normal: 0.88, hard: 0.9 };

/** Deals the player a fresh hand for the current round. */
function withFreshHand(match: ArtistMatch): ArtistMatch {
  if (isDraftDone(match)) return { ...match, hand: [], reshuffles: 0, dealt: [], heard: false };
  const hand = dealPlayerHand(match, 0, new Set());
  return { ...match, hand: hand.map((song) => song.id), reshuffles: 0, dealt: hand.map((song) => song.id), heard: false };
}

function dealPlayerHand(match: ArtistMatch, redeals: number, avoid: Set<string>): ArtistSong[] {
  return dealHand({
    available: match.available,
    role: ARTIST_ROLES[match.round].id,
    budgetLeft: budgetLeft(match.player) - redeals * RESHUFFLE_FEE,
    roundsLeftAfterThis: roundsLeftAfter(match.round),
    seed: `${match.matchSeed}::hand::${match.round}::${redeals}`,
    avoid,
  });
}

/** The songs in the player's hand, in deal order. */
export function handSongs(match: ArtistMatch): ArtistSong[] {
  const byId = new Map(match.available.map((song) => [song.id, song]));
  return match.hand.map((id) => byId.get(id)).filter((song): song is ArtistSong => Boolean(song));
}

/**
 * The song that opens the round: one from the hand, played with its name
 * hidden. Null once it has been heard or the hand was redealt, or when there
 * isn't EAR_PRICE to spend. The same hand always gives the same song.
 */
export function earSong(match: ArtistMatch): ArtistSong | null {
  if (isDraftDone(match) || match.heard || match.reshuffles > 0) return null;
  if (maxAffordable(playerMoney(match), roundsLeftAfter(match.round), match.available, match.others) < EAR_PRICE) return null;
  return mysterySong(match);
}

/** Which song from the first hand of a round is its mystery song, heard already or not. */
export function mysterySong(match: ArtistMatch): ArtistSong | null {
  const roll = (song: ArtistSong) => createSeededRandom(`${match.matchSeed}::ear::${match.round}::${match.hand[0]}::${song.id}`)();
  // Mostly songs made for this slot, with one of the others mixed in, so it's worth knowing which is which.
  const role = ARTIST_ROLES[match.round].id;
  const hand = handSongs(match);
  const suits = hand.filter((entry) => entry.roles.includes(role));
  const pool = suits.length >= 3 ? [...suits, ...hand.filter((entry) => !entry.roles.includes(role)).slice(0, Math.floor(suits.length / 3))] : hand;
  const [song] = pool.map((entry) => ({ entry, at: roll(entry) })).sort((a, b) => a.at - b.at);
  return song?.entry ?? null;
}

/** The mystery song has gone by: the hand shows, and everything is at its own price. */
export const closeEar = (match: ArtistMatch): ArtistMatch => (match.heard ? match : { ...match, heard: true });

/** Why a new hand isn't offered: the money, or nothing new left for this slot. */
export function reshuffleBlock(match: ArtistMatch): 'money' | 'songs' | null {
  if (canReshuffle(match)) return null;
  return canStillFinish(match.available, playerMoney(match), roundsLeftAfter(match.round), RESHUFFLE_FEE, match.others) ? 'songs' : 'money';
}

/** You can redeal if paying the fee still leaves enough to finish the album, and there are new songs to deal. */
export function canReshuffle(match: ArtistMatch): boolean {
  if (isDraftDone(match)) return false;
  const seen = new Set(match.dealt);
  if (!hasFreshHand(match.available, seen, ARTIST_ROLES[match.round].id, playerMoney(match), roundsLeftAfter(match.round), RESHUFFLE_FEE, match.others)) return false;
  return canStillFinish(match.available, playerMoney(match), roundsLeftAfter(match.round), RESHUFFLE_FEE, match.others);
}

/** Pay RESHUFFLE_FEE and get a new hand for this slot. */
export function reshuffle(match: ArtistMatch): ArtistMatch {
  if (!canReshuffle(match)) return match;
  const redeals = match.reshuffles + 1;
  const hand = dealPlayerHand(match, redeals, new Set(match.dealt));
  return { ...match, reshuffles: redeals, hand: hand.map((song) => song.id), dealt: [...match.dealt, ...hand.map((song) => song.id)] };
}

/** The Wildcard is open: not used yet, and paying for it still leaves enough to finish. */
export function canUseWildcard(match: ArtistMatch): boolean {
  if (isDraftDone(match) || wildcardUsed(match.player)) return false;
  return canStillFinish(match.available, playerMoney(match), roundsLeftAfter(match.round), WILDCARD_FEE, match.others);
}

/** Songs on the whole board you could take with the Wildcard, best known first. */
export function wildcardSongs(match: ArtistMatch): ArtistSong[] {
  if (!canUseWildcard(match)) return [];
  const pool = affordableSongs(match.available, playerMoney(match) - WILDCARD_FEE, roundsLeftAfter(match.round), match.others);
  const ids = new Set(pool.map((song) => song.id));
  return match.available.filter((song) => ids.has(song.id)).sort((a, b) => b.fame - a.fame || a.title.localeCompare(b.title));
}

export function startMatch(catalog: ArtistCatalog, level: CpuLevel, date: Date, matchSeed: string): ArtistMatch {
  const cpu = CPU_LEVELS.find((entry) => entry.level === level) ?? CPU_LEVELS[1];
  const weekKey = weekKeyFor(date);
  return withFreshHand({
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
    hand: [],
    reshuffles: 0,
    dealt: [],
  });
}

/** Deal the hand again after the board changed outside a pick (a challenge takes the sender's songs off). */
export function redealHand(match: ArtistMatch): ArtistMatch {
  return withFreshHand(match);
}

/** Most a song can cost this round so every later slot can still be filled. */
export function priceCap(match: ArtistMatch): number {
  const pool = affordableSongs(match.available, playerMoney(match), roundsLeftAfter(match.round), match.others);
  return pool.reduce((most, song) => Math.max(most, songPrice(song)), 0);
}

/** The song's price fits this round's budget (with reshuffles paid so far). */
export function canAfford(match: ArtistMatch, song: ArtistSong): boolean {
  return affordableSongs(match.available, playerMoney(match), roundsLeftAfter(match.round), match.others).some((entry) => entry.id === song.id);
}

export function suggestions(match: ArtistMatch): ArtistRecommendation[] {
  if (isDraftDone(match)) return [];
  return recommendForRole(ARTIST_ROLES[match.round].id, match.available, playerMoney(match), roundsLeftAfter(match.round), handSongs(match), match.others);
}

/** Your hand this round: songs you can pay for first, then by fame. */
export function songsForRound(match: ArtistMatch): ArtistSong[] {
  if (isDraftDone(match)) return [];
  return [...handSongs(match)].sort((a, b) => Number(canAfford(match, b)) - Number(canAfford(match, a)) || b.fame - a.fame);
}

export interface PickOptions {
  /** Use the once-per-draft Wildcard: the song can be anywhere on the board. */
  wildcard?: boolean;
  /** Take the song that opens the round for EAR_PRICE, before its name shows. */
  byEar?: boolean;
}

/** True when the player may take this song now, from the hand or with the Wildcard. */
export function canTake(match: ArtistMatch, songId: string, options: PickOptions = {}): boolean {
  if (isDraftDone(match)) return false;
  const song = match.available.find((candidate) => candidate.id === songId);
  if (!song) return false;
  if (options.byEar) return earSong(match)?.id === songId;
  if (options.wildcard) return wildcardSongs(match).some((entry) => entry.id === songId);
  return match.hand.includes(songId) && canAfford(match, song);
}

/**
 * Shared by computer matches and friend challenges: the player takes a song,
 * then `rivalStep` answers in snake order, then the player is dealt the next hand.
 */
export function takeAndAdvance(match: ArtistMatch, songId: string, options: PickOptions, rivalStep: (match: ArtistMatch) => ArtistMatch): ArtistMatch {
  if (!canTake(match, songId, options)) return match;
  const song = match.available.find((candidate) => candidate.id === songId)!;
  const role = ARTIST_ROLES[match.round].id;
  const pick: ArtistPick = {
    role,
    song,
    ...(match.reshuffles ? { reshuffles: match.reshuffles } : {}),
    ...(options.wildcard ? { wildcard: true } : {}),
    ...(options.byEar ? { byEar: true } : {}),
  };
  let next: ArtistMatch = {
    ...match,
    available: match.available.filter((candidate) => candidate.id !== songId),
    player: [...match.player, pick],
    rivalJustTook: [],
    reshuffles: 0,
  };
  // In rounds where you pick first, the rival picks after you, then also opens the next round.
  if (playerPicksFirst(next.round)) next = rivalStep(next);
  next = { ...next, round: next.round + 1 };
  if (next.round < ARTIST_ROLES.length && !playerPicksFirst(next.round)) next = rivalStep(next);
  next = withFreshHand(next);
  if (isDraftDone(next) && !next.leadSingleId) {
    // Start on the song drafted for the lead single slot; the player can change it.
    next = { ...next, leadSingleId: next.player.find((entry) => entry.role === 'lead')?.song.id ?? next.player[0]?.song.id ?? null };
  }
  return next;
}

/** The player takes a song; the computer answers, following snake order. */
export function playerPick(match: ArtistMatch, songId: string, options: PickOptions = {}): ArtistMatch {
  return takeAndAdvance(match, songId, options, rivalPick);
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
