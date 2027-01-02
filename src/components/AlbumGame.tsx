'use client';

import React, { useCallback, useState, useEffect, useRef } from 'react';
import Link from 'next/link';
import { useShallow } from 'zustand/react/shallow';
import { useDraftStore } from '@/store/useDraftStore';
import { Header } from '@/components/Header';
import { DraftBoard } from '@/components/DraftBoard';
import { LandingScreen } from '@/components/LandingScreen';
import { DockedMusicPlayer } from '@/components/DockedMusicPlayer';
import { REAL_COVERS, SONG_CLIPS } from '@/lib/realMedia';
import { SONG_LIBRARY } from '@/data/songs';
import { LeaderboardPanel } from '@/components/LeaderboardPanel';
import { parseChallengeInvite, stripChallengeParams, type ChallengeInvite } from '@/lib/challengeInvite';
import { readChallengeTarget, saveChallengeTarget, type ChallengeTarget } from '@/lib/firstWeek/weekOneChallenge';
import { formatUnits } from '@/lib/firstWeek/ladder';
import type { SetupPreferences } from '@/components/SetupPanel';
import { MobileBottomNav } from '@/components/MobileBottomNav';
import type { ChallengeTheme, DifficultyTier, GameMode } from '@/types/draft';
import { ConfirmModal } from '@/components/ConfirmModal';
import { countPlay } from '@/lib/playCounter';
import {
  AICriticPanel,
  DraftHistoryPanel,
  ExportModal,
  HowToPlayPanel,
  LibraryPanel,
  ModeSelectorModal,
  PlayAgainstFriendsModal,
  ProfilePanel,
  RealSongPlayerModal,
  SetupPanel,
  TracklistDrawer,
  getLoadedResultsPanel,
  preloadResultsScreen,
} from '@/components/lazyPanels';

if (REAL_COVERS || SONG_CLIPS) void import('@/data/songMediaLinks').then(({ addMediaLinks }) => addMediaLinks(SONG_LIBRARY)).catch(() => {});

const replaceMessage = (picks: number) => `This replaces the ${picks} ${picks === 1 ? 'song' : 'songs'} you already picked.`;

/** The album on this device is this very challenge, started or finished. */
function canResumeInvite(invite: ChallengeInvite): boolean {
  const saved = useDraftStore.getState();
  return saved.draftSeed === invite.seed && saved.gameMode === invite.mode && saved.difficulty === invite.difficulty
    && saved.selectedEra === invite.era && saved.challengeTheme === invite.theme && saved.draftedTracks.length > 0;
}

/** The album draft: seven songs against a rival, then week one. */
export function AlbumGame() {
  const {
    currentRoundIndex,
    slots,
    draftedTracks,
    evaluationResult,
    evaluateDraft,
    startNewDraft,
    startDailyDrop,
    resumePersistedSession,
    pastDrafts,
    playerAlias,
    draftSeed,
    setPlayerAlias,
    isPlayerModalOpen,
  } = useDraftStore(useShallow((s) => ({
    currentRoundIndex: s.currentRoundIndex,
    slots: s.slots,
    draftedTracks: s.draftedTracks,
    evaluationResult: s.evaluationResult,
    evaluateDraft: s.evaluateDraft,
    startNewDraft: s.startNewDraft,
    startDailyDrop: s.startDailyDrop,
    resumePersistedSession: s.resumePersistedSession,
    pastDrafts: s.pastDrafts,
    playerAlias: s.playerAlias,
    draftSeed: s.draftSeed,
    setPlayerAlias: s.setPlayerAlias,
    isPlayerModalOpen: s.isPlayerModalOpen,
  })));

  const [isModeSelectorOpen, setIsModeSelectorOpen] = useState(false);
  const [isTracklistOpen, setIsTracklistOpen] = useState(false);
  const [isExportOpen, setIsExportOpen] = useState(false);
  const [isFriendsModalOpen, setIsFriendsModalOpen] = useState(false);
  // A returning visitor lands on the home screen unless a draft is still in
  // progress. A finished album waits behind "See your last album" instead of
  // replaying its results (and confetti) on every visit.
  const [hasStarted, setHasStarted] = useState(
    () => (draftedTracks.length > 0 || currentRoundIndex > 0) && !(currentRoundIndex >= slots.length && evaluationResult !== null)
  );
  // Confetti and fanfare only for an album released during this visit.
  const [celebrateResults, setCelebrateResults] = useState(false);
  const [activeSurface, setActiveSurface] = useState<'game' | 'how-to-play' | 'setup' | 'library' | 'profile'>('game');
  const [setupPreferences, setSetupPreferences] = useState<SetupPreferences>({ tasteTags: [], sourceScope: 'all' });

  const [friendTarget, setFriendTarget] = useState<ChallengeTarget | null>(null);
  // The friend's number shows only while the draft uses that friend's songs
  // (it comes back after a reload mid-challenge, and goes with a new draft).
  useEffect(() => {
    queueMicrotask(() => setFriendTarget(readChallengeTarget(draftSeed)));
  }, [draftSeed]);
  const leaderboardRef = useRef<HTMLDivElement>(null);
  const openedFromChallengeRef = useRef(false);
  const isCompleted = currentRoundIndex >= slots.length;

  // Starting something new while picks are waiting asks first, because they'd be lost.
  const [replaceDraft, setReplaceDraft] = useState<{ title: string; message: string; confirm: string; go: () => void } | null>(null);
  const askBeforeReplacing = (go: () => void) => {
    if (!isMidDraft) { go(); return; }
    setReplaceDraft({
      title: 'Start a new album?',
      message: replaceMessage(draftedTracks.length),
      confirm: 'Start new',
      go,
    });
  };

  // Sync started state when returning mid-draft (not for a finished album).
  const isMidDraft = (draftedTracks.length > 0 || currentRoundIndex > 0) && !(isCompleted && evaluationResult !== null);
  useEffect(() => {
    if (isMidDraft) queueMicrotask(() => setHasStarted(true));
  }, [isMidDraft]);

  /** Plays a friend's songs, or carries on if that challenge is already under way. */
  const playInvite = useCallback((invite: ChallengeInvite) => {
    if (invite.toBeat) saveChallengeTarget({ seed: invite.seed, units: invite.toBeat, ...(invite.from ? { from: invite.from } : {}) });
    if (!canResumeInvite(invite)) startNewDraft(invite.mode, invite.era, invite.difficulty, invite.seed, invite.theme);
    // The challenge applies to this one game: take it out of the address so a
    // reload, Play again or a later visit doesn't replay the friend's songs.
    const cleaned = stripChallengeParams(window.location.href);
    if (cleaned) window.history.replaceState(window.history.state, '', cleaned);
    setHasStarted(true);
    setCelebrateResults(false);
    setActiveSurface('game');
    setFriendTarget(readChallengeTarget(invite.seed));
  }, [startNewDraft]);

  // Auto-initialize challenge seed from URL search params on mount.
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const invite = parseChallengeInvite(window.location.href);
    if (!invite) return;
    openedFromChallengeRef.current = true;
    countPlay('challenge-opened');
    // Someone's album is half made here: opening a link mustn't wipe it. The link
    // stays in the address until they choose.
    const { draftedTracks: picks, evaluationResult: finished } = useDraftStore.getState();
    queueMicrotask(() => {
      if (picks.length === 0 || finished || canResumeInvite(invite)) { playInvite(invite); return; }
      setReplaceDraft({
        title: `Play ${invite.from ? `${invite.from}\u2019s` : 'this'} challenge?`,
        message: replaceMessage(picks.length),
        confirm: 'Play the challenge',
        go: () => playInvite(invite),
      });
    });
  }, [playInvite]);

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (openedFromChallengeRef.current || parseChallengeInvite(window.location.href)) return;
    void resumePersistedSession();
  }, [resumePersistedSession]);

  // Fetch the results screen's code while the last picks are being made, so it
  // shows instantly when the album is released.
  const [loadedResults, setLoadedResults] = useState<{ Panel: NonNullable<ReturnType<typeof getLoadedResultsPanel>> } | null>(null);
  useEffect(() => {
    if (currentRoundIndex >= Math.max(0, slots.length - 2)) {
      preloadResultsScreen(() => {
        const Panel = getLoadedResultsPanel();
        if (Panel) setLoadedResults({ Panel });
      });
    }
  }, [currentRoundIndex, slots.length]);
  const ResultsPanel = loadedResults?.Panel ?? AICriticPanel;

  // Off unless the site is built with a counter code (see playCounter.ts).
  useEffect(() => { countPlay('visit'); }, []);

  const handleEvaluate = async () => {
    setCelebrateResults(true);
    countPlay('game-finished');
    await evaluateDraft();
  };

  const scrollToTop = () => {
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  };

  const handleGoHome = () => {
    setHasStarted(false);
    setCelebrateResults(false);
    setActiveSurface('game');
    scrollToTop();
  };

  const hasFinishedAlbum = isCompleted && evaluationResult !== null;
  const handleSeeLastAlbum = () => {
    setCelebrateResults(false);
    setHasStarted(true);
    setActiveSurface('game');
    scrollToTop();
  };

  // Results open at the top, with the headline in view.
  const showingResults = hasStarted && activeSurface === 'game' && hasFinishedAlbum;
  useEffect(() => {
    if (showingResults) window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, [showingResults]);

  const hasScores = useDraftStore((s) => s.leaderboard.length > 0);
  const [leaderboardRequested, setLeaderboardRequested] = useState(0);

  const handleScrollToLeaderboard = () => {
    setActiveSurface('game');
    setLeaderboardRequested((request) => request + 1);
  };

  useEffect(() => {
    if (!leaderboardRequested) return;
    leaderboardRef.current?.scrollIntoView({ behavior: window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth', block: 'start' });
    leaderboardRef.current?.focus({ preventScroll: true });
  }, [leaderboardRequested]);

  const openGame = () => {
    setCelebrateResults(false);
    setHasStarted(true);
    setActiveSurface('game');
    scrollToTop();
  };

  // The home screen always starts a solo draft of its own at the normal level,
  // so a friend's harder settings don't carry over.
  const handleStartDraft = (theme: ChallengeTheme, mode: GameMode) => askBeforeReplacing(() => {
    startNewDraft(mode, 'all', 'standard', null, theme);
    openGame();
  });
  const handleChangeFormat = (mode: GameMode, theme: ChallengeTheme, difficulty: DifficultyTier) => askBeforeReplacing(() => {
    startNewDraft(mode, 'all', difficulty, null, theme);
    openGame();
  });
  const handleRestart = () => { startNewDraft(); openGame(); };
  const handleStartDaily = () => askBeforeReplacing(() => {
    startDailyDrop();
    openGame();
  });

  // Show landing screen only for brand-new sessions
  const showLanding = !hasStarted;

  return (
    <div className="min-h-screen min-w-0 bg-[#08080c] text-white flex flex-col justify-between selection:bg-white selection:text-black relative pb-32 sm:pb-28 overflow-x-hidden">
      {/* Ambient backdrop. Painted gradients, not blurred shapes: same glow,
          but phones don't have to re-blur the whole screen while scrolling. */}
      <div
        aria-hidden="true"
        className="fixed inset-0 pointer-events-none z-0"
        style={{
          backgroundImage: [
            'radial-gradient(ellipse 80% 80% at 50% -20%, rgba(120,119,198,0.18), rgba(255,255,255,0))',
            'radial-gradient(circle at 195px 147px, rgba(225,29,72,0.13) 0, rgba(225,29,72,0.07) 275px, rgba(225,29,72,0) 540px)',
            'radial-gradient(circle at calc(100% - 220px) 172px, rgba(79,70,229,0.13) 0, rgba(79,70,229,0.07) 300px, rgba(79,70,229,0) 580px)',
            'radial-gradient(ellipse 480px 330px at 50% 480px, rgba(245,158,11,0.07), rgba(245,158,11,0))',
            'linear-gradient(to top, #000 0, rgba(8,8,12,0.8) 200px, rgba(8,8,12,0) 400px)',
          ].join(', '),
        }}
      />

      {/* Header — always visible */}
      <Header
        showProgress={!showLanding}
        activeSurface={activeSurface}
        onSelectSurface={setActiveSurface}
        onOpenModeSelector={() => { setActiveSurface('game'); setIsModeSelectorOpen(true); }}
        onToggleTracklist={() => { setActiveSurface('game'); setIsTracklistOpen(true); }}
        onOpenFriendsModal={() => { setActiveSurface('game'); setIsFriendsModalOpen(true); }}
        onScrollToLeaderboard={handleScrollToLeaderboard}
        onOpenSetup={() => setActiveSurface('setup')}
        onOpenLibrary={() => setActiveSurface('library')}
        onOpenProfile={() => setActiveSurface('profile')}
        onOpenHowToPlay={() => setActiveSurface('how-to-play')}
        onRestart={handleRestart}
        // Picks are kept: the home screen offers to continue the draft.
        onGoHome={handleGoHome}
      />

      {/* Main Container */}
      <main className="box-border min-w-0 w-full max-w-6xl mx-auto px-4 sm:px-6 flex-grow flex flex-col gap-6 relative z-10">

        {activeSurface === 'how-to-play' ? (
          <HowToPlayPanel onBackToDraft={() => setActiveSurface('game')} />
        ) : activeSurface === 'setup' ? (
          <SetupPanel
            initialTasteTags={setupPreferences.tasteTags}
            initialSourceScope={setupPreferences.sourceScope}
            onPreferencesChange={setSetupPreferences}
            onContinue={() => setActiveSurface('library')}
            onBackToGame={() => setActiveSurface('game')}
          />
        ) : activeSurface === 'library' ? (
          <LibraryPanel
            sourceScope={setupPreferences.sourceScope}
            exportSongs={draftedTracks.map((track) => track.song)}
            onSelectSong={() => setActiveSurface('game')}
            onBackToGame={() => setActiveSurface('game')}
          />
        ) : activeSurface === 'profile' ? (
          <ProfilePanel
            displayName={playerAlias}
            stats={{
              draftsCompleted: pastDrafts.length,
              wins: pastDrafts.filter((draft) => draft.overallScore >= 8).length,
              tracksDrafted: pastDrafts.reduce((total, draft) => total + draft.trackCount, 0),
              averageScore: pastDrafts.length ? pastDrafts.reduce((total, draft) => total + draft.overallScore, 0) / pastDrafts.length : 0,
            }}
            onProfileChange={({ displayName }) => setPlayerAlias(displayName)}
            onBackToGame={() => setActiveSurface('game')}
          />
        ) : showLanding ? (
          /* ── Landing (first-time experience) ── */
          <LandingScreen
            onStart={handleStartDraft}
            onStartDaily={handleStartDaily}
            onContinue={isMidDraft ? openGame : undefined}
            onOpenFriendsModal={() => setIsFriendsModalOpen(true)}
            onScrollToLeaderboard={handleScrollToLeaderboard}
            onOpenHowToPlay={() => setActiveSurface('how-to-play')}
            onSeeLastAlbum={hasFinishedAlbum ? handleSeeLastAlbum : undefined}
          />
        ) : (
          /* ── Active Draft or Results ── */
          <>
            {!isCompleted && friendTarget && draftSeed === friendTarget.seed && (
              <div role="status" className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-2 text-center text-sm font-bold text-amber-200">
                Beat {friendTarget.from ?? 'your friend'}: {formatUnits(friendTarget.units)} sold with these songs
              </div>
            )}

            {/* Main panel: critic results OR draft board */}
            {isCompleted && evaluationResult ? (
              <ResultsPanel
                onOpenExport={() => setIsExportOpen(true)}
                onOpenFriendsModal={() => setIsFriendsModalOpen(true)}
                onGoHome={handleGoHome}
                celebrate={celebrateResults}
              />
            ) : (
              <DraftBoard onEvaluateTrigger={handleEvaluate} onOpenTracklist={() => setIsTracklistOpen(true)} />
            )}
          </>
        )}

        {/* Scores and history: on the landing and results screens, kept out of the way mid-draft */}
        {activeSurface === 'game' && ((showLanding && hasScores) || hasFinishedAlbum || leaderboardRequested > 0) && (
          <>
            <div ref={leaderboardRef} tabIndex={-1} aria-label="Leaderboard" className="scroll-mt-28 rounded-3xl">
              <LeaderboardPanel key={leaderboardRequested} defaultOpen={leaderboardRequested > 0} />
            </div>
            {!showLanding && hasFinishedAlbum && <DraftHistoryPanel />}
          </>
        )}
      </main>

      {/* Footer */}
      <footer className="w-full max-w-6xl mx-auto text-center text-xs text-zinc-400 py-6 border-t border-gray-800/80 mt-12 relative z-10 flex flex-col sm:flex-row justify-between items-center gap-2">
        <div className="flex items-center gap-2">
          <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
          <span>First Week • Fan-made, not affiliated with any artist or label.</span>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-gray-400">
          <Link href="/privacy/" className="hover:text-white underline underline-offset-4">Privacy</Link>
          <Link href="/terms/" className="hover:text-white underline underline-offset-4">Terms</Link>
        </div>
      </footer>

      {/* Modals & Drawers */}
      {isModeSelectorOpen && <ModeSelectorModal
        isOpen={isModeSelectorOpen}
        onClose={() => setIsModeSelectorOpen(false)}
        onStart={handleChangeFormat}
      />}

      {isFriendsModalOpen && <PlayAgainstFriendsModal
        onPlaySongs={(seed) => askBeforeReplacing(() => { startNewDraft(undefined, undefined, undefined, seed); openGame(); })}
        onJoin={(invite) => { if (canResumeInvite(invite)) playInvite(invite); else askBeforeReplacing(() => playInvite(invite)); }}
        isOpen={isFriendsModalOpen}
        onClose={() => setIsFriendsModalOpen(false)}
      />}

      {isTracklistOpen && <TracklistDrawer
        isOpen={isTracklistOpen}
        onClose={() => setIsTracklistOpen(false)}
      />}

      {isExportOpen && <ExportModal
        isOpen={isExportOpen}
        onClose={() => setIsExportOpen(false)}
      />}

      <ConfirmModal
        isOpen={replaceDraft !== null}
        title={replaceDraft?.title ?? ''}
        message={replaceDraft?.message ?? ''}
        confirmText={replaceDraft?.confirm}
        cancelText="Keep my album"
        onConfirm={() => { replaceDraft?.go(); setReplaceDraft(null); }}
        onCancel={() => {
          const cleaned = stripChallengeParams(window.location.href);
          if (cleaned) window.history.replaceState(window.history.state, '', cleaned);
          setReplaceDraft(null);
        }}
      />

      {SONG_CLIPS && isPlayerModalOpen && <RealSongPlayerModal />}
      {SONG_CLIPS && <DockedMusicPlayer />}

      {/* Mobile Bottom Navigation Dock */}
      {!showLanding && (
        <MobileBottomNav
          activeSurface={activeSurface}
          onSelectSurface={setActiveSurface}
          onGoHome={handleGoHome}
          showCrowd={!isCompleted}
          onToggleTracklist={() => {
            setActiveSurface('game');
            setIsTracklistOpen(true);
          }}
          onOpenFriendsModal={() => {
            setActiveSurface('game');
            setIsFriendsModalOpen(true);
          }}
          onScrollToLeaderboard={handleScrollToLeaderboard}
        />
      )}
    </div>
  );
}
