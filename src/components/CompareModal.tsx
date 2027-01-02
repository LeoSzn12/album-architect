'use client';

import React from 'react';
import { AlertTriangle, Flame, Loader2, Pause, Play, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import type { Song, DraftSlot } from '@/types/draft';
import { useSnippetAudio } from '@/hooks/useSnippetAudio';
import { useModalA11y } from '@/hooks/useModalA11y';
import { useDraftStore } from '@/store/useDraftStore';
import { getSongBudgetPrice } from '@/lib/budgetEngine';
import { SONG_CLIPS } from '@/lib/realMedia';
import { SongCover } from './SongCover';

interface CompareModalProps {
  isOpen: boolean;
  onClose: () => void;
  songs: [Song, Song];
  slot?: DraftSlot;
  /** Budget mode: the most a pick can cost right now. */
  maxPrice?: number;
  onSelectSong: (song: Song) => void;
}

/** Two songs side by side: big sleeves (tap to play, with clips on), energy, and one button each. */
export const CompareModal: React.FC<CompareModalProps> = ({ isOpen, onClose, songs, slot, maxPrice, onSelectSong }) => {
  const { monopolyReport } = useDraftStore(useShallow((s) => ({ monopolyReport: s.monopolyReport })));
  const { isSongPlaying, isSongActive, isLoading, error, toggleSong, stop } = useSnippetAudio();
  const close = () => { stop(); onClose(); };
  const { modalRef, handleBackdropClick, modalProps } = useModalA11y({ isOpen, onClose: close });

  if (!isOpen) return null;

  return (
    <div onClick={handleBackdropClick} className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-6 bg-black/85 animate-fade-in">
      <div ref={modalRef} {...modalProps} aria-labelledby="compare-title" className="w-full max-w-2xl max-h-[92vh] overflow-y-auto rounded-3xl border border-white/[0.08] bg-[#0e0e12] p-4 sm:p-6 shadow-2xl">
        <div className="mb-4 flex items-center justify-between gap-3">
          <h2 id="compare-title" className="text-lg sm:text-xl font-black text-white">{slot ? `Which ${slot.name.toLowerCase()}?` : 'Which one?'}</h2>
          <button type="button" onClick={close} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.06] text-zinc-300 hover:text-white cursor-pointer">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:gap-5">
          {songs.map((song) => {
            const playing = isSongPlaying(song.id);
            const active = isSongActive(song.id);
            const price = getSongBudgetPrice(song);
            const tooMuch = maxPrice !== undefined && price > maxPrice;
            const sameArtist = (monopolyReport.artistCounts[song.artist]?.solo ?? 0) >= 1;
            return (
              <div key={song.id} className={`flex min-w-0 flex-col gap-3 rounded-2xl border p-3 ${playing ? 'border-rose-500/80 bg-[#1a1622]' : 'border-white/[0.08] bg-white/[0.03]'}`}>
                {!SONG_CLIPS ? (
                  <span className="block aspect-square w-full overflow-hidden rounded-xl"><SongCover song={song} sizes="320px" /></span>
                ) : (
                <button type="button" onClick={() => toggleSong(song)} aria-label={`${playing ? 'Pause' : 'Play'} ${song.title}`} className="relative aspect-square w-full overflow-hidden rounded-xl cursor-pointer">
                  <SongCover song={song} sizes="320px" />
                  <span className="absolute inset-0 flex items-center justify-center bg-black/20">
                    <span className={`flex h-12 w-12 items-center justify-center rounded-full shadow-xl ${playing ? 'bg-rose-500 text-white' : 'bg-white text-black'}`}>
                      {active && isLoading ? <Loader2 className="h-5 w-5 animate-spin" aria-hidden="true" /> : playing ? <Pause className="h-5 w-5 fill-current" aria-hidden="true" /> : <Play className="ml-0.5 h-5 w-5 fill-current" aria-hidden="true" />}
                    </span>
                  </span>
                </button>
                )}
                <div className="min-w-0">
                  <h3 className="line-clamp-2 text-base font-black leading-tight text-white">{song.title}</h3>
                  <p className="truncate text-sm text-zinc-300">{song.artist}</p>
                  {active && error && <p role="status" className="text-xs text-zinc-400">{error}</p>}
                </div>
                <div className="flex items-center gap-2 text-xs font-bold text-zinc-200">
                  <Flame className="h-3.5 w-3.5 flex-shrink-0 text-rose-400" aria-hidden="true" />
                  <span className="h-1.5 flex-1 overflow-hidden rounded-full bg-white/10" aria-hidden="true"><span className="block h-full rounded-full bg-rose-500" style={{ width: `${song.energy}%` }} /></span>
                  <span aria-label={`Energy ${song.energy}%`}>{song.energy}%</span>
                </div>
                {sameArtist && <p className="flex items-center gap-1 text-xs font-bold text-rose-300"><AlertTriangle className="h-3.5 w-3.5" aria-hidden="true" /> Same artist</p>}
                <button type="button" disabled={tooMuch} onClick={() => { onClose(); onSelectSong(song); }} className="mt-auto min-h-12 rounded-xl bg-white px-3 text-base font-black text-black transition hover:bg-zinc-200 active:scale-95 cursor-pointer disabled:cursor-not-allowed disabled:bg-zinc-800 disabled:text-zinc-400">
                  {maxPrice === undefined ? 'Pick' : tooMuch ? `$${price} is too much` : `Pick for $${price}`}
                </button>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
};
