/**
 * Pass-the-phone mode: 2 to 4 people draft one artist's songs live on one
 * phone. Same rules as a computer match ($22, dealt hands, Reshuffle,
 * Wildcard), in snake order: 1 2 3, 3 2 1, 1 2 3 ... A song one player takes
 * is gone for everyone.
 *
 * Between two different players the game waits on a hand-off screen, so the
 * next player's hand only shows once they have the phone. Picks are public;
 * hands are private.
 *
 * The screens reuse the computer-match helpers through `partyView`, which
 * shows the current player's side of the match as an ordinary ArtistMatch.
 */
import { canStillFinish, dealHand, hasFreshHand } from './hand.ts';
import { dealMarket } from './market.ts';
import { dealHypeCards, hypeUnits, type HypeCard } from './hype.ts';
import { ARTIST_ROLES, RESHUFFLE_FEE } from './rules.ts';
import { bestLeadSingle, simulateArtistAlbum, type ArtistAlbumResult } from './scoring.ts';
import {
  budgetLeft,
  canTake,
  isDraftDone,
  playerMoney,
  roundsLeftAfter,
  weekKeyFor,
  type ArtistMatch,
  type PickOptions,
} from './session.ts';
import type { ArtistCatalog, ArtistPick } from './types.ts';

export const PARTY_MIN_PLAYERS = 2;
export const PARTY_MAX_PLAYERS = 4;
export const PARTY_NAME_MAX = 16;

export interface PartyPlayer {
  name: string;
  picks: ArtistPick[];
}

export interface PartyMove {
  player: number;
  pick: ArtistPick;
}

export interface PartyMatch {
  catalog: ArtistCatalog;
  weekKey: string;
  matchSeed: string;
  market: ReturnType<typeof dealMarket>;
  players: PartyPlayer[];
  /** 0 to 6: the slot being filled. 7 when the draft is over. */
  round: number;
  /** Position in this round's turn order. */
  turn: number;
  available: ArtistMatch['available'];
  /** The current player's dealt hand (song ids). */
  hand: string[];
  /** Reshuffles the current player paid for on this turn. */
  reshuffles: number;
  /** Every song dealt to the current player this turn, so a redeal shows new ones first. */
  dealt: string[];
  /** This turn's mystery song has been heard or let go. */
  heard?: boolean;
  /** Every pick so far, in order. */
  moves: PartyMove[];
  /** True while the phone should be passed: the next player hasn't opened their hand yet. */
  handoff: boolean;
}

export interface PartyStanding {
  player: number;
  name: string;
  result: ArtistAlbumResult;
  /** 1 for the top seller; players who sold exactly the same share a place. */
  place: number;
  /** The hype card this player flipped before release week. Already counted in result.units. */
  hype: HypeCard;
  /** What the album sold before its hype card. */
  beforeHype: number;
}

/** Cleans up typed names and fills blanks with "Player 1", "Player 2", ... Repeated names get a number. */
export function partyNames(names: string[]): string[] {
  const count = Math.min(PARTY_MAX_PLAYERS, Math.max(PARTY_MIN_PLAYERS, names.length));
  const cleaned: string[] = [];
  for (let index = 0; index < count; index += 1) {
    const typed = (names[index] ?? '').replace(/\s+/g, ' ').trim().slice(0, PARTY_NAME_MAX);
    let name = typed || `Player ${index + 1}`;
    let copy = 2;
    while (cleaned.some((taken) => taken.toLowerCase() === name.toLowerCase())) {
      name = `${typed || `Player ${index + 1}`} ${copy}`;
      copy += 1;
    }
    cleaned.push(name);
  }
  return cleaned;
}

/** Snake order: forward on even rounds, backward on odd ones. */
export function turnOrder(round: number, players: number): number[] {
  const forward = Array.from({ length: players }, (_, index) => index);
  return round % 2 === 0 ? forward : forward.reverse();
}

export const isPartyDone = (party: PartyMatch) => party.round >= ARTIST_ROLES.length;

/** Whose turn it is (an index into players), or -1 when the draft is over. */
export function currentPlayer(party: PartyMatch): number {
  if (isPartyDone(party)) return -1;
  return turnOrder(party.round, party.players.length)[party.turn];
}

/** The current player's side of the match, shaped like a computer match so the draft screen can show it. */
export function partyView(party: PartyMatch): ArtistMatch {
  const me = Math.max(0, currentPlayer(party));
  const next = nextPlayerAfter(party);
  return {
    catalog: party.catalog,
    cpu: { id: 'cpu-hitmaker', name: party.players[next >= 0 ? next : me].name, level: 'normal' },
    weekKey: party.weekKey,
    matchSeed: party.matchSeed,
    market: party.market,
    round: Math.min(party.round, ARTIST_ROLES.length - 1),
    available: party.available,
    player: party.players[me].picks,
    rival: [],
    rivalJustTook: [],
    leadSingleId: null,
    hand: party.hand,
    reshuffles: party.reshuffles,
    dealt: party.dealt,
    heard: party.heard,
    others: party.players.length - 1,
  };
}

/** Who picks after the current player, or -1 after the last pick. */
function nextPlayerAfter(party: PartyMatch): number {
  const { round, turn } = advance(party.round, party.turn, party.players.length);
  if (round >= ARTIST_ROLES.length) return -1;
  return turnOrder(round, party.players.length)[turn];
}

function advance(round: number, turn: number, players: number): { round: number; turn: number } {
  return turn + 1 < players ? { round, turn: turn + 1 } : { round: round + 1, turn: 0 };
}

function dealFor(party: PartyMatch, player: number, redeals: number, avoid: Set<string>) {
  return dealHand({
    available: party.available,
    role: ARTIST_ROLES[party.round].id,
    budgetLeft: budgetLeft(party.players[player].picks) - redeals * RESHUFFLE_FEE,
    roundsLeftAfterThis: roundsLeftAfter(party.round),
    seed: `${party.matchSeed}::party::${player}::${party.round}::${redeals}`,
    avoid,
    others: party.players.length - 1,
  });
}

function withFreshHand(party: PartyMatch): PartyMatch {
  if (isPartyDone(party)) return { ...party, hand: [], reshuffles: 0, dealt: [], heard: false, handoff: false };
  const hand = dealFor(party, currentPlayer(party), 0, new Set()).map((song) => song.id);
  return { ...party, hand, reshuffles: 0, dealt: hand, heard: false };
}

export function startParty(catalog: ArtistCatalog, names: string[], date: Date, matchSeed: string): PartyMatch {
  const weekKey = weekKeyFor(date);
  return withFreshHand({
    catalog,
    weekKey,
    matchSeed,
    market: dealMarket(catalog, weekKey, matchSeed),
    players: partyNames(names).map((name) => ({ name, picks: [] })),
    round: 0,
    turn: 0,
    available: [...catalog.songs],
    hand: [],
    reshuffles: 0,
    dealt: [],
    moves: [],
    handoff: true,
  });
}

/** A new draft with the same people and artist. Whoever picked last goes first this time. */
export function partyRematch(party: PartyMatch, date: Date, matchSeed: string): PartyMatch {
  const names = party.players.map((player) => player.name);
  const rotated = [...names.slice(-1), ...names.slice(0, -1)];
  return startParty(party.catalog, rotated, date, matchSeed);
}

/** The next player has the phone: show their hand. */
export function openHand(party: PartyMatch): PartyMatch {
  return party.handoff ? { ...party, handoff: false } : party;
}

/** The current player's mystery song has gone by: their hand shows. */
export const closePartyEar = (party: PartyMatch): PartyMatch => (party.heard || party.handoff ? party : { ...party, heard: true });

/** Picks taken by others since this player's last turn, oldest first. */
export function movesSinceLastTurn(party: PartyMatch, player = currentPlayer(party)): PartyMove[] {
  let last = -1;
  party.moves.forEach((move, index) => {
    if (move.player === player) last = index;
  });
  return party.moves.slice(last + 1);
}

export function canPartyReshuffle(party: PartyMatch): boolean {
  if (isPartyDone(party) || party.handoff) return false;
  const view = partyView(party);
  const seen = new Set(party.dealt);
  if (!hasFreshHand(party.available, seen, ARTIST_ROLES[party.round].id, playerMoney(view), roundsLeftAfter(party.round), RESHUFFLE_FEE, view.others)) return false;
  return canStillFinish(party.available, playerMoney(view), roundsLeftAfter(party.round), RESHUFFLE_FEE, view.others);
}

/** The current player pays RESHUFFLE_FEE for a new hand. */
export function partyReshuffle(party: PartyMatch): PartyMatch {
  if (!canPartyReshuffle(party)) return party;
  const redeals = party.reshuffles + 1;
  const hand = dealFor(party, currentPlayer(party), redeals, new Set(party.dealt)).map((song) => song.id);
  return { ...party, reshuffles: redeals, hand, dealt: [...party.dealt, ...hand] };
}

/** The current player takes a song from their hand, or anywhere on the board with the Wildcard. */
export function partyPick(party: PartyMatch, songId: string, options: PickOptions = {}): PartyMatch {
  if (isPartyDone(party) || party.handoff) return party;
  const view = partyView(party);
  if (isDraftDone(view) || !canTake(view, songId, options)) return party;
  const me = currentPlayer(party);
  const song = party.available.find((candidate) => candidate.id === songId)!;
  const pick: ArtistPick = {
    role: ARTIST_ROLES[party.round].id,
    song,
    ...(party.reshuffles ? { reshuffles: party.reshuffles } : {}),
    ...(options.wildcard ? { wildcard: true } : {}),
    ...(options.byEar ? { byEar: true } : {}),
  };
  const players = party.players.map((player, index) => (index === me ? { ...player, picks: [...player.picks, pick] } : player));
  const { round, turn } = advance(party.round, party.turn, party.players.length);
  const next: PartyMatch = {
    ...party,
    players,
    round,
    turn,
    available: party.available.filter((candidate) => candidate.id !== songId),
    moves: [...party.moves, { player: me, pick }],
  };
  const dealt = withFreshHand(next);
  // At the turn of a snake (1 2 3, 3 2 1) the same player goes twice: no need to pass the phone.
  return isPartyDone(dealt) ? dealt : { ...dealt, handoff: currentPlayer(dealt) !== me };
}

/**
 * Everyone's first week, best seller first. Each album's lead single is the
 * one that sells most for it, so nobody needs the phone again before results.
 */
export function finishParty(party: PartyMatch): PartyStanding[] | null {
  if (!isPartyDone(party) || party.players.some((player) => player.picks.length !== ARTIST_ROLES.length)) return null;
  const context = { catalog: party.catalog, weekKey: party.weekKey, matchSeed: party.matchSeed };
  const cards = partyHypeCards(party);
  const scored = party.players
    .map((player, index) => {
      const plain = simulateArtistAlbum(player.picks, bestLeadSingle(player.picks), context);
      const hype = cards[index];
      const swing = hypeUnits(plain.units, hype);
      const result = {
        ...plain,
        units: plain.units + swing,
        reasons: [...plain.reasons, { label: `Hype card: ${hype.name}`, units: swing }],
      };
      return { player: index, name: player.name, result, hype, beforeHype: plain.units };
    })
    .sort((a, b) => b.result.units - a.result.units || a.player - b.player);
  return scored.map((entry) => ({
    ...entry,
    place: 1 + scored.filter((other) => other.result.units > entry.result.units).length,
  }));
}

/** The hype card each player flips before release week, in seat order. */
export const partyHypeCards = (party: PartyMatch): HypeCard[] => dealHypeCards(party.matchSeed, party.players.length);

/** "Maya wins", "Maya and Sam tie for first". */
export function partyHeadline(standings: PartyStanding[]): string {
  const winners = standings.filter((entry) => entry.place === 1).map((entry) => entry.name);
  if (winners.length === standings.length) return winners.length === 2 ? 'Dead heat' : 'Everyone ties';
  if (winners.length === 1) return `${winners[0]} wins`;
  return `${winners.slice(0, -1).join(', ')} and ${winners[winners.length - 1]} tie for first`;
}
