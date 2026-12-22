'use client';

import React, { useState } from 'react';
import { Disc, Disc3, DollarSign, EyeOff, Flame, Sparkles, Swords, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import type { ChallengeTheme, DifficultyTier, GameMode } from '@/types/draft';
import { useDraftStore } from '@/store/useDraftStore';
import { useModalA11y } from '@/hooks/useModalA11y';
import { CATEGORIES } from '@/lib/firstWeek/categories';

interface ModeSelectorModalProps {
  isOpen: boolean;
  onClose: () => void;
  /** Nothing changes until this: looking around never touches the album being made. */
  onStart: (mode: GameMode, theme: ChallengeTheme, difficulty: DifficultyTier) => void;
}

const MODES = [
  { id: 'draft', name: 'Draft', detail: '7 songs vs a rival', icon: Swords },
  { id: 'ep', name: 'EP', detail: '7 songs, solo', icon: Disc },
  { id: 'album', name: 'Album', detail: '14 songs, solo', icon: Disc3 },
  { id: 'budget', name: '$15 Budget', detail: '5 songs, spend smart', icon: DollarSign },
] as const;

const LEVELS = [
  { id: 'standard', name: 'Normal', detail: '2 or 3 swaps', icon: Sparkles },
  { id: 'veteran', name: 'Hard', detail: '1 swap', icon: Flame },
  { id: 'hardcore', name: 'Expert', detail: 'Energy hidden', icon: EyeOff },
] as const;

const tile = (on: boolean) => `min-h-[72px] rounded-2xl border p-3 text-left transition cursor-pointer active:scale-[0.98] ${on ? 'border-rose-400/70 bg-rose-400/10' : 'border-white/10 bg-white/[0.03] hover:border-white/30'}`;

export const ModeSelectorModal: React.FC<ModeSelectorModalProps> = ({ isOpen, onClose, onStart }) => {
  const saved = useDraftStore(useShallow((s) => ({ gameMode: s.gameMode, difficulty: s.difficulty, challengeTheme: s.challengeTheme })));
  const [mode, setMode] = useState<GameMode>(saved.gameMode);
  const [difficulty, setDifficulty] = useState<DifficultyTier>(saved.difficulty);
  const [chosen, setTheme] = useState<ChallengeTheme>(saved.challengeTheme);
  const { modalRef, handleBackdropClick, modalProps } = useModalA11y({ isOpen, onClose });
  if (!isOpen) return null;

  // Fourteen spots need more 90s songs than the catalog has.
  const categories = CATEGORIES.filter((item) => mode !== 'album' || item.id !== 'era-90s');
  const theme = categories.some((item) => item.id === chosen) ? chosen : 'standard';

  return (
    <div onClick={handleBackdropClick} className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-black/85 sm:p-4 animate-fade-in">
      <div ref={modalRef} {...modalProps} aria-labelledby="format-title" className="flex max-h-[92dvh] w-full max-w-xl flex-col gap-5 overflow-y-auto rounded-t-3xl border border-white/[0.08] bg-[#0e0e12] p-5 sm:rounded-3xl">
        <div className="flex items-center justify-between">
          <h2 id="format-title" className="text-2xl font-black text-white">New album</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="flex h-11 w-11 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.06] text-zinc-300 hover:text-white cursor-pointer">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-bold text-zinc-300">Format</legend>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {MODES.map(({ id, name, detail, icon: Icon }) => (
              <button key={id} type="button" aria-pressed={mode === id} onClick={() => setMode(id)} className={tile(mode === id)}>
                <Icon className="mb-1.5 h-5 w-5 text-rose-400" aria-hidden="true" />
                <span className="block text-base font-black text-white">{name}</span>
                <span className="block text-xs text-zinc-300">{detail}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-bold text-zinc-300">Songs</legend>
          <div className="flex flex-wrap gap-2">
            {categories.map((item) => (
              <button key={item.id} type="button" aria-pressed={theme === item.id} onClick={() => setTheme(item.id)} className={`min-h-11 rounded-full border px-3.5 text-sm font-bold transition cursor-pointer active:scale-95 ${theme === item.id ? 'border-white bg-white text-black' : 'border-white/10 bg-white/[0.04] text-zinc-200 hover:border-white/30'}`}>
                {item.label}
              </button>
            ))}
          </div>
        </fieldset>

        <fieldset className="min-w-0">
          <legend className="mb-2 text-sm font-bold text-zinc-300">Level</legend>
          <div className="grid grid-cols-3 gap-2">
            {LEVELS.map(({ id, name, detail, icon: Icon }) => (
              <button key={id} type="button" aria-pressed={difficulty === id} onClick={() => setDifficulty(id)} className={tile(difficulty === id)}>
                <Icon className="mb-1 h-4 w-4 text-amber-300" aria-hidden="true" />
                <span className="block text-sm font-black text-white">{name}</span>
                <span className="block text-xs text-zinc-300">{detail}</span>
              </button>
            ))}
          </div>
        </fieldset>

        <button type="button" onClick={() => { onClose(); onStart(mode, theme, difficulty); }} className="min-h-14 rounded-full bg-white text-lg font-black text-black hover:bg-zinc-200 active:scale-[0.98] cursor-pointer">
          Start
        </button>
      </div>
    </div>
  );
};
