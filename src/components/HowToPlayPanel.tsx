'use client';

import React from 'react';
import { SONG_CLIPS } from '@/lib/realMedia';
import { ArrowLeft, Dices, Disc3, Flame, Headphones, ListMusic, Play, Repeat2, Swords, TrendingUp, Trophy } from 'lucide-react';

interface HowToPlayPanelProps {
  onBackToDraft: () => void;
}

const STEPS = [
  SONG_CLIPS
    ? { icon: Headphones, color: 'from-violet-500 to-indigo-700', title: 'Listen', text: 'Tap a cover to hear it.' }
    : { icon: ListMusic, color: 'from-violet-500 to-indigo-700', title: 'See five songs', text: 'Five real songs every round.' },
  { icon: Disc3, color: 'from-rose-500 to-rose-800', title: 'Pick', text: 'One song a round, opener to closer.' },
  { icon: Swords, color: 'from-amber-500 to-orange-700', title: 'Beat your rival', text: 'They pick from the same songs.' },
  { icon: TrendingUp, color: 'from-emerald-500 to-teal-700', title: 'Release it', text: 'See what it sells in week one.' },
];

/** What the album score is made of; the same shares the score itself uses. */
const SCORE = [
  { label: 'Song fits the spot', share: 35 },
  { label: 'Songs flow together', share: 25 },
  { label: 'One clear sound', share: 20 },
  { label: 'Big songs', share: 20 },
];

const TIPS = [
  { icon: Flame, title: 'Match the energy', text: 'Each spot has a target.' },
  { icon: Repeat2, title: 'Mix up the artists', text: 'A second song by the same lead artist costs points. Features are free.' },
  { icon: Dices, title: 'Don\u2019t like the five?', text: 'New songs swaps them. Surprise adds one, once an album.' },
  { icon: Trophy, title: 'Challenge a friend', text: 'Your link gives them the same songs and your number to beat.' },
];

export const HowToPlayPanel: React.FC<HowToPlayPanelProps> = ({ onBackToDraft }) => (
  <div className="mx-auto flex w-full max-w-3xl flex-col gap-6 pb-12 pt-2 animate-fade-in">
    <div className="flex items-center gap-3">
      <button type="button" onClick={onBackToDraft} aria-label="Back" className="flex h-11 w-11 items-center justify-center rounded-xl border border-white/[0.08] bg-white/[0.06] text-zinc-200 hover:text-white cursor-pointer">
        <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      </button>
      <h1 className="text-3xl font-black tracking-tight text-white sm:text-4xl">How to play</h1>
    </div>

    <ol className="grid grid-cols-2 gap-3 sm:grid-cols-4">
      {STEPS.map(({ icon: Icon, color, title, text }) => (
        <li key={title} className="overflow-hidden rounded-2xl border border-white/[0.08] bg-white/[0.03]">
          <span className={`flex h-24 items-center justify-center bg-gradient-to-br ${color}`}><Icon className="h-10 w-10 text-white" aria-hidden="true" /></span>
          <span className="block p-3">
            <span className="block text-base font-black text-white">{title}</span>
            <span className="mt-0.5 block text-sm leading-snug text-zinc-300">{text}</span>
          </span>
        </li>
      ))}
    </ol>

    <section aria-labelledby="score-parts" className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-4">
      <h2 id="score-parts" className="text-lg font-black text-white">Your score</h2>
      <ul className="mt-3 flex flex-col gap-2.5">
        {SCORE.map(({ label, share }) => (
          <li key={label} className="grid grid-cols-[1fr_auto] items-center gap-x-3 gap-y-1 text-sm font-bold text-zinc-200">
            <span>{label}</span><span className="text-white">{share}%</span>
            <span className="col-span-2 h-2 overflow-hidden rounded-full bg-white/10" aria-hidden="true"><span className="block h-full rounded-full bg-rose-500" style={{ width: `${(share / 35) * 100}%` }} /></span>
          </li>
        ))}
      </ul>
    </section>

    <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      {TIPS.map(({ icon: Icon, title, text }) => (
        <li key={title} className="flex items-start gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3">
          <Icon className="mt-0.5 h-5 w-5 flex-shrink-0 text-rose-400" aria-hidden="true" />
          <span><span className="block text-sm font-black text-white">{title}</span><span className="block text-sm leading-snug text-zinc-300">{text}</span></span>
        </li>
      ))}
    </ul>

    <button type="button" onClick={onBackToDraft} className="mx-auto flex min-h-14 w-full max-w-sm items-center justify-center gap-2 rounded-full bg-white text-lg font-black text-black hover:bg-zinc-200 active:scale-95 cursor-pointer">
      <Play className="h-5 w-5 fill-current" aria-hidden="true" /> Play
    </button>
  </div>
);
