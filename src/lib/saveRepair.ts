import type { DraftedTrack, Song } from '../types/draft.ts';

type Save = Record<string, unknown>;

const isObject = (value: unknown): value is Save => typeof value === 'object' && value !== null && !Array.isArray(value);

function isSong(value: unknown): value is Song {
  return isObject(value) && typeof value.id === 'string' && typeof value.title === 'string' && typeof value.artist === 'string' && Array.isArray(value.slots);
}

function isTrack(value: unknown): value is DraftedTrack {
  return isObject(value) && isSong(value.song) && isObject(value.slot);
}

const isRound = (value: unknown) =>
  isObject(value) && typeof value.roundIndex === 'number' && Array.isArray(value.pools) && value.pools.every((pool) => Array.isArray(pool) && pool.length > 0 && pool.every(isSong));

const CHECKS: Record<string, (value: unknown) => boolean> = {
  gameMode: (v) => v === 'draft' || v === 'ep' || v === 'album' || v === 'budget',
  difficulty: (v) => v === 'standard' || v === 'veteran' || v === 'hardcore',
  draftSeed: (v) => v === null || typeof v === 'string',
  playerAlias: (v) => typeof v === 'string',
  currentRoundIndex: (v) => Number.isInteger(v) && (v as number) >= 0,
  draftedTracks: (v) => Array.isArray(v) && v.every(isTrack),
  opponentDraftedTracks: (v) => Array.isArray(v) && v.every(isTrack),
  rerollTokens: Number.isInteger,
  rerollCount: Number.isInteger,
  eraSequence: Array.isArray,
  candidateHistory: (v) => Array.isArray(v) && v.every(isRound),
  selectedEra: (v) => typeof v === 'string',
  recentlyShownSongIds: Array.isArray,
  recentlyShownArtists: Array.isArray,
  soloDraftNonce: Number.isFinite,
  monopolyReport: isObject,
  energyMetrics: isObject,
  evaluationResult: (v) => v === null || (isObject(v) && isObject(v.subScores)),
  opponentEvaluationResult: (v) => v === null || (isObject(v) && isObject(v.subScores)),
  audioEnabled: (v) => typeof v === 'boolean',
  audioSourcePreference: (v) => typeof v === 'string',
  pastDrafts: (v) => Array.isArray(v) && v.every(isObject),
  leaderboard: (v) => Array.isArray(v) && v.every(isObject),
  versusMatchup: (v) => v === null || isObject(v),
  lastOpponentReveal: (v) => v === null || isObject(v),
  sessionId: (v) => v === null || typeof v === 'string',
  challengeTheme: (v) => typeof v === 'string',
  budgetRemaining: Number.isFinite,
  dailyStreak: (v) => Number.isInteger(v) && (v as number) >= 0,
  lastDailyCompletedDate: (v) => v === null || typeof v === 'string',
  rivalId: (v) => typeof v === 'string',
  ruleCardIds: Array.isArray,
  mysteryRoundIndex: (v) => v === null || Number.isInteger(v),
  rivalPrePick: (v) => v === null || isSong(v),
  releaseSeed: (v) => typeof v === 'string' && v.length > 0,
  surprise: (v) => v === null || (isObject(v) && Number.isInteger(v.round) && isSong(v.song)),
};

/** What a draft in progress is made of. If one part is damaged the draft restarts, but history and streak stay. */
const DRAFT_PARTS = ['gameMode', 'currentRoundIndex', 'draftedTracks', 'opponentDraftedTracks', 'eraSequence', 'candidateHistory', 'monopolyReport', 'energyMetrics', 'evaluationResult', 'budgetRemaining', 'releaseSeed'];
const DRAFT_KEYS = [...DRAFT_PARTS, 'draftSeed', 'opponentEvaluationResult', 'versusMatchup', 'lastOpponentReveal', 'sessionId', 'rerollTokens', 'rerollCount', 'rivalPrePick', 'mysteryRoundIndex', 'ruleCardIds', 'surprise'];

/**
 * Only the parts of a saved game that are what they claim to be. A half-written
 * or outdated save then costs a draft at most, instead of a page that won't open.
 */
export function repairSave(saved: unknown): Save {
  if (!isObject(saved)) return {};
  const good: Save = {};
  for (const [key, value] of Object.entries(saved)) {
    const check = CHECKS[key];
    if (check && value !== undefined && check(value)) good[key] = value;
  }
  const brokenDraft = DRAFT_PARTS.some((key) => key in saved && !(key in good))
    || (good.draftedTracks as unknown[] | undefined)?.length !== (good.currentRoundIndex as number | undefined);
  if (brokenDraft) for (const key of DRAFT_KEYS) delete good[key];
  return good;
}
