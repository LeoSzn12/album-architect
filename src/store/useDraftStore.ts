import { create } from 'zustand';
import { canPersistGame } from '@/lib/cloudPersistence';
import { persist } from 'zustand/middleware';
import { batchedLocalStorage } from '@/lib/batchedStorage';
import {
  GameMode,
  DraftSlot,
  Song,
  DraftedTrack,
  MonopolyReport,
  EnergyMetrics,
  EvaluationResult,
  AudioSourcePreference,
  EraFilter,
  DifficultyTier,
  PastDraft,
  LeaderboardEntry,
  VersusMatchup,
  CandidateRound,
  OpponentReveal,
  SlotId,
  ChallengeTheme,
  SynergyBadge,
  CrowdHypeResult,
} from '@/types/draft';
import { DRAFT_SLOTS, EP_SLOTS, ALBUM_SLOTS, BUDGET_SLOTS } from '@/data/slots';
import { getOptionsForSlot } from '@/data/songs';
import { generateFallbackEvaluation } from '@/lib/fallbackEvaluator';
import { generateEraSequence } from '@/lib/eraSequence';
import { computeMonopolyReport, computeEnergyMetrics } from '@/lib/draftMetrics';
import { reorderTracklist } from '@/lib/tracklistOrder';
import {
  INITIAL_BUDGET,
  budgetCap,
  calculateRemainingBudget,
  getSongBudgetPrice,
  computeBudgetReport,
} from '@/lib/budgetEngine';
import { getDailySeed, getDailyTheme, calculateDailyStreak, dailySeedDate } from '@/lib/dailyDrop';
import { detectSynergies, computeCrowdHype } from '@/lib/synergyEngine';
import { dealRival, isRivalFirstRound, isRivalId, rivalPick, RIVALS, type RivalId } from '@/lib/firstWeek/rivals';
import { SONG_CLIPS } from '@/lib/realMedia';
import { loadName, saveName } from '@/lib/biddingWar/player';
import { setSound, soundOn } from '@/lib/soundSetting';
import { dealRuleCards, isRuleCardId, pickMysteryRound, type RuleCardId } from '@/lib/firstWeek/ruleCards';
import { relabelSlotsForCategory } from '@/lib/firstWeek/categories';
import { nextDraftSeed } from '@/lib/soloSeed';
import { drawSurpriseSong } from '@/lib/surpriseSong';
import { repairSave } from '@/lib/saveRepair';

let sessionRequestCounter = 0;
let sessionWriteQueue = Promise.resolve();

function enqueueSessionWrite(work: () => Promise<void>) {
  sessionWriteQueue = sessionWriteQueue.then(work, work);
  return sessionWriteQueue;
}

async function createGameSession(input: { mode: GameMode; trackCount: number; creatorAlias: string; seed: string | null }) {
  if (!await canPersistGame(input.mode)) return null;
  const response = await fetch('/api/sessions', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });
  if (!response.ok) return null;
  const body = await response.json().catch(() => null) as { session?: { id?: string } } | null;
  return typeof body?.session?.id === 'string' ? body.session.id : null;
}

async function saveGameSessionPick(sessionId: string, track: DraftedTrack) {
  const response = await fetch(`/api/sessions/${encodeURIComponent(sessionId)}/picks`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ position: track.roundDrafted, slotId: track.slot.id, song: track.song, selectionSource: 'recommendation' }),
  });
  if (!response.ok) throw new Error(`pick persistence returned ${response.status}`);
}

/**
 * Current persisted-state schema version. Bump on any breaking shape change.
 *   v1 → v2: added rerollCount; removed slots & currentOptions from partialize.
 *   v2 → v3: added eraSequence, candidateHistory; replaced subScores shape
 *             (pacing/synergy/cohesion/starPower → slotFit/albumFlow/cohesion/impact).
 *   v3 → v4: added explicit Draft opponent state and transparent scorecard fields.
 *   v4 → v5: added session persistence boundary.
 *   v5 → v6: added challengeTheme, budgetRemaining, dailyStreak, activeSynergies, crowdHype.
 *   v6 → v7: First Week: rival, rule cards, mystery round, rival pre-pick, release seed.
 */
const PERSIST_VERSION = 7;

/**
 * In Draft mode the rival takes one song before the player on every second
 * round. Returns the pool the player sees and the song the rival took.
 */
function applyRivalFirst(
  gameMode: GameMode,
  rivalId: RivalId,
  roundIndex: number,
  slot: DraftSlot | undefined,
  options: Song[],
  rivalTracks: DraftedTrack[],
): { options: Song[]; prePick: Song | null } {
  if (gameMode !== 'draft' || !slot || !isRivalFirstRound(roundIndex) || options.length < 2) {
    return { options, prePick: null };
  }
  const prePick = rivalPick(rivalId, options, slot, rivalTracks);
  return prePick ? { options: options.filter((song) => song.id !== prePick.id), prePick } : { options, prePick: null };
}

interface DraftStoreState {
  gameMode: GameMode;
  difficulty: DifficultyTier;
  draftSeed: string | null;
  playerAlias: string;
  slots: DraftSlot[];
  currentRoundIndex: number;
  draftedTracks: DraftedTrack[];
  currentOptions: Song[];
  rerollTokens: number;
  rerollCount: number;
  eraSequence: EraFilter[];
  candidateHistory: CandidateRound[];
  selectedEra: EraFilter;
  recentlyShownSongIds: string[];
  recentlyShownArtists: string[];
  soloDraftNonce: number;
  monopolyReport: MonopolyReport;
  energyMetrics: EnergyMetrics;
  evaluationResult: EvaluationResult | null;
  opponentEvaluationResult: EvaluationResult | null;
  isEvaluating: boolean;
  audioEnabled: boolean;
  activePlayingSongId: string | null;
  selectedRealSong: Song | null;
  audioSourcePreference: AudioSourcePreference;
  isPlayerModalOpen: boolean;
  pastDrafts: PastDraft[];
  leaderboard: LeaderboardEntry[];
  versusMatchup: VersusMatchup | null;
  opponentDraftedTracks: DraftedTrack[];
  lastOpponentReveal: OpponentReveal | null;
  sessionId: string | null;
  challengeTheme: ChallengeTheme;
  budgetRemaining: number;
  dailyStreak: number;
  lastDailyCompletedDate: string | null;
  activeSynergies: SynergyBadge[];
  crowdHype: CrowdHypeResult;
  rivalId: RivalId;
  ruleCardIds: RuleCardId[];
  mysteryRoundIndex: number | null;
  rivalPrePick: Song | null;
  releaseSeed: string;
  /** The one surprise song of this draft and the round it's for, once drawn. */
  surprise: { round: number; song: Song } | null;

  // Actions
  setGameMode: (mode: GameMode) => void;
  setDifficulty: (diff: DifficultyTier) => void;
  setDraftSeed: (seed: string | null) => void;
  setPlayerAlias: (alias: string) => void;
  setSelectedEra: (era: EraFilter) => void;
  setChallengeTheme: (theme: ChallengeTheme) => void;
  startDailyDrop: () => void;
  fetchOptions: (slotId: SlotId, era: EraFilter, seed: string | null, rerollIndex?: number, avoidSongIds?: string[]) => Song[];
  startNewDraft: (
    mode?: GameMode,
    era?: EraFilter,
    diff?: DifficultyTier,
    seed?: string | null,
    theme?: ChallengeTheme
  ) => void;
  draftSong: (song: Song, isWildcard?: boolean) => void;
  undoLastPick: () => boolean;
  useRerollToken: () => boolean;
  /** One surprise song per draft that suits this round, or null when there is none. */
  drawSurprise: () => Song | null;
  toggleAudio: () => void;
  setActivePlayingSongId: (id: string | null) => void;
  setAudioSourcePreference: (pref: AudioSourcePreference) => void;
  openRealSongPlayer: (song: Song) => void;
  closeRealSongPlayer: () => void;
  closeMusicPlayer: () => void;
  playNextDraftedTrack: () => void;
  playPrevDraftedTrack: () => void;
  evaluateDraft: () => Promise<EvaluationResult>;
  clearHistory: () => void;
  addLeaderboardEntry: (entry: LeaderboardEntry) => void;
  clearLeaderboard: () => void;
  setVersusMatchup: (matchup: VersusMatchup | null) => void;
  reorderDraftedTracks: (fromIndex: number, toIndex: number) => void;
  resumePersistedSession: () => Promise<void>;
}

const EMPTY_MONOPOLY: MonopolyReport = {
  artistCounts: {},
  penalizedArtists: [],
  totalPenaltyDeduction: 0,
  hasViolation: false,
};

const EMPTY_ENERGY: EnergyMetrics = {
  curve: [],
  avgEnergy: 0,
  fatigueScore: 0,
  status: 'Optimal Pacing',
  bpmTransitions: [],
};

export const useDraftStore = create<DraftStoreState>()(
  persist(
    (set, get) => ({
      gameMode: 'draft',
      difficulty: 'standard',
      draftSeed: null,
      playerAlias: 'Executive Architect',
      slots: DRAFT_SLOTS,
      currentRoundIndex: 0,
      draftedTracks: [],
      currentOptions: getOptionsForSlot(DRAFT_SLOTS[0].id, 5, DRAFT_SLOTS[0].defaultEra, null),
      rerollTokens: 2,
      rerollCount: 0,
      eraSequence: generateEraSequence(DRAFT_SLOTS, null),
      candidateHistory: [],
      selectedEra: 'all',
      recentlyShownSongIds: [],
      recentlyShownArtists: [],
      soloDraftNonce: 0,
      monopolyReport: EMPTY_MONOPOLY,
      energyMetrics: EMPTY_ENERGY,
      evaluationResult: null,
      opponentEvaluationResult: null,
      isEvaluating: false,
      audioEnabled: true,
      activePlayingSongId: null,
      selectedRealSong: null,
      audioSourcePreference: 'apple',
      isPlayerModalOpen: false,
      pastDrafts: [],
      leaderboard: [],
      versusMatchup: null,
      opponentDraftedTracks: [],
      lastOpponentReveal: null,
      sessionId: null,
      challengeTheme: 'standard',
      budgetRemaining: INITIAL_BUDGET,
      dailyStreak: 0,
      lastDailyCompletedDate: null,
      activeSynergies: [],
      crowdHype: {
        score: 65,
        status: 'AWAITING FIRST DROP 🚀',
        reactionQuote: 'Passengers waiting to see who gets the aux cord...',
      },
      rivalId: 'hitmaker',
      ruleCardIds: [],
      mysteryRoundIndex: null,
      rivalPrePick: null,
      releaseSeed: 'FIRST-WEEK',
      surprise: null,

      fetchOptions: (slotId: SlotId, era: EraFilter, seed: string | null, rerollIndex: number = 0, avoidSongIds: string[] = []) => {
        const { draftedTracks, recentlyShownSongIds, recentlyShownArtists, soloDraftNonce, challengeTheme, budgetRemaining, gameMode } = get();
        // Songs on either album are taken; only the player's artists count toward their own repeats.
        const draftedSongIds = [...draftedTracks, ...get().opponentDraftedTracks].map((d) => d.song.id);
        const draftedArtists = draftedTracks.map((d) => d.song.artist);

        const options = getOptionsForSlot(slotId, 5, era, seed, {
          rerollIndex: seed ? rerollIndex : rerollIndex + soloDraftNonce * 10,
          draftedSongIds,
          draftedArtists,
          recentlyShownSongIds,
          recentlyShownArtists,
          theme: challengeTheme,
          budgetRemaining: gameMode === 'budget' ? budgetCap(budgetRemaining, get().slots.length - draftedTracks.length - 1) : undefined,
          avoidSongIds,
        });

        if (seed === null) {
          const shownIds = options.map((s) => s.id);
          const shownArtists = options.map((s) => s.artist);
          const prevIds = get().recentlyShownSongIds || [];
          const prevArtists = get().recentlyShownArtists || [];

          const updatedIds = Array.from(new Set([...shownIds, ...prevIds])).slice(0, 80);
          const updatedArtists = Array.from(new Set([...shownArtists, ...prevArtists])).slice(0, 40);

          set({
            recentlyShownSongIds: updatedIds,
            recentlyShownArtists: updatedArtists,
          });
        }

        return options;
      },

      setGameMode: (mode: GameMode) => {
        get().startNewDraft(mode);
      },

      setDifficulty: (diff: DifficultyTier) => {
        get().startNewDraft(undefined, undefined, diff);
      },

      setDraftSeed: (seed: string | null) => {
        get().startNewDraft(undefined, undefined, undefined, seed);
      },

      setPlayerAlias: (alias: string) => {
        saveName(alias);
        set({ playerAlias: alias.trim() || 'Executive Architect' });
      },

      setSelectedEra: (era: EraFilter) => {
        set({ selectedEra: era });
      },

      setChallengeTheme: (theme: ChallengeTheme) => {
        set({ challengeTheme: theme });
        get().startNewDraft(undefined, undefined, undefined, undefined, theme);
      },

      startDailyDrop: () => {
        const todaySeed = getDailySeed();
        const dailyInfo = getDailyTheme();
        get().startNewDraft('draft', 'all', 'standard', todaySeed, dailyInfo.theme);
      },

      startNewDraft: (
        mode?: GameMode,
        era?: EraFilter,
        diff?: DifficultyTier,
        seed?: string | null,
        theme?: ChallengeTheme
      ) => {
        const sessionRequestId = ++sessionRequestCounter;
        const newMode = mode ?? get().gameMode;
        const newEra  = era  ?? get().selectedEra;
        const newDiff = diff ?? get().difficulty;
        // A new draft replays a song pool only when a seed is passed in;
        // otherwise it's a fresh solo pool (see nextDraftSeed).
        const { seed: newSeed, isSolo } = nextDraftSeed(seed);
        const newTheme = theme ?? (newSeed && newSeed.startsWith('DAILY-') ? getDailyTheme(dailySeedDate(newSeed) ?? undefined).theme : get().challengeTheme);
        const slots   = relabelSlotsForCategory(
          newMode === 'draft' ? DRAFT_SLOTS : newMode === 'ep' ? EP_SLOTS : newMode === 'budget' ? BUDGET_SLOTS : ALBUM_SLOTS,
          newTheme,
        );

        let tokens = newMode === 'album' ? 3 : 2;
        if (newDiff === 'veteran' || newDiff === 'hardcore') tokens = 1;

        const nextNonce = isSolo ? get().soloDraftNonce + 1 : get().soloDraftNonce;
        if (isSolo) {
          set({ soloDraftNonce: nextNonce });
        }

        const eraSequence = generateEraSequence(slots, newSeed);
        const slot0Era    = eraSequence[0];
        const releaseSeed = newSeed;
        const rivalId     = dealRival(releaseSeed);
        const ruleCardIds = dealRuleCards(releaseSeed);
        const mysteryRoundIndex = pickMysteryRound(releaseSeed, ruleCardIds, slots.length);
        // Set mode & theme before fetching the first pool
        // Clear both albums first: last draft's rival picks must not shrink this pool,
        // or a shared seed would show a friend different songs.
        set({ gameMode: newMode, slots, challengeTheme: newTheme, budgetRemaining: INITIAL_BUDGET, draftedTracks: [], opponentDraftedTracks: [] });
        const initialOptions = get().fetchOptions(slots[0].id, slot0Era, newSeed, 0);

        const initialHistory: CandidateRound[] = [{
          roundIndex: 0,
          slotId: slots[0].id,
          assignedEra: slot0Era,
          pools: [initialOptions],
        }];

        set({
          gameMode: newMode,
          difficulty: newDiff,
          selectedEra: newEra,
          draftSeed: newSeed,
          challengeTheme: newTheme,
          budgetRemaining: INITIAL_BUDGET,
          slots,
          currentRoundIndex: 0,
          draftedTracks: [],
          currentOptions: initialOptions,
          rerollTokens: tokens,
          rerollCount: 0,
          eraSequence,
          candidateHistory: initialHistory,
          monopolyReport: EMPTY_MONOPOLY,
          energyMetrics: EMPTY_ENERGY,
          activeSynergies: [],
          crowdHype: {
            score: 65,
            status: 'AWAITING FIRST DROP 🚀',
            reactionQuote: 'Passengers waiting to see who gets the aux cord...',
          },
          evaluationResult: null,
          opponentEvaluationResult: null,
          isEvaluating: false,
          activePlayingSongId: null,
          selectedRealSong: null,
          isPlayerModalOpen: false,
          opponentDraftedTracks: [],
          lastOpponentReveal: null,
          sessionId: null,
          rivalId,
          ruleCardIds,
          mysteryRoundIndex,
          rivalPrePick: null,
          releaseSeed,
          surprise: null,
        });

        void createGameSession({
          mode: newMode,
          trackCount: slots.length,
          creatorAlias: get().playerAlias,
          seed: newSeed,
        }).then(async (sessionId) => {
          if (!sessionId || sessionRequestId !== sessionRequestCounter) return;
          set({ sessionId });
          for (const track of get().draftedTracks) await saveGameSessionPick(sessionId, track);
        }).catch((error) => console.warn('Session persistence unavailable:', error));
      },

      draftSong: (song: Song, isWildcard = false) => {
        const {
          slots, currentRoundIndex, draftedTracks,
          eraSequence, draftSeed, candidateHistory,
          gameMode,
        } = get();
        if (currentRoundIndex >= slots.length) return;
        // However the pick was made (card, compare, surprise), it can't be a taken song or break the budget.
        if ([...draftedTracks, ...get().opponentDraftedTracks].some((track) => track.song.id === song.id)) return;
        if (gameMode === 'budget' && getSongBudgetPrice(song) > budgetCap(get().budgetRemaining, slots.length - currentRoundIndex - 1)) return;

        const currentSlot   = slots[currentRoundIndex];
        const { rivalId, rivalPrePick } = get();
        const opponentSong = gameMode === 'draft'
          ? rivalPrePick ?? rivalPick(
              rivalId,
              get().currentOptions.filter((candidate) => candidate.id !== song.id),
              currentSlot,
              get().opponentDraftedTracks,
            )
          : null;
        const newDraftedTrack: DraftedTrack = {
          slot: currentSlot,
          song,
          roundDrafted: currentRoundIndex + 1,
          isWildcard,
        };

        const updatedDrafted   = [...draftedTracks, newDraftedTrack];
        const nextRoundIndex   = currentRoundIndex + 1;
        const monopolyReport   = computeMonopolyReport(updatedDrafted);
        const energyMetrics    = computeEnergyMetrics(updatedDrafted);
        const updatedBudget    = gameMode === 'budget' ? calculateRemainingBudget(updatedDrafted) : INITIAL_BUDGET;
        const activeSynergies  = detectSynergies(updatedDrafted);
        const crowdHype        = computeCrowdHype(updatedDrafted, activeSynergies);

        let nextOptions: Song[] = [];
        let updatedHistory      = candidateHistory;
        const opponentTracks = opponentSong
          ? [...get().opponentDraftedTracks, { slot: currentSlot, song: opponentSong, roundDrafted: currentRoundIndex + 1, isWildcard: false }]
          : get().opponentDraftedTracks;

        // Update picks, budget and synergies before the next fetchOptions, so taken songs aren't offered again
        set({ budgetRemaining: updatedBudget, activeSynergies, crowdHype, draftedTracks: updatedDrafted, opponentDraftedTracks: opponentTracks });

        let nextPrePick: Song | null = null;
        if (nextRoundIndex < slots.length) {
          const nextSlot  = slots[nextRoundIndex];
          const nextEra   = eraSequence[nextRoundIndex] ?? 'all';
          const rivalFirst = applyRivalFirst(gameMode, get().rivalId, nextRoundIndex, nextSlot, get().fetchOptions(nextSlot.id, nextEra, draftSeed, 0), opponentTracks);
          nextOptions     = rivalFirst.options;
          nextPrePick     = rivalFirst.prePick;

          // Record the initial pool for the next round
          updatedHistory = [
            ...candidateHistory,
            {
              roundIndex: nextRoundIndex,
              slotId: nextSlot.id,
              assignedEra: nextEra,
              pools: [nextOptions],
            },
          ];
        }

        set({
          currentRoundIndex: nextRoundIndex,
          draftedTracks: updatedDrafted,
          currentOptions: nextOptions,
          budgetRemaining: updatedBudget,
          activeSynergies,
          crowdHype,
          monopolyReport,
          energyMetrics,
          candidateHistory: updatedHistory,
          opponentDraftedTracks: opponentTracks,
          rivalPrePick: nextPrePick,
          lastOpponentReveal: opponentSong && !rivalPrePick
            ? { slot: currentSlot, song: opponentSong, reason: RIVALS[rivalId]?.pickReason(opponentSong) ?? 'Your rival picked from the same pool.', roundIndex: currentRoundIndex }
            : null,
        });

        const sessionId = get().sessionId;
        if (sessionId) void enqueueSessionWrite(() => saveGameSessionPick(sessionId, newDraftedTrack)).catch((error) => console.warn('Pick persistence unavailable:', error));
      },

      undoLastPick: () => {
        const { draftedTracks, slots, eraSequence, draftSeed, candidateHistory, gameMode } = get();
        if (draftedTracks.length === 0) return false;

        const updatedDrafted  = draftedTracks.slice(0, -1);
        const prevRoundIndex  = updatedDrafted.length;
        const prevSlot        = slots[prevRoundIndex];
        const prevEra         = eraSequence[prevRoundIndex] ?? 'all';
        const restoredBudget  = gameMode === 'budget' ? calculateRemainingBudget(updatedDrafted) : INITIAL_BUDGET;
        const activeSynergies = detectSynergies(updatedDrafted);
        const crowdHype       = computeCrowdHype(updatedDrafted, activeSynergies);

        const opponentTracks = get().opponentDraftedTracks;
        const restoredOpponentTracks = opponentTracks.slice(0, prevRoundIndex);
        set({ budgetRemaining: restoredBudget, activeSynergies, crowdHype, draftedTracks: updatedDrafted, opponentDraftedTracks: restoredOpponentTracks });

        // Bring back the exact pool the player saw. The rival's pick that round is returned to them as the pre-pick.
        const savedRound = candidateHistory.find((round) => round.roundIndex === prevRoundIndex);
        const savedPool = savedRound?.pools[savedRound.pools.length - 1];
        const restoredRound = savedPool && savedPool.length > 0
          ? {
              options: savedPool,
              prePick: gameMode === 'draft' && isRivalFirstRound(prevRoundIndex) ? opponentTracks[prevRoundIndex]?.song ?? null : null,
            }
          : applyRivalFirst(gameMode, get().rivalId, prevRoundIndex, prevSlot, get().fetchOptions(prevSlot.id, prevEra, draftSeed, 0), restoredOpponentTracks);
        const restoredOptions = restoredRound.options;

        const monopolyReport  = computeMonopolyReport(updatedDrafted);
        const energyMetrics   = computeEnergyMetrics(updatedDrafted);

        // Remove the later rounds' history entries on undo
        const trimmedHistory  = candidateHistory.filter((round) => round.roundIndex <= prevRoundIndex);

        set({
          currentRoundIndex: prevRoundIndex,
          draftedTracks: updatedDrafted,
          currentOptions: restoredOptions,
          budgetRemaining: restoredBudget,
          activeSynergies,
          crowdHype,
          monopolyReport,
          energyMetrics,
          evaluationResult: null,
          opponentEvaluationResult: null,
          candidateHistory: trimmedHistory,
          opponentDraftedTracks: restoredOpponentTracks,
          rivalPrePick: restoredRound.prePick,
          lastOpponentReveal: null,
        });

        return true;
      },

      useRerollToken: () => {
        const {
          rerollTokens, slots, currentRoundIndex, eraSequence,
          draftSeed, rerollCount, candidateHistory,
        } = get();
        if (rerollTokens <= 0 || currentRoundIndex >= slots.length) return false;

        const currentSlot = slots[currentRoundIndex];
        const currentEra  = eraSequence[currentRoundIndex] ?? 'all';

        const prePick = get().rivalPrePick;
        const freshOptions = get().fetchOptions(currentSlot.id, currentEra, draftSeed, rerollCount + 1, get().currentOptions.map((song) => song.id))
          .filter((song) => song.id !== prePick?.id);

        // Append the rerolled pool to the current round's history
        const updatedHistory = candidateHistory.map((round, idx) =>
          idx === currentRoundIndex
            ? { ...round, pools: [...round.pools, freshOptions] }
            : round
        );

        set({
          rerollTokens: rerollTokens - 1,
          rerollCount: rerollCount + 1,
          currentOptions: freshOptions,
          candidateHistory: updatedHistory,
        });
        return true;
      },

      drawSurprise: () => {
        const { surprise, slots, currentRoundIndex, draftedTracks, opponentDraftedTracks, currentOptions, rivalPrePick, challengeTheme, releaseSeed, gameMode, budgetRemaining } = get();
        const slot = slots[currentRoundIndex];
        if (surprise?.round === currentRoundIndex) return surprise.song;
        if (surprise || !slot) return null;
        const song = drawSurpriseSong({
          slotId: slot.id,
          theme: challengeTheme,
          seed: `${releaseSeed}::surprise::${currentRoundIndex}`,
          takenSongIds: [...draftedTracks, ...opponentDraftedTracks].map((track) => track.song.id).concat(currentOptions.map((option) => option.id), rivalPrePick ? [rivalPrePick.id] : []),
          draftedArtists: draftedTracks.map((track) => track.song.artist),
          maxPrice: gameMode === 'budget' ? budgetCap(budgetRemaining, slots.length - currentRoundIndex - 1) : undefined,
        });
        if (song) set({ surprise: { round: currentRoundIndex, song } });
        return song;
      },

      toggleAudio: () => {
        const audioEnabled = !get().audioEnabled;
        setSound(audioEnabled);
        set({ audioEnabled });
      },

      setActivePlayingSongId: (id: string | null) => {
        set({ activePlayingSongId: id });
      },

      setAudioSourcePreference: (pref: AudioSourcePreference) => {
        set({ audioSourcePreference: pref });
      },

      openRealSongPlayer: (song: Song) => {
        set({ selectedRealSong: song, isPlayerModalOpen: true });
      },

      closeRealSongPlayer: () => {
        // Closes the full modal but leaves the dock visible
        set({ isPlayerModalOpen: false });
      },

      closeMusicPlayer: () => {
        // Fully dismisses the dock and clears the song selection
        set({ selectedRealSong: null, isPlayerModalOpen: false });
      },

      playNextDraftedTrack: () => {
        const { selectedRealSong, draftedTracks } = get();
        if (!selectedRealSong || draftedTracks.length === 0) return;
        const currentIndex = draftedTracks.findIndex((t) => t.song.id === selectedRealSong.id);
        if (currentIndex >= 0 && currentIndex < draftedTracks.length - 1) {
          set({ selectedRealSong: draftedTracks[currentIndex + 1].song });
        } else if (currentIndex === -1) {
          set({ selectedRealSong: draftedTracks[0].song });
        }
      },

      playPrevDraftedTrack: () => {
        const { selectedRealSong, draftedTracks } = get();
        if (!selectedRealSong || draftedTracks.length === 0) return;
        const currentIndex = draftedTracks.findIndex((t) => t.song.id === selectedRealSong.id);
        if (currentIndex > 0) {
          set({ selectedRealSong: draftedTracks[currentIndex - 1].song });
        }
      },

      evaluateDraft: async (): Promise<EvaluationResult> => {
        set({ isEvaluating: true });
        const {
          draftedTracks: draftedTracksSnapshot,
          monopolyReport,
          energyMetrics,
          gameMode,
          difficulty,
          draftSeed,
          playerAlias,
          selectedEra,
          eraSequence,
          slots,
        } = get();
        const opponentTracksSnapshot = get().opponentDraftedTracks;

        // Snapshot draftedTracks BEFORE the await so we can detect if the user
        // starts a new draft while the request is in flight. Fixes audit M4.
        let result: EvaluationResult;
        try {
          // The GitHub Pages build has no server: score on the device right away.
          if (process.env.NEXT_PUBLIC_STATIC_SITE === '1') throw new Error('static site: local scoring');
          const response = await fetch('/api/critic-evaluate', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              gameMode,
              draftedTracks: draftedTracksSnapshot,
              monopolyReport,
              energyMetrics,
              candidateHistory: get().candidateHistory, // for server-side optimizer
              eraSequence,
              selectedEra,
            }),
          });

          if (!response.ok) {
            throw new Error(`Evaluation failed with status ${response.status}`);
          }

          const parsed = (await response.json()) as EvaluationResult;
          // Preserve the source returned by the API; do NOT force 'gemini'.
          result = parsed;
        } catch (err) {
          if (process.env.NEXT_PUBLIC_STATIC_SITE !== '1') console.warn('API Evaluation error, falling back to local evaluation:', err);
          result = generateFallbackEvaluation(
            gameMode,
            draftedTracksSnapshot,
            monopolyReport,
            energyMetrics,
            selectedEra
          );
        }

        // Race guard: if draftedTracks changed during the await, drop stale result. Audit M4.
        if (get().draftedTracks !== draftedTracksSnapshot) {
          set({ isEvaluating: false });
          return result;
        }

        // Augment evaluation with budget, synergies, crowd hype, and theme metadata
        if (gameMode === 'budget') {
          result.budgetReport = computeBudgetReport(draftedTracksSnapshot, result.rawScore);
        }
        result.activeTheme = get().challengeTheme;
        result.achievedSynergies = detectSynergies(draftedTracksSnapshot);
        result.crowdHype = computeCrowdHype(draftedTracksSnapshot, result.achievedSynergies);

        // Daily Drop Streak tracking
        // A drop started before midnight still counts for its own day.
        const yesterday = new Date();
        yesterday.setDate(yesterday.getDate() - 1);
        const dropSeed = draftSeed ?? '';
        const isDailyDrop = dropSeed === getDailySeed() || dropSeed === getDailySeed(yesterday);
        let newDailyStreak = get().dailyStreak;
        let newLastDailyDate = get().lastDailyCompletedDate;

        if (isDailyDrop) {
          const streakRes = calculateDailyStreak(get().lastDailyCompletedDate, get().dailyStreak, dropSeed);
          newDailyStreak = streakRes.newStreak;
          newLastDailyDate = newLastDailyDate && newLastDailyDate > dropSeed ? newLastDailyDate : dropSeed;
        }

        // Curator Badges
        const curatorBadges: string[] = [];
        if (gameMode === 'budget' && result.budgetReport?.totalSpent === 15 && result.overallScore >= 8.5) {
          curatorBadges.push('Budget Beast');
        }
        if (result.achievedSynergies?.some((s) => s.id === 'silk-bpm-blend')) {
          curatorBadges.push('Master DJ');
        }
        if (result.crowdHype && result.crowdHype.score >= 85) {
          curatorBadges.push('Aux God');
        }
        if (isDailyDrop) {
          curatorBadges.push(`Daily Drop (${newDailyStreak}d Streak)`);
        }
        if (result.monopolyReport.totalPenaltyDeduction === 0 && draftedTracksSnapshot.length >= 7) {
          curatorBadges.push('The Diplomat');
        }
        result.curatorBadges = curatorBadges;

        const { pastDrafts, leaderboard } = get();

        const dateStr = new Date().toLocaleDateString('en-US', {
          month: 'short',
          day: 'numeric',
          year: 'numeric',
        });

        const newPastDraft: PastDraft = {
          id: `draft-${Date.now()}`,
          gameMode,
          difficulty,
          completedAt: dateStr,
          overallScore: result.overallScore,
          gradeBadge: result.gradeBadge,
          trackCount: draftedTracksSnapshot.length,
          topTrackTitle: draftedTracksSnapshot[0]?.song.title || 'Master Project',
          topTrackArtist: draftedTracksSnapshot[0]?.song.rawArtistString || 'Various Artists',
          theme: get().challengeTheme,
          budgetReport: result.budgetReport,
          crowdHypeScore: result.crowdHype?.score,
        };

        const updatedHistory = [newPastDraft, ...pastDrafts].slice(0, 20);

        const newLeaderboardEntry: LeaderboardEntry = {
          id: `lb-${Date.now()}`,
          playerAlias,
          overallScore: result.overallScore,
          gradeBadge: result.gradeBadge,
          gameMode,
          difficulty,
          draftSeed,
          trackCount: draftedTracksSnapshot.length,
          topTrackTitle: draftedTracksSnapshot[0]?.song.title || 'Master Project',
          topTrackArtist: draftedTracksSnapshot[0]?.song.rawArtistString || 'Various Artists',
          completedAt: dateStr,
          subScores: result.subScores,
          theme: get().challengeTheme,
          isDailyDrop,
        };

        const updatedLeaderboard = [...leaderboard, newLeaderboardEntry]
          .sort((a, b) => b.overallScore - a.overallScore)
          .slice(0, 50);

        // Persist the completed scorecard when Supabase auth is available.
        // Guest mode intentionally remains local and does not block the result UI.
        void canPersistGame(gameMode).then((allowed) => {
          if (!allowed) return;
          return fetch('/api/scorecards', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              mode: gameMode,
              trackCount: draftedTracksSnapshot.length,
              alias: playerAlias,
              evaluation: result,
            }),
          });
        }).catch((persistError) => console.warn('Scorecard persistence unavailable:', persistError));

        const sessionId = get().sessionId;
        if (sessionId) {
          void enqueueSessionWrite(() => fetch(`/api/sessions/${encodeURIComponent(sessionId)}/submit`, { method: 'POST' }).then((response) => {
            if (!response.ok) throw new Error(`submit persistence returned ${response.status}`);
          }))
            .catch((persistError) => console.warn('Session submit persistence unavailable:', persistError));
        }

        set({
          evaluationResult: result,
          opponentEvaluationResult:
            gameMode === 'draft' && opponentTracksSnapshot.length === slots.length
              ? generateFallbackEvaluation(
                  'draft',
                  opponentTracksSnapshot,
                  computeMonopolyReport(opponentTracksSnapshot),
                  computeEnergyMetrics(opponentTracksSnapshot),
                  selectedEra
                )
              : null,
          isEvaluating: false,
          pastDrafts: updatedHistory,
          leaderboard: updatedLeaderboard,
          dailyStreak: newDailyStreak,
          lastDailyCompletedDate: newLastDailyDate,
        });
        return result;
      },

      clearHistory: () => {
        set({ pastDrafts: [] });
      },

      addLeaderboardEntry: (entry: LeaderboardEntry) => {
        set((state) => ({
          leaderboard: [...state.leaderboard, entry]
            .sort((a, b) => b.overallScore - a.overallScore)
            .slice(0, 50),
        }));
      },

      clearLeaderboard: () => {
        set({ leaderboard: [] });
      },

      setVersusMatchup: (matchup: VersusMatchup | null) => {
        set({ versusMatchup: matchup });
      },

      reorderDraftedTracks: (fromIndex: number, toIndex: number) => {
        const { draftedTracks, currentRoundIndex, slots, evaluationResult } = get();
        // The order is set between the last pick and the release. Mid-draft it would mix up Undo,
        // and after the release it would let an album be released again for a luckier number.
        if (currentRoundIndex < slots.length || evaluationResult) return;
        if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= draftedTracks.length || toIndex >= draftedTracks.length) return;
        const reordered = reorderTracklist(draftedTracks, fromIndex, toIndex)
          .map((track, index) => ({ ...track, roundDrafted: index + 1 }));
        set({
          draftedTracks: reordered,
          monopolyReport: computeMonopolyReport(reordered),
          energyMetrics: computeEnergyMetrics(reordered),
          evaluationResult: null,
        });

        const sessionId = get().sessionId;
        if (sessionId) {
          void enqueueSessionWrite(() => fetch(`/api/sessions/${encodeURIComponent(sessionId)}/reorder`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ positions: reordered.map((track) => track.roundDrafted) }),
          }).then((response) => {
            if (!response.ok) throw new Error(`reorder persistence returned ${response.status}`);
          })).catch((persistError) => console.warn('Reorder persistence unavailable:', persistError));
        }
      },

      resumePersistedSession: async () => {
        const sessionId = get().sessionId;
        if (!sessionId) return;
        if (!await canPersistGame(get().gameMode)) {
          set({ sessionId: null });
          return;
        }
        const response = await fetch(`/api/sessions?id=${encodeURIComponent(sessionId)}`).catch(() => null);
        if (!response?.ok) return;
        const body = await response.json().catch(() => null) as { session?: { mode?: GameMode; seed?: string | null; status?: string; picks?: Array<{ position: number; slotId: string; song: Song }> } } | null;
        const session = body?.session;
        if (!session || session.status === 'submitted' || !Array.isArray(session.picks) || (session.mode !== 'draft' && session.mode !== 'ep' && session.mode !== 'album')) return;

        const nextSlots = session.mode === 'draft' ? DRAFT_SLOTS : session.mode === 'ep' ? EP_SLOTS : ALBUM_SLOTS;
        const restoredSeed = session.seed ?? get().draftSeed;
        const restoredEraSequence = generateEraSequence(nextSlots, restoredSeed);
        const restoredTracks = session.picks
          .slice()
          .sort((a, b) => a.position - b.position)
          .flatMap((pick) => {
            const slot = nextSlots[pick.position - 1] ?? nextSlots.find((candidate) => candidate.id === pick.slotId);
            return slot && pick.song ? [{ slot, song: pick.song, roundDrafted: pick.position, isWildcard: false }] : [];
          });
        const nextIndex = restoredTracks.length;
        set({
          gameMode: session.mode,
          draftSeed: restoredSeed,
          slots: nextSlots,
          eraSequence: restoredEraSequence,
          draftedTracks: restoredTracks,
          currentRoundIndex: nextIndex,
          currentOptions: nextIndex < nextSlots.length
            ? getOptionsForSlot(nextSlots[nextIndex].id, 5, restoredEraSequence[nextIndex] ?? 'all', restoredSeed)
            : [],
          monopolyReport: computeMonopolyReport(restoredTracks),
          energyMetrics: computeEnergyMetrics(restoredTracks),
        });
      },
    }),
    {
      name: 'album-architect-draft-v1',
      version: PERSIST_VERSION,
      storage: batchedLocalStorage(),
      /**
       * Schema migrations. Each branch brings persisted state up to PERSIST_VERSION.
      * v1→v2: added rerollCount; recomputed slots+currentOptions.
      * v2→v3: added eraSequence, candidateHistory; updated subScores shape.
       * v3→v4: added Draft opponent state.
       */
      migrate: (persistedState, version) => {
        const persisted = (persistedState ?? {}) as Partial<DraftStoreState>;

        if (version < 2) {
          if (persisted.rerollCount === undefined) persisted.rerollCount = 0;
          const mode  = persisted.gameMode ?? 'draft';
          const slots = mode === 'album' ? ALBUM_SLOTS : mode === 'draft' ? DRAFT_SLOTS : EP_SLOTS;
          persisted.slots = slots;
        }

        if (version < 3) {
          const mode  = persisted.gameMode ?? 'draft';
          const slots = mode === 'album' ? ALBUM_SLOTS : mode === 'draft' ? DRAFT_SLOTS : EP_SLOTS;
          const seed  = persisted.draftSeed ?? null;
          persisted.eraSequence     = generateEraSequence(slots, seed);
          persisted.candidateHistory = [];
          // Recompute currentOptions using the new era sequence
          const roundIdx = persisted.currentRoundIndex ?? 0;
          const slotIdx  = Math.min(roundIdx, slots.length - 1);
          const slot     = slots[slotIdx];
          const era      = persisted.eraSequence[slotIdx] ?? 'all';
          persisted.currentOptions  = getOptionsForSlot(slot.id, 5, era, seed);
          // Reset subScores to new shape if present (old shape had pacing/synergy)
          if (persisted.evaluationResult && 'pacing' in (persisted.evaluationResult.subScores ?? {})) {
            persisted.evaluationResult = null;
          }
        }

        if (version < 4) {
          persisted.opponentDraftedTracks = persisted.opponentDraftedTracks ?? [];
          persisted.opponentEvaluationResult = persisted.opponentEvaluationResult ?? null;
          persisted.lastOpponentReveal = null;
        }

        if (version < 5) persisted.sessionId = null;

        if (version < 6) {
          persisted.challengeTheme = 'standard';
          persisted.budgetRemaining = INITIAL_BUDGET;
          persisted.dailyStreak = 0;
          persisted.lastDailyCompletedDate = null;
        }

        if (version < 7) {
          persisted.rivalId = 'hitmaker';
          persisted.ruleCardIds = [];
          persisted.mysteryRoundIndex = null;
          persisted.rivalPrePick = null;
          persisted.releaseSeed = persisted.draftSeed ?? 'FIRST-WEEK';
        }

        return persisted;
      },
      merge: (persistedState, currentState) => {
        const restored = { ...currentState, ...repairSave(persistedState) } as DraftStoreState;
        // The three games share one sound setting and one name.
        restored.audioEnabled = soundOn();
        restored.playerAlias = loadName() || restored.playerAlias;
        if (!isRivalId(restored.rivalId)) restored.rivalId = 'hitmaker';
        restored.ruleCardIds = Array.isArray(restored.ruleCardIds) ? restored.ruleCardIds.filter(isRuleCardId) : [];
        if (typeof restored.mysteryRoundIndex !== 'number') restored.mysteryRoundIndex = null;
        // An album still being drafted can't have a round by ear without clips. A finished one keeps its cards, so its number stays the same.
        if (!SONG_CLIPS && !restored.evaluationResult && restored.ruleCardIds.includes('snippet-round')) {
          restored.ruleCardIds = dealRuleCards(restored.releaseSeed);
          restored.mysteryRoundIndex = null;
        }
        const slots = relabelSlotsForCategory(restored.gameMode === 'draft' ? DRAFT_SLOTS
          : restored.gameMode === 'ep' ? EP_SLOTS
          : restored.gameMode === 'budget' ? BUDGET_SLOTS : ALBUM_SLOTS, restored.challengeTheme);
        const index = restored.currentRoundIndex;
        const savedRound = restored.candidateHistory.find((round) => round.roundIndex === index);
        const savedPool = savedRound?.pools[savedRound.pools.length - 1];
        const currentOptions = index >= slots.length ? [] : savedPool ?? getOptionsForSlot(
          slots[index].id, 5, restored.eraSequence[index] ?? 'all', restored.draftSeed,
          {
            rerollIndex: restored.rerollCount,
            draftedSongIds: restored.draftedTracks.map((track) => track.song.id),
            draftedArtists: restored.draftedTracks.map((track) => track.song.artist),
            recentlyShownSongIds: restored.recentlyShownSongIds,
            recentlyShownArtists: restored.recentlyShownArtists,
            theme: restored.challengeTheme,
            budgetRemaining: restored.gameMode === 'budget' ? budgetCap(restored.budgetRemaining, slots.length - index - 1) : undefined,
          },
        );
        const activeSynergies = detectSynergies(restored.draftedTracks);
        return { ...restored, slots, currentOptions, activeSynergies, crowdHype: computeCrowdHype(restored.draftedTracks, activeSynergies) };
      },
      /**
       * Persist the minimum required. slots are reconstructed on hydration and the current candidate pool is
       * restored from history so refreshing never changes the choices.
       */
      partialize: (state) => ({
        gameMode: state.gameMode,
        difficulty: state.difficulty,
        draftSeed: state.draftSeed,
        playerAlias: state.playerAlias,
        currentRoundIndex: state.currentRoundIndex,
        draftedTracks: state.draftedTracks,
        rerollTokens: state.rerollTokens,
        rerollCount: state.rerollCount,
        eraSequence: state.eraSequence,
        candidateHistory: state.candidateHistory,
        selectedEra: state.selectedEra,
        recentlyShownSongIds: state.recentlyShownSongIds,
        recentlyShownArtists: state.recentlyShownArtists,
        soloDraftNonce: state.soloDraftNonce,
        monopolyReport: state.monopolyReport,
        energyMetrics: state.energyMetrics,
        evaluationResult: state.evaluationResult,
        opponentEvaluationResult: state.opponentEvaluationResult,
        audioEnabled: state.audioEnabled,
        audioSourcePreference: state.audioSourcePreference,
        // Summaries only: the history list never shows the full result.
        pastDrafts: state.pastDrafts.map((draft) => {
          const summary = { ...draft };
          delete summary.evaluationResult;
          return summary;
        }),
        leaderboard: state.leaderboard,
        versusMatchup: state.versusMatchup,
        opponentDraftedTracks: state.opponentDraftedTracks,
        lastOpponentReveal: state.lastOpponentReveal,
        sessionId: state.sessionId,
        challengeTheme: state.challengeTheme,
        budgetRemaining: state.budgetRemaining,
        dailyStreak: state.dailyStreak,
        lastDailyCompletedDate: state.lastDailyCompletedDate,
        rivalId: state.rivalId,
        ruleCardIds: state.ruleCardIds,
        mysteryRoundIndex: state.mysteryRoundIndex,
        rivalPrePick: state.rivalPrePick,
        releaseSeed: state.releaseSeed,
        surprise: state.surprise,
      }),
    }
  )
);
