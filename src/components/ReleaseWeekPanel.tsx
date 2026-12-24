'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Crown, Disc3, Swords, TrendingUp, Trophy } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useDraftStore } from '@/store/useDraftStore';
import { simulateRelease, DAY_LABELS } from '@/lib/firstWeek/releaseSim';
import { trendForSeed } from '@/lib/firstWeek/weeklyTrend';
import { formatUnits, LADDER_MILESTONES } from '@/lib/firstWeek/ladder';
import { RIVALS } from '@/lib/firstWeek/rivals';
import { resultsHeadline } from '@/lib/firstWeek/resultsHeadline';
import { buildChallengeInvite } from '@/lib/challengeInvite';
import { getCategoryLabel } from '@/lib/firstWeek/categories';
import { dailySeedDate } from '@/lib/dailyDrop';
import { siteBaseUrl } from '@/lib/siteUrl';
import { readChallengeTarget } from '@/lib/firstWeek/weekOneChallenge';

export interface ReleaseSummary {
  /** Overall score, 0 to 10. */
  score: number;
  grade: string;
  personaTitle: string;
  personaTagline?: string;
}

function prefersReducedMotion() {
  return typeof window !== 'undefined' && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** The player's simulated release week (and the rival's), shared by the results screen. */
export function useFirstWeekRelease() {
  const { draftedTracks, evaluationResult, opponentDraftedTracks, opponentEvaluationResult, rivalId, ruleCardIds, mysteryRoundIndex, releaseSeed, gameMode } = useDraftStore(useShallow((s) => ({ draftedTracks: s.draftedTracks, evaluationResult: s.evaluationResult, opponentDraftedTracks: s.opponentDraftedTracks, opponentEvaluationResult: s.opponentEvaluationResult, rivalId: s.rivalId, ruleCardIds: s.ruleCardIds, mysteryRoundIndex: s.mysteryRoundIndex, releaseSeed: s.releaseSeed, gameMode: s.gameMode })));

  const trend = useMemo(() => trendForSeed(releaseSeed), [releaseSeed]);

  const release = useMemo(() => {
    if (!evaluationResult) return null;
    return simulateRelease({ tracks: draftedTracks, evaluation: evaluationResult, ruleCards: ruleCardIds, mysteryRoundIndex, trend, seedKey: releaseSeed });
  }, [draftedTracks, evaluationResult, ruleCardIds, mysteryRoundIndex, trend, releaseSeed]);

  const rival = useMemo(() => {
    if (gameMode !== 'draft' || !opponentEvaluationResult || opponentDraftedTracks.length === 0) return null;
    const result = simulateRelease({
      tracks: opponentDraftedTracks,
      evaluation: opponentEvaluationResult,
      ruleCards: ruleCardIds,
      mysteryRoundIndex: null,
      trend,
      seedKey: `${releaseSeed}::rival`,
    });
    return { name: RIVALS[rivalId]?.name ?? 'Your rival', units: result.finalUnits };
  }, [gameMode, opponentEvaluationResult, opponentDraftedTracks, ruleCardIds, trend, releaseSeed, rivalId]);

  return { release, rival, trend };
}

/** The "beat my week one" link for the current draft, or null when the draft can't be replayed. */
export function useWeekOneChallengeLink(units: number | null | undefined): () => string | null {
  const { gameMode, draftSeed, difficulty, selectedEra, challengeTheme, playerAlias } = useDraftStore(useShallow((s) => ({ gameMode: s.gameMode, draftSeed: s.draftSeed, difficulty: s.difficulty, selectedEra: s.selectedEra, challengeTheme: s.challengeTheme, playerAlias: s.playerAlias })));
  return () => {
    const base = siteBaseUrl();
    if (!draftSeed || !units) return null;
    return buildChallengeInvite(base, { seed: draftSeed, mode: gameMode, difficulty, era: selectedEra, theme: challengeTheme, toBeat: units, from: playerAlias });
  };
}

export const ReleaseWeekPanel: React.FC<{ summary?: ReleaseSummary; onChallenge?: () => void }> = ({ summary, onChallenge }) => {
  const { draftSeed, challengeTheme } = useDraftStore(useShallow((s) => ({ draftSeed: s.draftSeed, challengeTheme: s.challengeTheme })));
  const { release, rival, trend } = useFirstWeekRelease();
  const [friendTarget] = useState(() => readChallengeTarget(draftSeed));

  // Drop animation: reveal one day at a time.
  const [daysShown, setDaysShown] = useState(() => (prefersReducedMotion() ? 7 : 0));
  useEffect(() => {
    if (!release || daysShown >= 7) return;
    const timer = setTimeout(() => setDaysShown((days) => days + 1), daysShown === 0 ? 500 : 420);
    return () => clearTimeout(timer);
  }, [release, daysShown]);

  const [showDetails, setShowDetails] = useState(false);

  if (!release) return null;

  const revealed = release.dailyUnits.slice(0, daysShown).reduce((sum, units) => sum + units, 0);
  const done = daysShown >= 7;
  const peak = Math.max(1, ...release.dailyUnits);
  const rangeSpan = Math.max(1, release.high - release.low);
  const markerLeft = Math.min(100, Math.max(0, ((release.finalUnits - release.low) / rangeSpan) * 100));
  const ladderTop = LADDER_MILESTONES[LADDER_MILESTONES.length - 1].units;
  const categoryLabel = getCategoryLabel(challengeTheme);
  const isDaily = draftSeed?.startsWith('DAILY-') ?? false;
  // The date is on it, so friends in different time zones can tell they played the same songs.
  const dailyDate = dailySeedDate(draftSeed);
  const label = isDaily ? `Daily Drop${dailyDate ? ` · ${dailyDate.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })}` : ''}` : categoryLabel;
  const headline = resultsHeadline({ units: release.finalUnits, milestoneLabel: release.milestone.label, rival, friend: friendTarget });

  const chart = (
    <div className="grid grid-cols-7 gap-2 items-end h-32" role="img" aria-label={`Units per day: ${release.dailyUnits.map((units, index) => `${DAY_LABELS[index]} ${formatUnits(units)}`).join(', ')}`}>
      {release.dailyUnits.map((units, index) => (
        <div key={DAY_LABELS[index]} className="flex flex-col items-center gap-1 h-full justify-end">
          <div
            className={`w-full rounded-t-lg transition-all duration-500 ${index === 0 ? 'bg-rose-500' : 'bg-white/50'}`}
            style={{ height: index < daysShown ? `${Math.max(4, (units / peak) * 100)}%` : '0%' }}
          />
          <span className="text-[10px] font-bold text-zinc-500">{DAY_LABELS[index]}</span>
        </div>
      ))}
    </div>
  );

  return (
    <section aria-label="First week results" className="rounded-3xl border border-white/[0.1] bg-[#121218]/95 p-5 sm:p-7 shadow-2xl flex flex-col gap-5">
      <header className="flex flex-col gap-1 text-center items-center">
        <span className="flex items-center gap-2 text-[11px] font-black uppercase tracking-[0.25em] text-rose-400">
          <Disc3 className={`w-4 h-4 ${done ? '' : 'animate-spin'}`} aria-hidden="true" />
          {done ? 'Your first week is in' : 'Release week in progress'}
        </span>
        {label && <span className="text-xs font-semibold text-zinc-400">{label}</span>}
      </header>

      <div className="text-center" aria-live="polite">
        <div className="text-6xl sm:text-7xl font-black tracking-tight text-white tabular-nums">
          {formatUnits(done ? release.finalUnits : revealed)}
        </div>
        <div className="mt-1 text-sm font-bold text-zinc-400">units in week one</div>
        {done && (
          <div className="mt-3 flex flex-col items-center gap-1">
            <h2 className={`flex items-center gap-2 text-xl sm:text-2xl font-black ${headline.tone === 'win' ? 'text-emerald-300' : headline.tone === 'loss' ? 'text-amber-300' : 'text-white'}`}>
              {headline.tone === 'win' && <Trophy className="w-5 h-5 flex-shrink-0" aria-hidden="true" />}
              {headline.title}
            </h2>
            {headline.detail && <p className="text-xs font-bold text-zinc-400">{headline.detail}</p>}
          </div>
        )}
      </div>

      {!done && chart}

      {done && (
        <>
          {summary && (
            <div className="grid grid-cols-2 gap-2">
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3 text-center">
                <div className="text-[11px] font-bold uppercase tracking-wider text-zinc-400">Album score</div>
                <div className="mt-1 text-2xl font-black text-white tabular-nums">
                  {summary.score.toFixed(1)}<span className="text-sm font-bold text-zinc-500"> / 10</span>
                </div>
              </div>
              <div className="rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3 text-center">
                <div className="flex items-center justify-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-zinc-400">
                  <Crown className="w-3.5 h-3.5 text-amber-400" aria-hidden="true" />
                  Your style
                </div>
                <div className="mt-1 text-base font-black text-white leading-tight">{summary.personaTitle}</div>
              </div>
            </div>
          )}

          {/* The one way to share: a challenge with the same songs and this number to beat */}
          {onChallenge && (
            <button
              type="button"
              onClick={onChallenge}
              className="min-h-[48px] w-full rounded-full bg-white px-5 py-3 text-sm font-black text-black hover:bg-zinc-200 active:scale-95 transition flex items-center justify-center gap-2 cursor-pointer"
            >
              <Swords className="w-4 h-4 text-rose-500" aria-hidden="true" />
              Challenge a friend to beat {formatUnits(release.finalUnits)}
            </button>
          )}

          {/* Details, collapsed */}
          <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02]">
            <button
              type="button"
              onClick={() => setShowDetails((open) => !open)}
              aria-expanded={showDetails}
              className="w-full min-h-[44px] px-4 py-3 flex items-center justify-between gap-3 text-left text-sm font-black text-white cursor-pointer"
            >
              <span>How your week went</span>
              {showDetails ? <ChevronUp className="w-4 h-4 text-zinc-400" aria-hidden="true" /> : <ChevronDown className="w-4 h-4 text-zinc-400" aria-hidden="true" />}
            </button>
            {showDetails && (
              <div className="px-4 pb-4 flex flex-col gap-6">
                {chart}

                {/* Range */}
                <div>
                  <div className="flex justify-between text-[11px] font-bold text-zinc-400">
                    <span>{formatUnits(release.low)}</span>
                    <span>Projected range</span>
                    <span>{formatUnits(release.high)}</span>
                  </div>
                  <div className="relative mt-1.5 h-2 rounded-full bg-white/[0.08]">
                    <div className="absolute top-1/2 -translate-y-1/2 w-3.5 h-3.5 rounded-full bg-white border-2 border-rose-500" style={{ left: `calc(${markerLeft}% - 7px)` }} />
                  </div>
                  <p className="mt-2 text-[11px] text-zinc-500">The crowd decides where you land inside the range.</p>
                </div>

                {/* Why */}
                <div>
                  <h3 className="text-sm font-black text-white mb-2">Why it sold</h3>
                  <ul className="flex flex-col gap-1.5">
                    {release.reasons.map((reason) => (
                      <li key={reason.label} className="flex justify-between gap-3 text-xs">
                        <span className="text-zinc-300">{reason.label}</span>
                        <span className={`font-black tabular-nums ${reason.units >= 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
                          {reason.units >= 0 ? '+' : '−'}{formatUnits(Math.abs(reason.units))}
                        </span>
                      </li>
                    ))}
                  </ul>
                  <p className="mt-2 flex items-center gap-1.5 text-[11px] text-zinc-500">
                    <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                    This week: {trend.name}. {release.trendNote}
                  </p>
                </div>

                {/* Ladder */}
                <div>
                  <div className="flex justify-between text-xs font-bold">
                    <span className="text-zinc-300">{release.milestone.label}</span>
                    {release.nextMilestone && (
                      <span className="text-zinc-500">
                        {formatUnits(release.nextMilestone.units - release.finalUnits)} to {release.nextMilestone.label}
                      </span>
                    )}
                  </div>
                  <div className="mt-1.5 h-2 rounded-full bg-white/[0.08] overflow-hidden">
                    <div className="h-full bg-gradient-to-r from-rose-500 to-amber-400" style={{ width: `${Math.min(100, (release.finalUnits / ladderTop) * 100)}%` }} />
                  </div>
                </div>
              </div>
            )}
          </div>
        </>
      )}
    </section>
  );
};
