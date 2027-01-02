/**
 * Keeps the draft you're in on this device, so a reload, a phone call or the
 * Back button never costs you your picks.
 *
 * Only the seed and the moves are saved. Everything else (hands, the
 * computer's picks) is worked out again by playing the same moves, and the
 * draft is dropped if that no longer gives the same songs, for example after
 * a game update.
 */
import {
  challengePick,
  decodeArtistChallenge,
  encodeArtistChallenge,
  matchForWeek,
  resolveArtistChallenge,
  startChallengeMatch,
  type ResolvedArtistChallenge,
} from './artistChallenge.ts';
import { openHand, partyPick, partyReshuffle, startParty, isPartyDone, type PartyMatch } from './party.ts';
import { ARTIST_ROLES } from './rules.ts';
import { chooseLeadSingle, closeEar, isDraftDone, playerPick, redealHand, reshuffle, type ArtistMatch, type CpuLevel } from './session.ts';
import { playableCatalog } from './songCheck.ts';
import { dealMarket } from './market.ts';
import type { ArtistCatalog, ArtistPick } from './types.ts';

const VERSION = 1;
export const SAVED_DRAFT_KEY = 'first-week-artist-draft-v1';
/** A draft left alone this long is forgotten. */
const MAX_AGE_MS = 14 * 86_400_000;

/** Song id, reshuffles paid before it, and 1 if it used the Wildcard or 2 if it was grabbed by ear. */
type SavedMove = [string, number, 0 | 1 | 2];

export interface SavedDraft {
  v: typeof VERSION;
  at: number;
  artistId: string;
  weekKey: string;
  seed: string;
  moves: SavedMove[];
  /** Reshuffles paid this round, before the next pick. */
  pending: number;
  /** This round's mystery song has already gone by. */
  heard?: boolean;
  /** The hand on screen, to be sure the draft comes back as it was. */
  hand?: string[];
  /** Vs the computer or a friend's album. */
  solo?: { level: CpuLevel; rival: string[]; lead: string | null; daily?: string; challenge?: string; by?: string };
  /** Pass the phone. */
  party?: { names: string[] };
}

export type ResumedDraft =
  | { kind: 'solo'; match: ArtistMatch; challenge: ResolvedArtistChallenge | null; daily: string | null }
  | { kind: 'party'; party: PartyMatch };

const move = (pick: ArtistPick): SavedMove => [pick.song.id, pick.reshuffles ?? 0, pick.wildcard ? 1 : pick.byEar ? 2 : 0];

export function saveSolo(match: ArtistMatch, challenge: ResolvedArtistChallenge | null, daily: string | null, now: number): SavedDraft {
  return {
    v: VERSION,
    at: now,
    artistId: match.catalog.id,
    weekKey: match.weekKey,
    seed: match.matchSeed,
    moves: match.player.map(move),
    pending: match.reshuffles,
    ...(match.heard ? { heard: true } : {}),
    hand: match.hand,
    solo: {
      level: match.cpu.level,
      rival: match.rival.map((pick) => pick.song.id),
      lead: match.leadSingleId,
      ...(daily ? { daily } : {}),
      ...(challenge ? { challenge: encodeArtistChallenge(challenge.challenge) } : {}),
      ...(challenge?.challenge.from ? { by: challenge.challenge.from } : {}),
    },
  };
}

export function saveParty(party: PartyMatch, now: number): SavedDraft {
  return {
    v: VERSION,
    at: now,
    artistId: party.catalog.id,
    weekKey: party.weekKey,
    seed: party.matchSeed,
    moves: party.moves.map((entry) => move(entry.pick)),
    pending: party.reshuffles,
    ...(party.heard ? { heard: true } : {}),
    hand: party.hand,
    party: { names: party.players.map((player) => player.name) },
  };
}

const sameHand = (hand: string[], saved: SavedDraft) => !saved.hand || saved.hand.join() === hand.join();

function resumeSolo(saved: SavedDraft, catalog: ArtistCatalog, catalogs: ArtistCatalog[]): ResumedDraft | null {
  const solo = saved.solo!;
  let challenge: ResolvedArtistChallenge | null = null;
  if (solo.challenge) {
    const decoded = decodeArtistChallenge(solo.challenge, solo.by);
    const resolved = decoded.ok ? resolveArtistChallenge(decoded.value, catalogs) : null;
    if (!resolved?.ok) return null;
    challenge = resolved.value;
  }
  let match = challenge
    ? startChallengeMatch(challenge, saved.seed)
    : redealHand(matchForWeek(playableCatalog(catalog), solo.level, saved.weekKey, saved.seed));
  const redeal = (times: number) => {
    for (let i = 0; i < times; i += 1) {
      const next = reshuffle(match);
      if (next === match) return false;
      match = next;
    }
    return true;
  };
  for (const [songId, reshuffles, wildcard] of saved.moves) {
    if (!redeal(reshuffles)) return null;
    const options = { wildcard: wildcard === 1, byEar: wildcard === 2 };
    const next = challenge ? challengePick(match, challenge.picks, songId, options) : playerPick(match, songId, options);
    if (next === match) return null;
    match = next;
  }
  if (!isDraftDone(match) && !redeal(saved.pending)) return null;
  if (saved.heard && !isDraftDone(match)) match = closeEar(match);
  // The computer has to have made the picks the player saw.
  if (match.rival.map((pick) => pick.song.id).join() !== solo.rival.join() || !sameHand(match.hand, saved)) return null;
  if (solo.lead) match = chooseLeadSingle(match, solo.lead);
  return { kind: 'solo', match, challenge, daily: solo.daily ?? null };
}

function resumeParty(saved: SavedDraft, catalog: ArtistCatalog): ResumedDraft | null {
  const board = playableCatalog(catalog);
  let party = startParty(board, saved.party!.names, new Date(), saved.seed);
  party = { ...party, weekKey: saved.weekKey, market: dealMarket(board, saved.weekKey, saved.seed) };
  const redeal = (times: number) => {
    for (let i = 0; i < times; i += 1) {
      const next = partyReshuffle(party);
      if (next === party) return false;
      party = next;
    }
    return true;
  };
  for (const [songId, reshuffles, wildcard] of saved.moves) {
    party = openHand(party);
    if (!redeal(reshuffles)) return null;
    const next = partyPick(party, songId, { wildcard: wildcard === 1, byEar: wildcard === 2 });
    if (next === party) return null;
    party = next;
  }
  if (!isPartyDone(party) && saved.pending > 0) {
    party = openHand(party);
    if (!redeal(saved.pending)) return null;
    // Back to the hand-off screen, so the wrong person never sees the hand.
    party = { ...party, handoff: true };
  }
  if (saved.heard && !isPartyDone(party)) party = { ...party, heard: true };
  if (!isPartyDone(party) && !party.handoff) party = { ...party, handoff: true };
  return sameHand(party.hand, saved) ? { kind: 'party', party } : null;
}

/** Plays the saved moves again. Null when they no longer give the same draft. */
export function resumeDraft(saved: SavedDraft, catalogs: ArtistCatalog[]): ResumedDraft | null {
  const catalog = catalogs.find((entry) => entry.id === saved.artistId);
  if (!catalog) return null;
  try {
    return saved.party ? resumeParty(saved, catalog) : resumeSolo(saved, catalog, catalogs);
  } catch {
    return null;
  }
}

const isText = (value: unknown): value is string => typeof value === 'string' && value.length > 0 && value.length < 800;
const isCount = (value: unknown): value is number => typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 9;

/** Checks the shape of whatever is in storage before anything uses it. */
export function parseSavedDraft(raw: string | null, now: number): SavedDraft | null {
  if (!raw) return null;
  try {
    const data = JSON.parse(raw) as SavedDraft;
    if (!data || data.v !== VERSION || typeof data.at !== 'number' || now - data.at > MAX_AGE_MS) return null;
    if (![data.artistId, data.weekKey, data.seed].every(isText) || !Array.isArray(data.moves) || !isCount(data.pending)) return null;
    if (!data.moves.every((entry) => Array.isArray(entry) && isText(entry[0]) && isCount(entry[1]) && (entry[2] === 0 || entry[2] === 1 || entry[2] === 2))) return null;
    if (data.hand !== undefined && (!Array.isArray(data.hand) || !data.hand.every(isText))) return null;
    if (data.party) {
      if (!Array.isArray(data.party.names) || !data.party.names.every(isText) || data.moves.length > data.party.names.length * ARTIST_ROLES.length) return null;
      return data;
    }
    const solo = data.solo;
    if (!solo || !['easy', 'normal', 'hard'].includes(solo.level) || !Array.isArray(solo.rival) || !solo.rival.every(isText)) return null;
    return data.moves.length > ARTIST_ROLES.length ? null : data;
  } catch {
    return null;
  }
}

export function loadSavedDraft(): SavedDraft | null {
  try {
    return parseSavedDraft(localStorage.getItem(SAVED_DRAFT_KEY), Date.now());
  } catch {
    return null;
  }
}

/** Saves the draft, or forgets it when given null. */
export function storeDraft(draft: SavedDraft | null): void {
  try {
    if (draft) localStorage.setItem(SAVED_DRAFT_KEY, JSON.stringify(draft));
    else localStorage.removeItem(SAVED_DRAFT_KEY);
  } catch {
    // Storage full or blocked: the draft just isn't kept.
  }
}
