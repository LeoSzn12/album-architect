'use client';

import React from 'react';
import Link from 'next/link';
import { useShallow } from 'zustand/react/shallow';
import { useDraftStore } from '@/store/useDraftStore';
import { Disc3, Zap, Trophy, Swords, ChevronRight, Check, DollarSign, Disc, Headphones, ListMusic, TrendingUp, Play } from 'lucide-react';
import { playDraftLockSound, playHoverSound } from '@/lib/audioEngine';
import { DailyDropHero } from './DailyDropHero';
import { CATEGORIES } from '@/lib/firstWeek/categories';
import type { ChallengeTheme, GameMode } from '@/types/draft';
import { ALBUM_SLOTS, BUDGET_SLOTS, DRAFT_SLOTS, EP_SLOTS } from '@/data/slots';
import { SONG_CLIPS } from '@/lib/realMedia';
import { SongCover } from './SongCover';
import { OutsellReturn } from './biddingWar/outsellReturn';

interface LandingScreenProps {
  onStart: (theme: ChallengeTheme, mode: GameMode) => void;
  onStartDaily: () => void;
  /** Back to the album being made, when there is one. */
  onContinue?: () => void;
  onOpenFriendsModal: () => void;
  onScrollToLeaderboard: () => void;
  onOpenHowToPlay?: () => void;
  /** Shown when a finished album is saved on this device. */
  onSeeLastAlbum?: () => void;
}

const SLOTS: Record<GameMode, typeof DRAFT_SLOTS> = { draft: DRAFT_SLOTS, ep: EP_SLOTS, album: ALBUM_SLOTS, budget: BUDGET_SLOTS };

/**
 * First-time experience screen.
 * Shows only when the player has not yet started a draft.
 * Goal: feel like a sport draft lobby — not a settings dashboard.
 */
export const LandingScreen: React.FC<LandingScreenProps> = ({
  onStart,
  onStartDaily,
  onContinue,
  onOpenFriendsModal,
  onScrollToLeaderboard,
  onOpenHowToPlay,
  onSeeLastAlbum,
}) => {
  const { audioEnabled, savedMode, savedSlots, challengeTheme, draftedTracks } = useDraftStore(useShallow((s) => ({ audioEnabled: s.audioEnabled, savedMode: s.gameMode, savedSlots: s.slots, challengeTheme: s.challengeTheme, draftedTracks: s.draftedTracks })));
  // Only a choice until Start is pressed, so looking at formats never touches a saved album.
  const [chosenMode, setGameMode] = React.useState<GameMode | null>(null);
  const gameMode = chosenMode ?? savedMode;
  const slots = SLOTS[gameMode];
  const projectLabel = gameMode === 'draft' ? 'Draft' : gameMode === 'ep' ? 'EP' : gameMode === 'budget' ? '$15 Budget' : 'Album';
  const isBuilder = gameMode !== 'draft';
  // Fourteen spots need more 90s songs than the catalog has.
  const categories = CATEGORIES.filter((item) => gameMode !== 'album' || item.id !== 'era-90s');
  const [picked, setCategory] = React.useState<ChallengeTheme | null>(null);
  const chosen = picked ?? challengeTheme;
  const category = categories.some((item) => item.id === chosen) ? chosen : 'standard';
  const categoryLabel = CATEGORIES.find((item) => item.id === category)?.label ?? 'Anything goes';
  const startLabel = category === 'standard' ? 'Draft an album' : `Draft a ${categoryLabel} album`;

  // The row scrolls sideways on phones: a category picked last time starts in view.
  const rowRef = React.useRef<HTMLDivElement>(null);
  React.useEffect(() => {
    const row = rowRef.current;
    const chip = row?.querySelector<HTMLElement>('[aria-pressed="true"]');
    if (row && chip && !picked) row.scrollLeft += chip.getBoundingClientRect().left - row.getBoundingClientRect().left - 16;
  }, [category, picked]);

  const handleStart = () => {
    playDraftLockSound(audioEnabled);
    onStart(category, gameMode);
  };

  const steps = [
    { title: SONG_CLIPS ? 'Listen' : 'See five songs', icon: SONG_CLIPS ? Headphones : ListMusic, color: 'from-violet-500 to-indigo-700' },
    { title: 'Pick a song', icon: Disc3, color: 'from-rose-500 to-rose-800' },
    { title: 'Drop it', icon: TrendingUp, color: 'from-emerald-500 to-teal-700' },
    { title: 'Beat a friend', icon: Swords, color: 'from-amber-500 to-orange-700' },
  ];

  return (
    <div className="w-full flex flex-col items-center gap-8 py-2 sm:py-10">
      <OutsellReturn className="self-start" />
      {/* Hero */}
      <section aria-labelledby="landing-title" className="flex w-full max-w-3xl flex-col items-center gap-5 text-center">
        <div className="hidden sm:flex h-16 w-16 items-center justify-center rounded-3xl border border-white/20 bg-gradient-to-br from-rose-600 via-rose-700 to-zinc-950 shadow-2xl shadow-rose-950/40">
          <Disc3 className="w-8 h-8 text-white animate-spin-slow" aria-hidden="true" />
        </div>

        <h1 id="landing-title" className="text-4xl font-black leading-[1.05] text-white sm:text-6xl tracking-tight">
          Draft it. Drop it.
          <br /><span className="text-rose-400">See how it sells.</span>
        </h1>

        <p className="max-w-md text-base leading-7 text-zinc-300 sm:text-lg">
          {isBuilder ? (
            <>Build a {slots.length}-track {projectLabel} from real songs, then see your first-week number.</>
          ) : (
            <>Pick 7 real songs against a rival. Drop the album. See how many you sell in week one.</>
          )}
        </p>

        {onContinue && (
          <button
            type="button"
            onClick={onContinue}
            className="flex w-full max-w-sm cursor-pointer items-center gap-3 rounded-2xl bg-white p-3 text-left text-black shadow-2xl transition-all hover:bg-zinc-200 active:scale-98"
          >
            <span className="flex -space-x-5">
              {draftedTracks.slice(-3).map((track) => (
                <span key={track.song.id} className="h-12 w-12 overflow-hidden rounded-xl border-2 border-white"><SongCover song={track.song} /></span>
              ))}
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-lg font-black leading-tight">Continue your album</span>
              <span className="block text-sm font-bold text-zinc-600">{draftedTracks.length} of {savedSlots.length} songs picked</span>
            </span>
            <Play className="h-6 w-6 flex-shrink-0 fill-current" aria-hidden="true" />
          </button>
        )}

        <button
          type="button"
          onClick={handleStart}
          className={`flex w-full max-w-sm min-h-14 cursor-pointer items-center justify-center gap-3 rounded-full px-8 py-4 text-lg font-black transition-all active:scale-98 ${
            onContinue ? 'border border-white/20 bg-white/[0.06] text-white hover:bg-white/[0.12]' : 'bg-white text-black shadow-2xl shadow-white/5 hover:bg-zinc-200'
          }`}
        >
          <Zap className="w-5 h-5 text-rose-500 fill-rose-500" aria-hidden="true" />
          <span>{startLabel}</span>
          <ChevronRight className="w-5 h-5 opacity-60" aria-hidden="true" />
        </button>
        <p className="-mt-2 text-xs font-medium text-zinc-400">Free · No account</p>

        <Link
          href="/artist/" prefetch={false}
          className="flex w-full max-w-sm min-h-12 items-center justify-between gap-3 rounded-2xl border border-rose-400/40 bg-rose-400/10 px-4 py-3 text-left transition hover:border-rose-300 active:scale-98"
        >
          <span>
            <span className="block text-xs font-black uppercase tracking-wide text-rose-300">Artist mode</span>
            <span className="block text-sm font-bold text-white">Two sides, one artist. Whose album sells more?</span>
          </span>
          <ChevronRight className="h-5 w-5 shrink-0 text-rose-300" aria-hidden="true" />
        </Link>

        <fieldset className="w-full min-w-0">
          <legend className="mb-2.5 w-full text-center text-sm font-bold text-zinc-300">Choose a category</legend>
          <div ref={rowRef} className="-mx-4 px-4 flex gap-2 overflow-x-auto scrollbar-none pb-1 sm:mx-0 sm:px-0 sm:flex-wrap sm:justify-center sm:overflow-visible">
            {categories.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-pressed={category === item.id}
                title={item.blurb}
                onClick={() => {
                  playHoverSound(audioEnabled);
                  setCategory(item.id);
                }}
                className={`min-h-[44px] flex-shrink-0 cursor-pointer rounded-full border px-4 text-sm font-bold whitespace-nowrap transition active:scale-95 ${
                  category === item.id
                    ? 'border-white bg-white text-black'
                    : 'border-white/10 bg-white/[0.04] text-zinc-300 hover:border-white/30 hover:text-white'
                }`}
              >
                {item.label}
              </button>
            ))}
          </div>
        </fieldset>

        <details className="w-full">
          <summary className="mx-auto w-fit cursor-pointer list-none rounded-full px-3 py-2 text-sm font-bold text-zinc-400 hover:text-white">
            More formats: EP, album, $15 budget
          </summary>
          <fieldset className="mt-3 grid w-full grid-cols-2 gap-3 text-left sm:grid-cols-4">
            <legend className="sr-only">Choose your format</legend>
            {([
              { id: 'draft', name: 'Draft Battle', detail: '7 picks vs a rival', icon: Swords },
              { id: 'ep', name: 'EP Builder', detail: 'A tight, focused project', icon: Disc },
              { id: 'album', name: 'Album Builder', detail: 'Build the full story', icon: Disc3 },
              { id: 'budget', name: '$15 Budget', detail: 'Make every dollar count', icon: DollarSign },
            ] as const).map(({ id, name, detail, icon: Icon }) => (
              <button key={id} type="button" aria-pressed={gameMode === id} onClick={() => setGameMode(id)}
                className={`relative cursor-pointer rounded-2xl border p-4 transition ${gameMode === id ? 'border-rose-400/70 bg-rose-400/10 shadow-lg shadow-rose-950/20' : 'border-white/10 bg-white/[0.03] hover:border-white/30 hover:bg-white/[0.06]'}`}>
                <Icon aria-hidden="true" className={`mb-3 h-5 w-5 ${gameMode === id ? 'text-rose-400' : 'text-zinc-400'}`} />
                {gameMode === id && <Check aria-hidden="true" className="absolute right-3 top-3 h-4 w-4 text-rose-400" />}
                <span className="block text-sm font-bold text-white">{name}</span>
                <span className="mt-1 block text-xs leading-5 text-zinc-400">{detail}</span>
              </button>
            ))}
          </fieldset>
        </details>
      </section>

      <div className="w-full max-w-3xl"><DailyDropHero onStart={onStartDaily} /></div>

      {/* How it works */}
      <section aria-labelledby="how-it-works" className="w-full max-w-3xl">
        <div className="mb-2 flex items-center justify-between gap-2">
          <h2 id="how-it-works" className="text-lg font-black text-white">How it works</h2>
          {onOpenHowToPlay && (
            <button
              type="button"
              onClick={() => {
                playHoverSound(audioEnabled);
                onOpenHowToPlay();
              }}
              className="min-h-[44px] px-2 text-sm font-bold text-zinc-300 hover:text-white flex items-center gap-1 cursor-pointer"
            >
              <span>Full rules</span>
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
          )}
        </div>
        <ol className="grid grid-cols-4 gap-2 sm:gap-3">
          {steps.map(({ title, icon: Icon, color }) => (
            <li key={title} className="text-center">
              <span className={`flex aspect-square items-center justify-center rounded-2xl bg-gradient-to-br sm:aspect-[2/1] ${color}`}>
                <Icon className="h-7 w-7 text-white sm:h-9 sm:w-9" aria-hidden="true" />
              </span>
              <span className="mt-1.5 block text-xs font-bold leading-tight text-white sm:text-sm">{title}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Secondary actions */}
      <div className="flex flex-wrap items-center justify-center gap-3">
        {onSeeLastAlbum && (
          <button
            type="button"
            onClick={onSeeLastAlbum}
            className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] px-5 py-2.5 text-sm font-bold text-zinc-200 hover:text-white transition active:scale-95"
          >
            <Disc className="w-4 h-4 text-zinc-300" aria-hidden="true" />
            <span>See your last album</span>
          </button>
        )}
        <button
          type="button"
          onClick={onOpenFriendsModal}
          className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] px-5 py-2.5 text-sm font-bold text-zinc-200 hover:text-white transition active:scale-95"
        >
          <Swords className="w-4 h-4 text-rose-400" aria-hidden="true" />
          <span>Play a friend&apos;s code</span>
        </button>
        <button
          type="button"
          onClick={onScrollToLeaderboard}
          className="flex min-h-11 cursor-pointer items-center gap-2 rounded-full border border-white/[0.08] bg-white/[0.04] hover:bg-white/[0.08] px-5 py-2.5 text-sm font-bold text-zinc-200 hover:text-white transition active:scale-95"
        >
          <Trophy className="w-4 h-4 text-amber-400" aria-hidden="true" />
          <span>Your top scores</span>
        </button>
      </div>
    </div>
  );
};
