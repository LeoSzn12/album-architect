/**
 * Artist mode friend challenges, all in the link: no server, no sign-in.
 *
 * The link carries the artist, the week, the match seed, the sender's 7 picks
 * (in round order) with their lead single, and the units they saw. The friend
 * plays the same artist, week and market with the sender's album in the
 * rival's seat.
 *
 * How the friend drafts ("ghost snake"): the same snake order as a computer
 * match, but the rival's picks are the sender's songs, revealed at the turn
 * the sender's album would have taken them ("Leo took Stronger"). The
 * sender's 7 songs are off the board from the start, so the friend can never
 * take one before its turn and the album the friend has to beat is exactly
 * the album the sender built. Both players face a rival that takes 7 songs,
 * and both albums are scored in the same week, market and luck.
 *
 * Tamper resistance: the friend's device never trusts the units in the link.
 * It looks every song up in its own catalog, checks the album is 7 different
 * songs within the $22 budget, and rescores it locally. It also replays the
 * sender's draft against the computer from the same seed and level to see
 * whether the album could really have been drafted (a soft check, because a
 * catalog update can change the computer's picks for an older link).
 */
import { cleanChallengerName } from '../firstWeek/weekOneChallenge.ts';
import { formatUnits } from '../firstWeek/ladder.ts';
import { dealMarket } from './market.ts';
import { ARTIST_BUDGET, ARTIST_ROLES, totalSpent } from './rules.ts';
import { simulateArtistAlbum, type ArtistAlbumResult } from './scoring.ts';
import {
  isDraftDone,
  playerPick,
  redealHand,
  reshuffle,
  startMatch,
  takeAndAdvance,
  type ArtistMatch,
  type ArtistMatchResult,
  type CpuLevel,
  type PickOptions,
} from './session.ts';
import { catalogWithHidden } from './songCheck.ts';
import type { ArtistCatalog, ArtistPick } from './types.ts';

export const ARTIST_CHALLENGE_VERSION = 1;
/** The query keys this feature owns on /artist/. */
export const ARTIST_CHALLENGE_PARAMS = ['c', 'by'] as const;

const MAX_UNITS = 50_000_000;
const MAX_LINK_LENGTH = 700;
const SLUG = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const SEED = /^[a-z0-9-]{1,40}$/i;
const WEEK = /^(\d{4})-W(\d{2})$/;
const LEVEL_CODES: Record<CpuLevel, string> = { easy: 'e', normal: 'n', hard: 'h' };
const LEVEL_FROM_CODE: Record<string, CpuLevel> = { e: 'easy', n: 'normal', h: 'hard' };

export interface ArtistChallenge {
  version: typeof ARTIST_CHALLENGE_VERSION;
  artistId: string;
  weekKey: string;
  matchSeed: string;
  /** The computer level the sender played; used for "Play the computer" after the challenge. */
  level: CpuLevel;
  /** Full song ids (artistId:slug), one per round in ARTIST_ROLES order. */
  songIds: string[];
  leadSingleId: string;
  /** What the sender saw. Shown nowhere: the friend's device rescores. */
  claimedUnits: number;
  /** The sender's name, cleaned. */
  from?: string;
  /**
   * Reshuffles and Wildcard per round, in ARTIST_ROLES order. Left out when
   * the sender used neither (and in links made before they existed).
   */
  extras?: { reshuffles: number; wildcard: boolean }[];
  /**
   * Unsure songs the sender's device couldn't find in any store and left out,
   * as positions in the artist's full song list, so the friend plays the same board.
   */
  hidden?: number[];
}

export type ArtistChallengeProblem =
  | 'missing'
  | 'malformed'
  | 'newer-version'
  | 'unknown-artist'
  | 'unknown-song'
  | 'duplicate-song'
  | 'over-budget';

export type Parsed<T> = { ok: true; value: T } | { ok: false; problem: ArtistChallengeProblem };

export interface ResolvedArtistChallenge {
  challenge: ArtistChallenge;
  catalog: ArtistCatalog;
  /** The sender's album, in round order. */
  picks: ArtistPick[];
  /** The sender's album rescored on this device. */
  rescored: ArtistAlbumResult;
  /** The number to beat: always the rescored units, never the link's. */
  units: number;
  /** False when the link's units differ from the rescore (edited link, or a game update changed scoring). */
  claimMatches: boolean;
  /** True when the sender's picks replay cleanly against the computer from the same seed. */
  replayable: boolean;
  /** Who the friend is playing: the sender's name or "your friend". */
  rivalName: string;
}

const songSlug = (artistId: string, songId: string) =>
  songId.startsWith(`${artistId}:`) ? songId.slice(artistId.length + 1) : songId;

export function isValidWeekKey(value: string): boolean {
  const match = WEEK.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const week = Number(match[2]);
  return year >= 2024 && year <= 2100 && week >= 1 && week <= 53;
}

// ── Link format ──
// c = 1.<artistId>.<weekKey>.<matchSeed>.<level e|n|h>.<lead index 0-6>.<units>.<slug>_<slug>_..._<slug>[.<extras>]
// extras (only when used) = one code per round joined by "-": reshuffle count, then "w" for the Wildcard. e.g. 0-1-0w-0-0-0-0
// hidden (only when songs were left out) = "x" then song positions in base 36 joined by "-". e.g. x1k-2b
// by = sender name (cleaned), kept apart so the main game's name rules apply.
// Only [a-z0-9-._] go in c, so URLSearchParams leaves it readable.

export function encodeArtistChallenge(challenge: ArtistChallenge): string {
  const slugs = challenge.songIds.map((id) => songSlug(challenge.artistId, id));
  const lead = challenge.songIds.indexOf(challenge.leadSingleId);
  return [
    ARTIST_CHALLENGE_VERSION,
    challenge.artistId,
    challenge.weekKey,
    challenge.matchSeed.toLowerCase(),
    LEVEL_CODES[challenge.level],
    Math.max(0, lead),
    Math.max(0, Math.round(challenge.claimedUnits)),
    slugs.join('_'),
    ...(hasExtras(challenge.extras) ? [challenge.extras!.map((entry) => `${entry.reshuffles}${entry.wildcard ? 'w' : ''}`).join('-')] : []),
    ...(challenge.hidden?.length ? [`x${challenge.hidden.map((index) => index.toString(36)).join('-')}`] : []),
  ].join('.');
}

const hasExtras = (extras: ArtistChallenge['extras']) => Boolean(extras?.some((entry) => entry.reshuffles > 0 || entry.wildcard));

function decodeHidden(value: string | undefined): number[] | null | undefined {
  if (value === undefined) return undefined;
  const codes = value.slice(1).split('-');
  if (codes.length > 40 || codes.some((code) => !/^[0-9a-z]{1,3}$/.test(code))) return null;
  const indexes = codes.map((code) => parseInt(code, 36));
  if (new Set(indexes).size !== indexes.length) return null;
  return indexes;
}

function decodeExtras(value: string | undefined): ArtistChallenge['extras'] | null | undefined {
  if (value === undefined) return undefined;
  const codes = value.split('-');
  if (codes.length !== ARTIST_ROLES.length || codes.some((code) => !/^\d(w)?$/.test(code))) return null;
  const extras = codes.map((code) => ({ reshuffles: Number(code[0]), wildcard: code.endsWith('w') }));
  if (extras.filter((entry) => entry.wildcard).length > 1) return null;
  return extras;
}

/** Reads the c and by values. Checks the shape only; resolveArtistChallenge checks the songs. */
export function decodeArtistChallenge(value: string | null | undefined, by?: string | null): Parsed<ArtistChallenge> {
  if (value === null || value === undefined || value.trim() === '') return { ok: false, problem: 'missing' };
  const raw = value.trim();
  if (raw.length > MAX_LINK_LENGTH) return { ok: false, problem: 'malformed' };
  const parts = raw.split('.');
  const version = parts[0];
  if (!/^\d{1,3}$/.test(version ?? '')) return { ok: false, problem: 'malformed' };
  if (Number(version) > ARTIST_CHALLENGE_VERSION) return { ok: false, problem: 'newer-version' };
  if (Number(version) !== ARTIST_CHALLENGE_VERSION || parts.length < 8 || parts.length > 10) return { ok: false, problem: 'malformed' };
  const [, artistId, weekKey, matchSeed, levelCode, leadIndex, units, slugList, ...optional] = parts;
  // Optional parts, in order: extras, then hidden songs (starts with "x").
  const hiddenCode = optional.at(-1)?.startsWith('x') ? optional.at(-1) : undefined;
  const extrasParts = hiddenCode === undefined ? optional : optional.slice(0, -1);
  if (extrasParts.length > 1) return { ok: false, problem: 'malformed' };
  const extras = decodeExtras(extrasParts[0]);
  if (extras === null) return { ok: false, problem: 'malformed' };
  const hidden = decodeHidden(hiddenCode);
  if (hidden === null) return { ok: false, problem: 'malformed' };
  if (!artistId || artistId.length > 40 || !SLUG.test(artistId)) return { ok: false, problem: 'malformed' };
  if (!isValidWeekKey(weekKey)) return { ok: false, problem: 'malformed' };
  if (!SEED.test(matchSeed)) return { ok: false, problem: 'malformed' };
  const level = LEVEL_FROM_CODE[levelCode];
  if (!level) return { ok: false, problem: 'malformed' };
  if (!/^\d$/.test(leadIndex) || Number(leadIndex) >= ARTIST_ROLES.length) return { ok: false, problem: 'malformed' };
  if (!/^\d{1,9}$/.test(units) || Number(units) > MAX_UNITS) return { ok: false, problem: 'malformed' };
  const slugs = slugList.split('_');
  if (slugs.length !== ARTIST_ROLES.length || slugs.some((slug) => slug.length > 80 || !SLUG.test(slug))) {
    return { ok: false, problem: 'malformed' };
  }
  const songIds = slugs.map((slug) => `${artistId}:${slug}`);
  const from = cleanChallengerName(by);
  return {
    ok: true,
    value: {
      version: ARTIST_CHALLENGE_VERSION,
      artistId,
      weekKey,
      matchSeed: matchSeed.toLowerCase(),
      level,
      songIds,
      leadSingleId: songIds[Number(leadIndex)],
      claimedUnits: Number(units),
      ...(from ? { from } : {}),
      ...(hasExtras(extras) ? { extras } : {}),
      ...(hidden?.length ? { hidden } : {}),
    },
  };
}

/** Reads a challenge from a page address, a "?c=..." query, or URLSearchParams. */
export function readArtistChallenge(source: string | URLSearchParams): Parsed<ArtistChallenge> {
  let params: URLSearchParams;
  if (typeof source !== 'string') params = source;
  else {
    const trimmed = source.trim();
    try {
      params = /^https?:\/\//i.test(trimmed) ? new URL(trimmed).searchParams : new URLSearchParams(trimmed.startsWith('?') ? trimmed : `?${trimmed}`);
    } catch {
      return { ok: false, problem: 'malformed' };
    }
  }
  return decodeArtistChallenge(params.get('c'), params.get('by'));
}

/**
 * The link to send. base is the site's own address with any base path
 * (siteBaseUrl(), e.g. https://leoszn12.github.io/album-architect).
 */
export function buildArtistChallengeUrl(base: string, challenge: ArtistChallenge): string {
  const url = new URL('artist/', base.endsWith('/') ? base : `${base}/`);
  const params = new URLSearchParams({ c: encodeArtistChallenge(challenge) });
  const from = cleanChallengerName(challenge.from);
  if (from) params.set('by', from);
  url.search = params.toString();
  return url.toString();
}

/** The page address with the challenge taken out, or null when it had none. */
export function stripArtistChallengeParams(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (!ARTIST_CHALLENGE_PARAMS.some((key) => url.searchParams.has(key))) return null;
  for (const key of ARTIST_CHALLENGE_PARAMS) url.searchParams.delete(key);
  return url.toString();
}

// ── Making a challenge from a finished match ──

/**
 * The challenge for a finished match (draft done and lead single chosen).
 * A challenge match passes its own week and seed on, so "Send my score back"
 * puts the original sender in exactly the same conditions.
 */
export function challengeFromMatch(
  match: ArtistMatch,
  result: ArtistMatchResult,
  from?: string | null,
): ArtistChallenge | null {
  if (!isDraftDone(match) || !match.leadSingleId) return null;
  const byRole = ARTIST_ROLES.map((role) => match.player.find((pick) => pick.role === role.id));
  if (byRole.some((pick) => !pick)) return null;
  const name = cleanChallengerName(from);
  const extras = byRole.map((pick) => ({ reshuffles: pick!.reshuffles ?? 0, wildcard: Boolean(pick!.wildcard) }));
  return {
    version: ARTIST_CHALLENGE_VERSION,
    artistId: match.catalog.id,
    weekKey: match.weekKey,
    matchSeed: match.matchSeed.toLowerCase(),
    level: match.cpu.level,
    songIds: byRole.map((pick) => pick!.song.id),
    leadSingleId: match.leadSingleId,
    claimedUnits: Math.round(result.player.units),
    ...(name ? { from: name } : {}),
    ...(hasExtras(extras) ? { extras } : {}),
    ...(match.catalog.hidden?.length ? { hidden: [...match.catalog.hidden] } : {}),
  };
}

// ── Checking a challenge on the friend's device ──

/** A computer match in a given week (startMatch takes a date; a challenge carries a week). */
export function matchForWeek(catalog: ArtistCatalog, level: CpuLevel, weekKey: string, matchSeed: string): ArtistMatch {
  const match = startMatch(catalog, level, new Date(), matchSeed);
  return { ...match, weekKey, market: dealMarket(catalog, weekKey, matchSeed) };
}

function replaysCleanly(catalog: ArtistCatalog, challenge: ArtistChallenge): boolean {
  let match = matchForWeek(catalog, challenge.level, challenge.weekKey, challenge.matchSeed);
  for (const [round, songId] of challenge.songIds.entries()) {
    const extra = challenge.extras?.[round];
    for (let i = 0; i < (extra?.reshuffles ?? 0); i += 1) {
      const before = match.reshuffles;
      match = reshuffle(match);
      if (match.reshuffles !== before + 1) return false;
    }
    const before = match.player.length;
    match = playerPick(match, songId, { wildcard: Boolean(extra?.wildcard) });
    if (match.player.length !== before + 1) return false;
  }
  return isDraftDone(match);
}

export function resolveArtistChallenge(challenge: ArtistChallenge, catalogs: ArtistCatalog[]): Parsed<ResolvedArtistChallenge> {
  const fullCatalog = catalogs.find((entry) => entry.id === challenge.artistId);
  if (!fullCatalog) return { ok: false, problem: 'unknown-artist' };
  // The sender's board: the same unsure songs left out as on their device.
  const catalog = catalogWithHidden(fullCatalog, challenge.hidden);
  if (!catalog) return { ok: false, problem: 'malformed' };
  if (new Set(challenge.songIds).size !== challenge.songIds.length) return { ok: false, problem: 'duplicate-song' };
  const songs = challenge.songIds.map((id) => catalog.songs.find((song) => song.id === id));
  if (songs.some((song) => !song)) return { ok: false, problem: 'unknown-song' };
  const picks: ArtistPick[] = songs.map((song, round) => {
    const extra = challenge.extras?.[round];
    return {
      role: ARTIST_ROLES[round].id,
      song: song!,
      ...(extra?.reshuffles ? { reshuffles: extra.reshuffles } : {}),
      ...(extra?.wildcard ? { wildcard: true } : {}),
    };
  });
  // Songs plus reshuffle and Wildcard fees must fit the $22.
  if (totalSpent(picks) > ARTIST_BUDGET) return { ok: false, problem: 'over-budget' };
  if (!challenge.songIds.includes(challenge.leadSingleId)) return { ok: false, problem: 'malformed' };

  const rescored = simulateArtistAlbum(picks, challenge.leadSingleId, {
    catalog,
    weekKey: challenge.weekKey,
    matchSeed: challenge.matchSeed,
  });
  return {
    ok: true,
    value: {
      challenge,
      catalog,
      picks,
      rescored,
      units: rescored.units,
      claimMatches: rescored.units === challenge.claimedUnits,
      replayable: replaysCleanly(catalog, challenge),
      rivalName: challenge.from ?? 'Your friend',
    },
  };
}

/** One call for the page: read the address, check the songs, rescore. */
export function loadArtistChallenge(source: string | URLSearchParams, catalogs: ArtistCatalog[]): Parsed<ResolvedArtistChallenge> | null {
  const parsed = readArtistChallenge(source);
  if (!parsed.ok) return parsed.problem === 'missing' ? null : parsed;
  return resolveArtistChallenge(parsed.value, catalogs);
}

/** What to tell the friend when a link can't be played. Never blames them. */
export function challengeProblemMessage(problem: ArtistChallengeProblem): string {
  switch (problem) {
    case 'newer-version':
      return 'That challenge was made with a newer version of the game. Reload the page and open the link again.';
    case 'unknown-artist':
    case 'unknown-song':
      return "That challenge's songs don't match this version of the game. Reload the page and open the link again, or start a fresh draft below.";
    case 'over-budget':
    case 'duplicate-song':
      return "That challenge album doesn't add up, so it can't be played. Start a fresh draft below.";
    default:
      return "That challenge link looks cut off or changed. Ask your friend to send it again, or start a fresh draft below.";
  }
}

// ── Playing the challenge: ghost snake ──

/**
 * The friend's match: same artist, week, market and seed as the sender's.
 * The sender's songs are off the board from the start; the rival seat is
 * named after the sender. Pass a new seed only for a fresh rematch; the
 * default keeps the number to beat fixed.
 */
export function startChallengeMatch(resolved: ResolvedArtistChallenge, matchSeed = resolved.challenge.matchSeed): ArtistMatch {
  const { challenge, catalog } = resolved;
  const base = matchForWeek(catalog, challenge.level, challenge.weekKey, matchSeed);
  const taken = new Set(challenge.songIds);
  return redealHand({
    ...base,
    cpu: { ...base.cpu, name: resolved.rivalName },
    available: base.available.filter((song) => !taken.has(song.id)),
  });
}

function ghostPick(match: ArtistMatch, ghost: ArtistPick[]): ArtistMatch {
  const pick = ghost[match.round];
  if (!pick || match.rival.some((entry) => entry.song.id === pick.song.id)) return match;
  return {
    ...match,
    available: match.available.filter((song) => song.id !== pick.song.id),
    rival: [...match.rival, pick],
    rivalJustTook: [...match.rivalJustTook, pick],
  };
}

/** The friend takes a song; the sender's album answers in snake order. Same rules as playerPick. */
export function challengePick(match: ArtistMatch, ghost: ArtistPick[], songId: string, options: PickOptions = {}): ArtistMatch {
  return takeAndAdvance(match, songId, options, (next) => ghostPick(next, ghost));
}

/** Scores both albums in this match's week and seed. The sender keeps their own lead single. */
export function finishChallenge(match: ArtistMatch, resolved: ResolvedArtistChallenge): ArtistMatchResult | null {
  if (!isDraftDone(match) || !match.leadSingleId) return null;
  const context = { catalog: match.catalog, weekKey: match.weekKey, matchSeed: match.matchSeed };
  const player = simulateArtistAlbum(match.player, match.leadSingleId, context);
  const rival = simulateArtistAlbum(resolved.picks, resolved.challenge.leadSingleId, context);
  return { player, rival, playerWon: player.units > rival.units, tie: player.units === rival.units, margin: player.units - rival.units };
}

// ── Rematches ──

/** Computer rematch: same artist and level, this week's market, a new seed. */
export function rematchMatch(match: ArtistMatch, date: Date, matchSeed: string): ArtistMatch {
  return startMatch(match.catalog, match.cpu.level, date, matchSeed);
}

/**
 * Challenge rematch: the same sender album, week and seed, so the number to
 * beat stays the one the friend was sent. A new seed here would move it.
 */
export function rematchChallenge(resolved: ResolvedArtistChallenge): ArtistMatch {
  return startChallengeMatch(resolved);
}

/** After a challenge, a computer game with the same artist and the sender's level, this week. */
export function computerMatchAfterChallenge(resolved: ResolvedArtistChallenge, date: Date, matchSeed: string): ArtistMatch {
  return startMatch(resolved.catalog, resolved.challenge.level, date, matchSeed);
}

// ── Results copy ──

export interface ArtistChallengeHeadline {
  /** "You vs Leo" */
  versus: string;
  title: string;
  detail: string;
  tone: 'win' | 'loss' | 'neutral';
}

export function artistChallengeHeadline(input: { youUnits: number; themUnits: number; rivalName: string }): ArtistChallengeHeadline {
  const name = input.rivalName;
  const possessive = name === 'Your friend' ? "your friend's" : `${name}'s`;
  const versus = `You vs ${name === 'Your friend' ? 'your friend' : name}`;
  const gap = formatUnits(Math.abs(input.youUnits - input.themUnits));
  const detail = `You ${formatUnits(input.youUnits)} · ${name === 'Your friend' ? 'Them' : name} ${formatUnits(input.themUnits)}`;
  if (input.youUnits > input.themUnits) return { versus, title: `You beat ${possessive} ${formatUnits(input.themUnits)}`, detail: `${detail} · won by ${gap}`, tone: 'win' };
  if (input.youUnits === input.themUnits) return { versus, title: `Dead even with ${name === 'Your friend' ? 'your friend' : name}`, detail, tone: 'neutral' };
  return { versus, title: `${name} still leads by ${gap}`, detail, tone: 'loss' };
}
