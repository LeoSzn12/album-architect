'use client';

import React, { useEffect, useRef, useState, useMemo } from 'react';
import { useShallow } from 'zustand/react/shallow';
import { useDraftStore } from '@/store/useDraftStore';
import { useSnippetAudio } from '@/hooks/useSnippetAudio';
import { useModalA11y } from '@/hooks/useModalA11y';
import { DraftCard } from './DraftCard';
import { getCategoryLabel } from '@/lib/firstWeek/categories';
import { CompareModal } from './CompareModal';
import {
  RefreshCw,
  Sparkles,
  Undo2,
  AlertCircle,
  Swords,
  ArrowRightLeft,
  Flame,
  Dice5,
  X,
  Plus,
  DollarSign,
  Crown,
  ChevronDown,
  ListMusic,
  Loader2,
  Pause,
  Play,
} from 'lucide-react';
import {
  playHoverSound,
  playRerollSound,
  playDraftLockSound,
  playCrowdCheerSound,
  playCrowdGaspSound,
} from '@/lib/audioEngine';
import { eraLabel } from '@/lib/eraSequence';
import { enrichCandidatesWithFlowIntelligence } from '@/lib/flowIntelligence';
import { CrowdStageVisualizer } from './CrowdStageVisualizer';
import { AuxHypeMeter } from './AuxHypeMeter';
import { SynergyDisplay } from './SynergyDisplay';
import { FirstWeekHud } from './FirstWeekHud';
import { DraftTelemetryBar } from './DraftTelemetryBar';
import { RIVALS } from '@/lib/firstWeek/rivals';
import type { Song } from '@/types/draft';
import { isSoloSeed } from '@/lib/soloSeed';
import { SongCover } from './SongCover';
import { budgetCap, getSongBudgetPrice } from '@/lib/budgetEngine';
import { describePickFit } from '@/lib/pickReveal';
import { countPlay } from '@/lib/playCounter';
import { ROUND_SCROLL_HEADER_OFFSET, shouldScrollToRound } from '@/lib/roundScroll';

interface DraftBoardProps {
  onEvaluateTrigger: () => void;
  /** Opens the tracklist, where a finished album can be put in another order. */
  onOpenTracklist: () => void;
}

/** A second tap this soon after a pick is the same tap, not a pick for the next round. */
const DOUBLE_TAP_MS = 400;

export const DraftBoard: React.FC<DraftBoardProps> = ({ onEvaluateTrigger, onOpenTracklist }) => {
  const { slots, currentRoundIndex, currentOptions, draftSong, draftedTracks, undoLastPick, rerollTokens, useRerollToken: triggerRerollToken, difficulty, draftSeed, audioEnabled, eraSequence, gameMode, lastOpponentReveal, rivalId, challengeTheme, budgetRemaining, monopolyReport, activeSynergies, crowdHype, mysteryRoundIndex, surpriseUsed, drawSurprise } = useDraftStore(useShallow((s) => ({ slots: s.slots, currentRoundIndex: s.currentRoundIndex, currentOptions: s.currentOptions, draftSong: s.draftSong, draftedTracks: s.draftedTracks, undoLastPick: s.undoLastPick, rerollTokens: s.rerollTokens, useRerollToken: s.useRerollToken, difficulty: s.difficulty, draftSeed: s.draftSeed, audioEnabled: s.audioEnabled, eraSequence: s.eraSequence, gameMode: s.gameMode, lastOpponentReveal: s.lastOpponentReveal, rivalId: s.rivalId, challengeTheme: s.challengeTheme, budgetRemaining: s.budgetRemaining, monopolyReport: s.monopolyReport, activeSynergies: s.activeSynergies, crowdHype: s.crowdHype, mysteryRoundIndex: s.mysteryRoundIndex, surpriseUsed: s.surpriseUsed, drawSurprise: s.drawSurprise })));

  const { toggleSong, isSongPlaying, isSongActive, isLoading, stop } = useSnippetAudio();

  const [compareSelection, setCompareSelection] = useState<Song[]>([]);
  const [isCompareOpen, setIsCompareOpen] = useState(false);
  const [hoveredCandidate, setHoveredCandidate] = useState<Song | null>(null);
  const [pickReveal, setPickReveal] = useState<{ songId: string; text: string; fit: string } | null>(null);

  // Surprise Wildcard Spin state
  const [surpriseOpen, setSurpriseOpen] = useState(false);
  const [surprise, setSurprise] = useState<Song | null>(null);
  const [isSpinning, setIsSpinning] = useState(false);
  const closeSurprise = () => { stop(); setSurpriseOpen(false); };
  const { modalRef: surpriseRef, handleBackdropClick: handleSurpriseBackdrop, modalProps: surpriseModalProps } = useModalA11y({ isOpen: surpriseOpen, onClose: closeSurprise });
  const lastPickAt = useRef(0);
  const isCompleted = currentRoundIndex >= slots.length;
  const currentSlot = slots[currentRoundIndex];
  const projectLabel = gameMode === 'draft' ? 'Draft' : gameMode === 'ep' ? 'EP' : gameMode === 'budget' ? '$15 Budget' : 'Album';
  const trackLabel = gameMode === 'draft' ? 'Round' : `${projectLabel} Track`;

  // Auto-assigned era for this round
  const currentEra = eraSequence[currentRoundIndex];
  // A category is its own era, so the round's era only shows on an open draft.
  const isThemed = Boolean(challengeTheme && challengeTheme !== 'standard');
  const currentEraLabel = currentEra && !isThemed ? eraLabel(currentEra) : null;
  const isMysteryRound = mysteryRoundIndex === currentRoundIndex;
  const maxPrice = gameMode === 'budget' ? budgetCap(budgetRemaining, slots.length - currentRoundIndex - 1) : undefined;

  // Adjust selection before rendering a new round; no stale comparison frame.
  const [selectionRound, setSelectionRound] = useState(currentRoundIndex);
  if (selectionRound !== currentRoundIndex) {
    setSelectionRound(currentRoundIndex);
    setCompareSelection([]);
    setIsCompareOpen(false);
    setHoveredCandidate(null);
    setSurprise(null);
    setSurpriseOpen(false);
  }

  // Bring the new round back into view after a pick (phones are left at the
  // bottom of the last round). Skipped on first load and when already visible.
  const roundSectionRef = useRef<HTMLElement>(null);
  const lastScrolledRound = useRef(currentRoundIndex);
  useEffect(() => {
    if (lastScrolledRound.current === currentRoundIndex) return;
    lastScrolledRound.current = currentRoundIndex;
    const section = roundSectionRef.current;
    if (!section || typeof window === 'undefined') return;
    const sectionTop = section.getBoundingClientRect().top;
    if (!shouldScrollToRound({ sectionTop, viewportHeight: window.innerHeight, headerOffset: ROUND_SCROLL_HEADER_OFFSET })) return;
    const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: Math.max(0, window.scrollY + sectionTop - ROUND_SCROLL_HEADER_OFFSET), behavior: reduceMotion ? 'auto' : 'smooth' });
  }, [currentRoundIndex]);

  // Keyboard Shortcuts:
  // 1-5: Audition Candidate 1 to 5
  // Space: Toggle current snippet
  // C: Compare shortlisted
  // R: Reroll
  // Cmd+Z: Undo
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      // Don't intercept when user is typing in inputs
      if (
        e.target instanceof HTMLInputElement ||
        e.target instanceof HTMLTextAreaElement ||
        e.target instanceof HTMLSelectElement
      ) {
        return;
      }
      // An open dialog has its own keys, and the browser keeps its shortcuts (Cmd+R, Cmd+C).
      if (document.querySelector('[aria-modal="true"]')) return;

      // Cmd+Z / Ctrl+Z shortcut for Undo
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'z') {
        if (draftedTracks.length > 0 && !isCompleted) {
          e.preventDefault();
          playDraftLockSound(audioEnabled);
          undoLastPick();
        }
        return;
      }
      if (e.metaKey || e.ctrlKey || e.altKey) return;

      // Space: Toggle Snippet Play/Pause
      if (e.code === 'Space') {
        if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) return;
        e.preventDefault();
        const activeSong = currentOptions.find((s) => isSongPlaying(s.id)) || currentOptions[0];
        if (activeSong) {
          toggleSong(activeSong);
        }
        return;
      }

      // Keys 1 to 5: Audition candidate at index
      const num = parseInt(e.key, 10);
      if (!isNaN(num) && num >= 1 && num <= currentOptions.length) {
        e.preventDefault();
        const targetSong = currentOptions[num - 1];
        if (targetSong) {
          toggleSong(targetSong);
        }
        return;
      }

      // Key 'c': Open comparison between shortlisted or first two candidates
      if (e.key.toLowerCase() === 'c' && currentOptions.length >= 2 && !isMysteryRound) {
        e.preventDefault();
        if (compareSelection.length < 2) {
          setCompareSelection([currentOptions[0], currentOptions[1]]);
        }
        setIsCompareOpen((prev) => !prev);
        return;
      }

      // Key 'r': Reroll
      if (e.key.toLowerCase() === 'r' && rerollTokens > 0 && !isCompleted) {
        e.preventDefault();
        playRerollSound(audioEnabled);
        triggerRerollToken();
        return;
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [
    currentOptions,
    draftedTracks.length,
    isCompleted,
    undoLastPick,
    audioEnabled,
    rerollTokens,
    triggerRerollToken,
    compareSelection,
    isSongPlaying,
    toggleSong,
    isMysteryRound,
  ]);

  const handleReroll = () => {
    if (rerollTokens > 0) {
      stop();
      playRerollSound(audioEnabled);
      triggerRerollToken();
    }
  };

  const handleUndo = () => {
    if (draftedTracks.length > 0) {
      stop();
      playDraftLockSound(audioEnabled);
      undoLastPick();
    }
  };

  // Dynamic A&R Flow Intelligence enrichment for candidates in this round
  const enrichedOptions = useMemo(() => {
    if (!currentSlot || currentOptions.length === 0) return currentOptions;
    const draftedSoloArtists = draftedTracks.map((t) => t.song.artist.trim());
    return enrichCandidatesWithFlowIntelligence(
      currentOptions,
      currentSlot,
      draftedTracks,
      draftedSoloArtists
    );
  }, [currentOptions, currentSlot, draftedTracks]);

  const handleDraftSong = (song: Song, isSurprise = false) => {
    const now = Date.now();
    if (now - lastPickAt.current < DOUBLE_TAP_MS) return;
    lastPickAt.current = now;
    stop();
    const isHighSynergy = (song.flowInsight?.synergyScore ?? 0) >= 80;
    const isMonopolyClash = (monopolyReport.artistCounts[song.artist]?.solo ?? 0) >= 1;

    if (isMonopolyClash) {
      playCrowdGaspSound(audioEnabled);
    } else if (isHighSynergy) {
      playCrowdCheerSound(audioEnabled);
    }

    setHoveredCandidate(null);
    // A game counts as started at its first pick (not when settings change).
    if (currentRoundIndex === 0 && draftedTracks.length === 0) countPlay('game-started');
    // Fit stays hidden while choosing; say how the pick ranked once it's made.
    const reveal = describePickFit(song.id, enrichedOptions.map((option) => ({ id: option.id, title: option.title, fit: option.flowInsight?.synergyScore })));
    setPickReveal(reveal ? { songId: song.id, text: reveal.text, fit: `${reveal.fit}% fit · #${reveal.rank} of ${reveal.of}` } : null);
    draftSong(song, isSurprise);
  };

  const handleCompareToggle = (song: Song) => {
    setCompareSelection((prev) => {
      const exists = prev.some((s) => s.id === song.id);
      if (exists) {
        return prev.filter((s) => s.id !== song.id);
      }
      if (prev.length >= 2) {
        return [prev[1], song];
      }
      const next = [...prev, song];
      if (next.length === 2) {
        setIsCompareOpen(true);
      }
      return next;
    });
  };


  // One surprise song a draft: it stays on offer until the round is over.
  const handleSurprise = () => {
    if (isCompleted || !currentSlot || isSpinning) return;
    stop();
    if (surprise) { setSurpriseOpen(true); return; }
    setIsSpinning(true);
    playRerollSound(audioEnabled);
    setTimeout(() => {
      const song = drawSurprise();
      if (song) {
        setSurprise(song);
        setSurpriseOpen(true);
      }
      setIsSpinning(false);
    }, 450);
  };
  const canSurprise = Boolean(surprise) || !surpriseUsed;

  if (isCompleted) {
    return (
      <div className="w-full bg-[#0e0e12]/90 border border-white/[0.08] rounded-3xl p-5 sm:p-12 flex flex-col items-center justify-center text-center shadow-2xl relative overflow-hidden my-6">
        <div className="mb-5 flex w-full max-w-sm flex-wrap justify-center gap-2" aria-label={`Your ${slots.length} songs`}>
          {draftedTracks.map((track) => (
            <span key={track.song.id} title={track.song.title} className={`${slots.length > 8 ? 'w-[17%]' : 'w-[22%]'} aspect-square overflow-hidden rounded-xl border border-white/10 shadow-lg shadow-black/50`}>
              <SongCover song={track.song} />
            </span>
          ))}
        </div>
        <h2 className="text-3xl sm:text-4xl font-black text-white mb-5 tracking-tight">
          Your {gameMode === 'ep' ? 'EP' : 'album'} is ready
        </h2>
        <button
          onClick={() => {
            stop();
            playHoverSound(audioEnabled);
            onEvaluateTrigger();
          }}
          onMouseEnter={() => playHoverSound(audioEnabled)}
          className="min-h-14 px-8 py-4 bg-white hover:bg-zinc-200 text-black font-black rounded-full shadow-2xl text-base transition active:scale-95 cursor-pointer flex items-center gap-2"
        >
          <Sparkles className="w-5 h-5 text-amber-500 fill-amber-500" aria-hidden="true" />
          <span>Release it</span>
        </button>
        <button
          type="button"
          onClick={() => { playHoverSound(audioEnabled); onOpenTracklist(); }}
          className="mt-3 min-h-[44px] px-4 rounded-full text-sm font-bold text-zinc-300 hover:text-white flex items-center gap-2 cursor-pointer"
        >
          <ListMusic className="w-4 h-4" aria-hidden="true" />
          <span>Change the order</span>
        </button>
      </div>
    );
  }

  const pickedCount = draftedTracks.length;
  const lastPick = pickedCount > 0 ? draftedTracks[pickedCount - 1] : null;
  const rivalLastPick = gameMode === 'draft' ? lastOpponentReveal?.song ?? null : null;

  return (
    <div className="w-full flex flex-col gap-4 my-4">
      {/* Round header: where you are, what to pick, and the two round tools */}
      <section
        ref={roundSectionRef}
        aria-labelledby="current-slot-heading"
        className="relative bg-[#111117]/90 border border-white/[0.08] rounded-3xl p-4 sm:p-5 flex flex-col gap-3 shadow-2xl"
      >
        <div className="flex gap-1" aria-hidden="true">
          {slots.map((slot, i) => (
            <span
              key={slot.id}
              className={`h-1.5 flex-1 rounded-full ${
                i < pickedCount ? 'bg-rose-500' : i === currentRoundIndex ? 'bg-white' : 'bg-white/10'
              }`}
            />
          ))}
        </div>

        {/* Last round at a glance: your pick beside the rival's */}
        {lastPick && (
          <div key={lastPick.song.id} className={`grid gap-2 animate-fade-in ${rivalLastPick ? 'grid-cols-2' : 'grid-cols-1'}`}>
            <div role="status" className="flex min-w-0 items-center gap-2 rounded-xl border border-emerald-500/25 bg-emerald-500/10 p-1.5 pr-2">
              <span className="h-10 w-10 flex-shrink-0 overflow-hidden rounded-lg"><SongCover song={lastPick.song} /></span>
              <span className="min-w-0 text-xs leading-tight">
                <span className="sr-only">You picked </span>
                <span className="block truncate text-sm font-black text-white">{lastPick.song.title}</span>
                <span className="block truncate font-bold text-emerald-300" title={pickReveal?.songId === lastPick.song.id ? pickReveal.text : undefined}>
                  {pickReveal?.songId === lastPick.song.id ? pickReveal.fit : 'Your pick'}
                </span>
              </span>
            </div>
            {rivalLastPick && (
              <div className="flex min-w-0 items-center gap-2 rounded-xl border border-rose-500/25 bg-rose-500/[0.08] p-1.5 pr-2">
                <span className="h-10 w-10 flex-shrink-0 overflow-hidden rounded-lg"><SongCover song={rivalLastPick} /></span>
                <span className="min-w-0 text-xs leading-tight">
                  <span className="block truncate text-sm font-black text-white">{rivalLastPick.title}</span>
                  <span className="block truncate font-bold text-rose-300">{RIVALS[rivalId]?.name ?? 'Your rival'}</span>
                </span>
              </div>
            )}
          </div>
        )}

        <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-3">
          <div className="min-w-0">
            <p className="text-xs font-bold text-zinc-400">
              {trackLabel} {currentSlot.roundNumber} of {slots.length}
              {currentEraLabel ? ` · ${currentEraLabel}` : ''}
            </p>
            <h2 id="current-slot-heading" className="mt-1 text-2xl sm:text-3xl font-black text-white tracking-tight">
              Pick your {currentSlot.name.toLowerCase()}
            </h2>
            <p className="mt-1.5 flex items-center gap-2 text-sm font-bold text-zinc-200">
              <Flame className="w-4 h-4 flex-shrink-0 text-rose-400" aria-hidden="true" />
              {difficulty === 'hardcore' ? 'Energy target hidden' : `Aim for ${currentSlot.targetEnergy.ideal}% energy`}
            </p>
            <p className="mt-1 hidden sm:block text-sm text-zinc-400 max-w-2xl leading-snug">{currentSlot.description}</p>
          </div>

          <div className="flex flex-wrap items-center gap-2 flex-shrink-0">
            {pickedCount > 0 && (
              <button
                onClick={handleUndo}
                onMouseEnter={() => playHoverSound(audioEnabled)}
                className="min-h-[44px] px-3 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.1] text-zinc-200 font-bold text-sm flex items-center gap-1.5 transition active:scale-95 cursor-pointer"
                title="Undo your last pick (Cmd+Z / Ctrl+Z)"
              >
                <Undo2 className="w-4 h-4" aria-hidden="true" />
                <span>Undo</span>
              </button>
            )}
            <button
              onClick={handleReroll}
              disabled={rerollTokens <= 0}
              onMouseEnter={() => playHoverSound(audioEnabled)}
              className={`min-h-[44px] px-3 rounded-xl border font-bold text-sm flex items-center gap-1.5 transition active:scale-95 ${
                rerollTokens > 0
                  ? 'bg-white/[0.08] hover:bg-white/[0.14] border-white/[0.12] text-white cursor-pointer'
                  : 'bg-black/30 border-white/[0.04] text-zinc-500 cursor-not-allowed'
              }`}
              title="Swap these five songs for new ones"
              aria-label={`New songs. ${rerollTokens} left`}
            >
              <RefreshCw className="w-4 h-4" aria-hidden="true" />
              <span>New songs ({rerollTokens})</span>
            </button>
            {canSurprise && (
              <button
                type="button"
                onClick={handleSurprise}
                disabled={isSpinning}
                title="One surprise song per album, picked for this spot"
                aria-label="Surprise song. One per album"
                className="min-h-[44px] px-3 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-200 text-sm font-bold flex items-center gap-1.5 cursor-pointer transition active:scale-95"
              >
                <Dice5 className={`w-4 h-4 ${isSpinning ? 'animate-spin' : ''}`} aria-hidden="true" />
                <span>Surprise</span>
              </button>
            )}
          </div>
        </div>

        {(gameMode === 'budget' || isThemed || (draftSeed && !isSoloSeed(draftSeed))) && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs font-bold">
            {gameMode === 'budget' && (
              <span className="px-2.5 py-1 rounded-full bg-emerald-500/10 text-emerald-300 border border-emerald-500/30 flex items-center gap-1">
                <DollarSign className="w-3 h-3" aria-hidden="true" /> ${budgetRemaining} left
              </span>
            )}
            {challengeTheme && challengeTheme !== 'standard' && (
              <span className="px-2.5 py-1 rounded-full bg-amber-500/10 text-amber-300 border border-amber-500/30 flex items-center gap-1">
                <Crown className="w-3 h-3" aria-hidden="true" /> {getCategoryLabel(challengeTheme) ?? challengeTheme}
              </span>
            )}
            {draftSeed && !isSoloSeed(draftSeed) && (
              <span className="px-2.5 py-1 rounded-full bg-white/[0.04] text-zinc-300 border border-white/[0.08] flex items-center gap-1 font-mono">
                <Swords className="w-3 h-3" aria-hidden="true" /> {draftSeed}
              </span>
            )}
          </div>
        )}
      </section>

      <FirstWeekHud />

      {enrichedOptions.length === 0 ? (
        <div className="w-full bg-[#0e0e12]/90 border border-white/[0.08] rounded-2xl p-8 flex flex-col items-center justify-center text-center gap-3">
          <AlertCircle className="w-8 h-8 text-amber-400" aria-hidden="true" />
          <h3 className="text-base font-extrabold text-white">No songs fit this spot</h3>
          <p className="text-sm text-zinc-400 max-w-sm">
            There aren&apos;t enough {currentEraLabel ?? 'matching'} songs for {currentSlot.name}. {rerollTokens > 0 ? 'Try a new set of songs.' : 'You are out of new-song swaps, so start a new draft.'}
          </p>
          <button
            onClick={handleReroll}
            disabled={rerollTokens <= 0}
            className="min-h-[44px] px-5 rounded-full bg-white hover:bg-zinc-200 disabled:opacity-50 text-black font-extrabold text-sm transition active:scale-95 cursor-pointer mt-2"
          >
            {rerollTokens > 0 ? `New songs (${rerollTokens})` : 'No swaps left'}
          </button>
        </div>
      ) : (
        <section aria-label={`${enrichedOptions.length} songs to choose from`} className="flex flex-col gap-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3 items-stretch">
            {enrichedOptions.map((song, idx) => (
              <DraftCard
                key={song.id}
                song={song}
                candidateIndex={idx}
                onDraft={handleDraftSong}
                maxPrice={maxPrice}
                onCompareToggle={handleCompareToggle}
                isComparing={compareSelection.some((s) => s.id === song.id)}
                onHoverCandidate={setHoveredCandidate}
              />
            ))}
          </div>

          <div className="hidden sm:flex flex-wrap items-center justify-between gap-2">
              {currentOptions.length >= 2 && !isMysteryRound ? (
                <button
                  onClick={() => {
                    if (compareSelection.length < 2) {
                      setCompareSelection([currentOptions[0], currentOptions[1]]);
                    }
                    setIsCompareOpen(true);
                  }}
                  className="min-h-[44px] px-3.5 rounded-xl bg-white/[0.05] hover:bg-white/[0.1] border border-white/[0.08] text-zinc-200 text-sm font-bold flex items-center gap-1.5 cursor-pointer transition active:scale-95"
                  title="Compare two songs side by side"
                >
                  <ArrowRightLeft className="w-4 h-4" aria-hidden="true" />
                  <span>{compareSelection.length === 2 ? 'Compare picked two' : 'Compare two'}</span>
                </button>
              ) : <span />}
            <p className="hidden lg:block text-xs text-zinc-400">
              <kbd className="px-1.5 py-0.5 rounded bg-white/[0.08] text-zinc-300 font-mono">1-5</kbd> listen ·{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-white/[0.08] text-zinc-300 font-mono">Space</kbd> pause ·{' '}
              <kbd className="px-1.5 py-0.5 rounded bg-white/[0.08] text-zinc-300 font-mono">C</kbd> compare
            </p>
          </div>
        </section>
      )}

      {/* Everything else lives one tap away */}
      <details id="crowd-stats" className="group rounded-2xl border border-white/[0.08] bg-[#0e0e12]/80">
        <summary className="min-h-[48px] list-none cursor-pointer px-4 py-3 flex items-center justify-between gap-3 text-sm font-bold text-zinc-200 [&::-webkit-details-marker]:hidden">
          <span className="flex items-center gap-2">
            <Flame className="w-4 h-4 text-rose-400" aria-hidden="true" />
            Crowd and album stats
            <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-xs text-zinc-300">Hype {crowdHype.score}%</span>
          </span>
          <ChevronDown className="w-4 h-4 text-zinc-400 transition-transform group-open:rotate-180" aria-hidden="true" />
        </summary>
        <div className="px-3 pb-3 flex flex-col gap-3">
          <DraftTelemetryBar />
          <div className="grid grid-cols-1 lg:grid-cols-3 gap-2.5 items-stretch">
            <div className="lg:col-span-2">
              <CrowdStageVisualizer
                crowdHype={crowdHype}
                hoveredCandidate={hoveredCandidate}
                draftedTracks={draftedTracks}
                currentSlot={currentSlot}
                activeSynergies={activeSynergies}
              />
            </div>
            <div className="lg:col-span-1 flex flex-col gap-2">
              <SynergyDisplay synergies={activeSynergies} />
              <AuxHypeMeter crowdHype={crowdHype} />
            </div>
          </div>
        </div>
      </details>

      {surpriseOpen && surprise && (
        <div onClick={handleSurpriseBackdrop} className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/85 animate-fade-in">
          <div ref={surpriseRef} {...surpriseModalProps} aria-labelledby="surprise-title" className="relative w-full max-w-sm rounded-3xl border border-amber-500/30 bg-[#121216] p-5 text-center shadow-2xl shadow-black/80">
            <button type="button" onClick={closeSurprise} aria-label="Close" className="absolute top-3 right-3 z-10 flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.08] bg-black/60 text-zinc-200 hover:text-white cursor-pointer">
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
            <button type="button" onClick={() => toggleSong(surprise)} aria-label={`${isSongPlaying(surprise.id) ? 'Pause' : 'Play'} ${surprise.title}`} className="relative mx-auto block w-3/4 aspect-square overflow-hidden rounded-2xl cursor-pointer">
              <SongCover song={surprise} sizes="280px" />
              <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                <span className="flex h-14 w-14 items-center justify-center rounded-full bg-white text-black shadow-xl">
                  {isSongActive(surprise.id) && isLoading ? <Loader2 className="w-6 h-6 animate-spin" aria-hidden="true" /> : isSongPlaying(surprise.id) ? <Pause className="w-6 h-6 fill-current" aria-hidden="true" /> : <Play className="ml-0.5 w-6 h-6 fill-current" aria-hidden="true" />}
                </span>
              </span>
            </button>
            <h3 id="surprise-title" className="mt-4 text-xl font-black text-white line-clamp-2">{surprise.title}</h3>
            <p className="text-sm font-semibold text-zinc-300">{surprise.rawArtistString}</p>
            <p className="mt-1 flex items-center justify-center gap-1 text-sm font-bold text-zinc-200"><Flame className="w-4 h-4 text-rose-400" aria-hidden="true" /> {surprise.energy}%</p>
            <button
              type="button"
              onClick={() => { setSurpriseOpen(false); handleDraftSong(surprise, true); }}
              className="mt-4 min-h-14 w-full rounded-xl bg-white hover:bg-zinc-200 text-black text-base font-black flex items-center justify-center gap-2 cursor-pointer transition active:scale-95"
            >
              <Plus className="w-5 h-5 stroke-[2.5]" aria-hidden="true" />
              <span>{maxPrice !== undefined ? `Pick for $${getSongBudgetPrice(surprise)}` : 'Pick it'}</span>
            </button>
          </div>
        </div>
      )}

      {/* A/B Face-off Comparison Modal */}
      {(() => {
        const activeSongs: [Song, Song] | null =
          compareSelection.length >= 2
            ? [compareSelection[0], compareSelection[1]]
            : currentOptions.length >= 2
            ? [currentOptions[0], currentOptions[1]]
            : null;

        if (!activeSongs || !isCompareOpen) return null;

        return (
          <CompareModal
            isOpen={isCompareOpen}
            onClose={() => setIsCompareOpen(false)}
            songs={activeSongs}
            slot={currentSlot}
            maxPrice={maxPrice}
            onSelectSong={handleDraftSong}
          />
        );
      })()}
    </div>
  );
};
