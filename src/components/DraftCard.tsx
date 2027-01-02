'use client';

import React from 'react';
import { Song } from '@/types/draft';
import { useShallow } from 'zustand/react/shallow';
import { useDraftStore } from '@/store/useDraftStore';
import { useSnippetAudio } from '@/hooks/useSnippetAudio';
import { Play, Pause, Flame, AlertTriangle, Plus, ExternalLink, Maximize2, GitCompare, Loader2 } from 'lucide-react';
import {
  playHoverSound,
  playDraftLockSound,
} from '@/lib/audioEngine';
import { getSongBudgetPrice } from '@/lib/budgetEngine';
import { getAppleMusicUrl } from '@/lib/musicBridge';
import { SONG_CLIPS } from '@/lib/realMedia';
import { SongCover } from './SongCover';

interface DraftCardProps {
  song: Song;
  candidateIndex?: number;
  /** Budget mode: the most a pick can cost right now. */
  maxPrice?: number;
  onDraft: (song: Song) => void;
  onCompareToggle?: (song: Song) => void;
  isComparing?: boolean;
  onHoverCandidate?: (song: Song | null) => void;
}

const COVER = 'relative block w-16 h-16 sm:w-24 sm:h-24 lg:w-full lg:h-auto lg:aspect-square flex-shrink-0 rounded-xl overflow-hidden bg-zinc-900 border border-white/10 shadow-lg shadow-black/50';

export const DraftCard: React.FC<DraftCardProps> = ({
  song,
  candidateIndex,
  maxPrice,
  onDraft,
  onCompareToggle,
  isComparing = false,
  onHoverCandidate,
}) => {
  const { audioEnabled, monopolyReport, setActivePlayingSongId, openRealSongPlayer, gameMode, mysteryRoundIndex, currentRoundIndex } = useDraftStore(useShallow((s) => ({ audioEnabled: s.audioEnabled, monopolyReport: s.monopolyReport, setActivePlayingSongId: s.setActivePlayingSongId, openRealSongPlayer: s.openRealSongPlayer, gameMode: s.gameMode, mysteryRoundIndex: s.mysteryRoundIndex, currentRoundIndex: s.currentRoundIndex })));
  // Snippet Round: titles, artists and covers stay hidden until the pick.
  const isMystery = mysteryRoundIndex !== null && mysteryRoundIndex === currentRoundIndex;
  const mysteryName = `Mystery track ${candidateIndex !== undefined ? candidateIndex + 1 : ''}`.trim();
  const displayTitle = isMystery ? mysteryName : song.title;

  const {
    isSongPlaying,
    isSongActive,
    toggleSong,
    progressPercent,
    isLoading,
    error,
    stop,
  } = useSnippetAudio();

  const isPlaying = isSongPlaying(song.id);
  const isActive = isSongActive(song.id);

  const songPrice = getSongBudgetPrice(song);
  const isOverBudget = maxPrice !== undefined && songPrice > maxPrice;

  // Solo Monopoly calculations
  const currentSoloCount = monopolyReport.artistCounts[song.artist]?.solo || 0;
  const hasMonopolyWarning = !isMystery && currentSoloCount >= 1;

  const handleSnippetToggle = (e: React.MouseEvent) => {
    e.stopPropagation();
    toggleSong(song);
  };

  const handleOpenModal = (e: React.MouseEvent) => {
    e.stopPropagation();
    stop();
    openRealSongPlayer(song);
  };

  const handleCompare = (e: React.MouseEvent) => {
    e.stopPropagation();
    onCompareToggle?.(song);
  };

  const handleDraftClick = () => {
    if (isOverBudget) return;
    stop();
    setActivePlayingSongId(null);
    playDraftLockSound(audioEnabled);
    onDraft(song);
  };

  // Fit % and the "Best fit" badge stay hidden until after the pick (the round
  // header shows how the pick ranked); showing them made the game play itself.
  const insight = isMystery ? 'Play the snippet and pick by ear.' : song.flowInsight?.curatorInsight;

  return (
    <article
      aria-label={isMystery ? mysteryName : `${song.title} by ${song.artist}`}
      onMouseEnter={() => {
        playHoverSound(audioEnabled);
        onHoverCandidate?.(song);
      }}
      onMouseLeave={() => onHoverCandidate?.(null)}
      className={`group relative h-full rounded-2xl border px-2 py-1.5 lg:p-3 flex items-center gap-3 lg:flex-col lg:items-stretch overflow-hidden transition-colors duration-200 ${
        isPlaying
          ? 'bg-[#1a1622] border-rose-500/80 ring-1 ring-rose-500/40'
          : hasMonopolyWarning
          ? 'bg-[#1a1215] border-rose-900/70 hover:border-rose-500/60'
          : 'bg-[#141419] border-white/[0.08] hover:border-white/25 hover:bg-[#18181f]'
      }`}
    >
      <div className={`absolute inset-0 bg-gradient-to-br ${song.gradient} opacity-[0.12] pointer-events-none`} aria-hidden="true" />

      {/* Phones: cover, words and Pick on one line, so all five songs fit on the screen. */}
      {!SONG_CLIPS ? (
        <span className={COVER}><SongCover song={song} hidden={isMystery} sizes="(min-width: 1024px) 240px, 96px" /></span>
      ) : (
      <button
        type="button"
        onClick={handleSnippetToggle}
        aria-label={isPlaying ? `Pause snippet for ${displayTitle}` : `Play snippet for ${displayTitle}`}
        className={`${COVER} cursor-pointer`}
      >
        <SongCover song={song} hidden={isMystery} sizes="(min-width: 1024px) 240px, 96px" />
        <span className="absolute inset-0 flex items-center justify-center bg-black/20 group-hover:bg-black/10 transition-colors">
          <span className={`flex items-center justify-center rounded-full shadow-xl w-9 h-9 lg:w-12 lg:h-12 transition-transform group-hover:scale-105 ${isPlaying ? 'bg-rose-500 text-white' : 'bg-white/90 text-black'}`}>
            {isLoading && isActive ? (
              <Loader2 className="w-5 h-5 animate-spin" aria-hidden="true" />
            ) : isPlaying ? (
              <Pause className="w-4 h-4 fill-current" aria-hidden="true" />
            ) : (
              <Play className="w-4 h-4 fill-current ml-0.5" aria-hidden="true" />
            )}
          </span>
        </span>
      </button>
      )}

      <div className="relative min-w-0 flex-1 flex flex-col gap-0.5">
        <h3 className="text-base font-black text-white leading-tight line-clamp-2">{displayTitle}</h3>
        <p className="text-sm text-zinc-300 truncate">
          {isMystery ? song.genre : song.artist}
          {!isMystery && song.featuredArtists.length > 0 && (
            <span className="text-zinc-400"> ft. {song.featuredArtists.join(', ')}</span>
          )}
        </p>
        <div className="mt-1 flex flex-wrap items-center gap-1.5 text-xs font-bold">
          {gameMode === 'budget' && (
            <span className={`rounded-full px-2 py-0.5 ${isOverBudget ? 'bg-rose-500/15 text-rose-300' : 'bg-emerald-500/15 text-emerald-300'}`}>
              {song.onSale ? '🏷️ ' : ''}{songPrice === 0 ? 'Free' : `$${songPrice}`}{song.onSale ? ' sale' : ''}
            </span>
          )}
          {!isMystery && (
            <span className="rounded-full bg-amber-300 px-2 py-0.5 text-black" title="How well known the song is. Famous songs sell more.">
              Fame {song.recognition}
            </span>
          )}
          <span className="flex items-center gap-1 rounded-full bg-white/[0.06] px-2 py-0.5 text-zinc-200" title="Energy">
            <Flame className="w-3 h-3 text-rose-400" aria-hidden="true" /> <span className="sr-only">Energy </span>{song.energy}%
          </span>
          {hasMonopolyWarning && (
            <span className="flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-rose-300" title="You already have a song by this artist. Another costs points.">
              <AlertTriangle className="w-3 h-3" aria-hidden="true" /> Same artist
            </span>
          )}
          {isActive && error && <span role="status" className="text-zinc-400">{error}</span>}
        </div>
      </div>

      {insight && (
        <p className="relative hidden lg:block text-xs leading-5 text-zinc-400 line-clamp-2">{insight}</p>
      )}

      {/* Actions */}
      <div className="relative flex flex-shrink-0 items-center gap-2 lg:mt-auto">
        {onCompareToggle && !isMystery && (
          <button
            type="button"
            onClick={handleCompare}
            aria-pressed={isComparing}
            title={isComparing ? 'Remove from compare' : 'Compare with another song'}
            aria-label={`Compare ${song.title}`}
            className={`hidden sm:flex h-11 w-11 flex-shrink-0 rounded-xl border items-center justify-center transition cursor-pointer ${
              isComparing ? 'bg-white text-black border-white' : 'bg-white/[0.04] border-white/[0.08] text-zinc-400 hover:text-white'
            }`}
          >
            <GitCompare className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
        {!SONG_CLIPS && !isMystery && (
          <a
            href={getAppleMusicUrl(song)}
            target="_blank"
            rel="noopener noreferrer"
            title="Hear it on Apple Music"
            aria-label={`Hear ${song.title} on Apple Music`}
            className="hidden lg:flex h-11 w-11 flex-shrink-0 rounded-xl border border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:text-white items-center justify-center transition"
          >
            <ExternalLink className="w-4 h-4" aria-hidden="true" />
          </a>
        )}
        {SONG_CLIPS && !isMystery && (
          <button
            type="button"
            onClick={handleOpenModal}
            title="Open the full song player"
            aria-label={`Open the full player for ${song.title}`}
            className="hidden lg:flex h-11 w-11 flex-shrink-0 rounded-xl border border-white/[0.08] bg-white/[0.04] text-zinc-400 hover:text-white items-center justify-center transition cursor-pointer"
          >
            <Maximize2 className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
        <button
          type="button"
          disabled={isOverBudget}
          onClick={handleDraftClick}
          aria-label={`Pick ${displayTitle}`}
          className={`h-12 lg:h-11 min-w-[68px] lg:flex-1 rounded-xl px-3 text-base lg:text-sm font-black flex items-center justify-center gap-1.5 transition active:scale-95 cursor-pointer ${
            isOverBudget
              ? 'bg-zinc-800 text-zinc-400 cursor-not-allowed'
              : hasMonopolyWarning
              ? 'bg-rose-600 hover:bg-rose-500 text-white'
              : 'bg-white hover:bg-zinc-200 text-black'
          }`}
        >
          <Plus className="hidden lg:block w-4 h-4 stroke-[2.5]" aria-hidden="true" />
          <span>{isOverBudget ? 'Too much' : 'Pick'}</span>
        </button>
      </div>

      {isPlaying && (
        <div className="absolute bottom-0 left-0 right-0 h-1 bg-black/60" aria-hidden="true">
          <div style={{ width: `${progressPercent}%` }} className="h-full bg-rose-500 transition-all duration-150" />
        </div>
      )}
    </article>
  );
};
