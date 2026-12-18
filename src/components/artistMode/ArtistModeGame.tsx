'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ChevronLeft, Loader2, Pause, Play, Trophy, VolumeX } from 'lucide-react';
import { ARTIST_CATALOGS, getArtistCatalog } from '@/data/artistCatalogs';
import { ARTIST_BUDGET, ARTIST_ROLES, maxAffordable, roleById, songPrice } from '@/lib/artistMode/rules';
import {
  budgetLeft,
  canAfford,
  chooseLeadSingle,
  finishMatch,
  isDraftDone,
  playerPick,
  roundsLeftAfter,
  songsForRound,
  startMatch,
  suggestions,
  type ArtistMatch,
  type ArtistMatchResult,
  type CpuLevel,
} from '@/lib/artistMode/session';
import type { ArtistPick, ArtistSong } from '@/lib/artistMode/types';
import { useSnippet, type SnippetStatus } from './useSnippet';

const LEVELS: { id: CpuLevel; label: string; detail: string }[] = [
  { id: 'easy', label: 'Easy', detail: 'Crate Digger' },
  { id: 'normal', label: 'Normal', detail: 'Hitmaker' },
  { id: 'hard', label: 'Hard', detail: 'Vibe Curator' },
];

const units = (value: number) => Math.round(value).toLocaleString('en-US');

function newSeed(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/** Artist mode: draft 7 songs from one artist on a $22 budget, then see who sells more in week one. */
export function ArtistModeGame() {
  const [artistId, setArtistId] = useState(ARTIST_CATALOGS[0].id);
  const [level, setLevel] = useState<CpuLevel>('normal');
  const [match, setMatch] = useState<ArtistMatch | null>(null);
  const [result, setResult] = useState<ArtistMatchResult | null>(null);
  const snippet = useSnippet();

  const start = (id = artistId) => {
    const catalog = getArtistCatalog(id);
    if (!catalog) return;
    snippet.stop();
    setResult(null);
    setMatch(startMatch(catalog, level, new Date(), newSeed()));
    window.scrollTo({ top: 0 });
  };

  const leave = () => {
    snippet.stop();
    setMatch(null);
    setResult(null);
  };

  return (
    <main className="min-h-screen bg-[#08080c] px-4 pb-16 pt-5 text-zinc-200 sm:px-6">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
        <nav className="flex items-center justify-between">
          {match ? (
            <button type="button" onClick={leave} className="flex min-h-11 items-center gap-1 text-sm font-bold text-zinc-400 hover:text-white">
              <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Change artist
            </button>
          ) : (
            <Link href="/" className="flex min-h-11 items-center gap-1 text-sm font-bold text-zinc-400 hover:text-white">
              <ChevronLeft className="h-4 w-4" aria-hidden="true" /> First Week
            </Link>
          )}
          <span className="text-xs font-bold uppercase tracking-widest text-rose-400">Artist mode · Beta</span>
        </nav>

        {!match && (
          <Setup artistId={artistId} setArtistId={setArtistId} level={level} setLevel={setLevel} onStart={() => start()} />
        )}
        {match && !isDraftDone(match) && <DraftRound match={match} setMatch={setMatch} snippet={snippet} />}
        {match && isDraftDone(match) && !result && (
          <LeadSinglePick
            match={match}
            setMatch={setMatch}
            snippet={snippet}
            onDrop={() => {
              snippet.stop();
              setResult(finishMatch(match));
              window.scrollTo({ top: 0 });
            }}
          />
        )}
        {match && result && <Results match={match} result={result} onRematch={() => start(match.catalog.id)} onChange={leave} />}

        <p className="text-center text-[11px] text-zinc-600">
          Previews from Apple Music, or Deezer when Apple has none. Song ratings are game numbers.
        </p>
      </div>
    </main>
  );
}

function Setup({
  artistId,
  setArtistId,
  level,
  setLevel,
  onStart,
}: {
  artistId: string;
  setArtistId: (id: string) => void;
  level: CpuLevel;
  setLevel: (level: CpuLevel) => void;
  onStart: () => void;
}) {
  return (
    <section aria-labelledby="artist-title" className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 id="artist-title" className="text-3xl font-black leading-tight text-white sm:text-4xl">
          One artist. Seven songs. <span className="text-rose-400">${ARTIST_BUDGET} to spend.</span>
        </h1>
        <p className="text-[15px] leading-6 text-zinc-300">
          Draft an album from one artist&apos;s songs against the computer. Big hits cost more, so you can&apos;t
          have them all. Whoever sells more in the first week wins.
        </p>
      </header>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-bold text-zinc-300">Pick an artist</legend>
        {ARTIST_CATALOGS.map((catalog) => (
          <button
            key={catalog.id}
            type="button"
            aria-pressed={artistId === catalog.id}
            onClick={() => setArtistId(catalog.id)}
            className={`flex min-h-14 items-center justify-between rounded-2xl border px-4 py-3 text-left transition active:scale-[0.99] ${
              artistId === catalog.id ? 'border-rose-400/70 bg-rose-400/10' : 'border-white/10 bg-white/[0.03] hover:border-white/30'
            }`}
          >
            <span className="text-base font-black text-white">{catalog.name}</span>
            <span className="text-xs text-zinc-400">{catalog.songs.length} songs</span>
          </button>
        ))}
      </fieldset>

      <fieldset>
        <legend className="mb-2 text-sm font-bold text-zinc-300">Computer</legend>
        <div className="grid grid-cols-3 gap-2">
          {LEVELS.map((entry) => (
            <button
              key={entry.id}
              type="button"
              aria-pressed={level === entry.id}
              onClick={() => setLevel(entry.id)}
              className={`flex min-h-14 flex-col items-center justify-center rounded-2xl border px-2 py-2 transition ${
                level === entry.id ? 'border-white bg-white text-black' : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/30'
              }`}
            >
              <span className="text-sm font-black">{entry.label}</span>
              <span className={`text-[11px] ${level === entry.id ? 'text-black/60' : 'text-zinc-500'}`}>{entry.detail}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <button
        type="button"
        onClick={onStart}
        className="min-h-14 w-full rounded-full bg-white px-8 py-4 text-lg font-black text-black shadow-2xl transition hover:bg-zinc-200 active:scale-[0.98]"
      >
        Start the draft
      </button>
      <ol className="flex flex-col gap-1.5 text-sm text-zinc-400">
        <li>1. Each round fills one slot, from Intro to Outro. You and the computer take turns.</li>
        <li>2. Every song has a price. Money you don&apos;t spend goes into promotion.</li>
        <li>3. Pick your lead single, drop the album and see your first-week sales.</li>
      </ol>
    </section>
  );
}

function PlayButton({
  song,
  snippet,
}: {
  song: ArtistSong;
  snippet: ReturnType<typeof useSnippet>;
}) {
  const status: SnippetStatus = snippet.current.id === song.id ? snippet.current.status : 'idle';
  const label =
    status === 'playing' ? `Stop ${song.title}` : status === 'none' ? `No preview for ${song.title}` : `Play a preview of ${song.title}`;
  return (
    <button
      type="button"
      aria-label={label}
      title={status === 'none' ? 'No preview found' : undefined}
      onClick={() => snippet.toggle(song.id, song.title, song.artist)}
      className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-white hover:bg-white/10"
    >
      {status === 'loading' ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : status === 'playing' ? (
        <Pause className="h-4 w-4" aria-hidden="true" />
      ) : status === 'none' ? (
        <VolumeX className="h-4 w-4 text-zinc-500" aria-hidden="true" />
      ) : (
        <Play className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}

function SongRow({
  song,
  label,
  affordable,
  onPick,
  snippet,
  highlight,
}: {
  song: ArtistSong;
  label?: string;
  affordable: boolean;
  onPick: () => void;
  snippet: ReturnType<typeof useSnippet>;
  highlight?: boolean;
}) {
  return (
    <li
      className={`flex items-center gap-3 rounded-2xl border px-3 py-2.5 ${
        highlight ? 'border-rose-400/40 bg-rose-400/[0.07]' : 'border-white/[0.08] bg-white/[0.02]'
      } ${affordable ? '' : 'opacity-45'}`}
    >
      <PlayButton song={song} snippet={snippet} />
      <div className="min-w-0 flex-1">
        {label && <p className="text-[11px] font-bold uppercase tracking-wide text-rose-300">{label}</p>}
        <p className="truncate text-[15px] font-bold text-white">{song.title}</p>
        <p className="truncate text-xs text-zinc-400">
          {song.album} · {song.year}
          {song.features.length > 0 ? ` · with ${song.features.join(', ')}` : ''}
        </p>
      </div>
      <button
        type="button"
        disabled={!affordable}
        onClick={onPick}
        aria-label={`Pick ${song.title} for $${songPrice(song)}`}
        className="min-h-11 min-w-[4.5rem] flex-shrink-0 rounded-full bg-white px-3 text-sm font-black text-black transition hover:bg-zinc-200 active:scale-95 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-zinc-500"
      >
        ${songPrice(song)}
      </button>
    </li>
  );
}

function DraftRound({
  match,
  setMatch,
  snippet,
}: {
  match: ArtistMatch;
  setMatch: (match: ArtistMatch) => void;
  snippet: ReturnType<typeof useSnippet>;
}) {
  const [showAll, setShowAll] = useState(false);
  const role = ARTIST_ROLES[match.round];
  const recs = useMemo(() => suggestions(match), [match]);
  const songs = useMemo(() => songsForRound(match, showAll), [match, showAll]);
  const money = budgetLeft(match.player);
  const cap = maxAffordable(money, roundsLeftAfter(match.round));

  const pick = (song: ArtistSong) => {
    snippet.stop();
    setShowAll(false);
    setMatch(playerPick(match, song.id));
  };

  return (
    <section aria-labelledby="round-title" className="flex flex-col gap-4">
      <header className="sticky top-0 z-10 -mx-4 flex items-end justify-between gap-3 border-b border-white/[0.06] bg-[#08080c]/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div>
          <p className="text-xs font-bold text-zinc-400">
            {match.catalog.name} · Round {match.round + 1} of {ARTIST_ROLES.length}
          </p>
          <h1 id="round-title" className="text-2xl font-black text-white">{role.name}</h1>
        </div>
        <div className="text-right">
          <p className="text-2xl font-black text-white">${money}</p>
          <p className="text-[11px] text-zinc-400">up to ${cap} this round</p>
        </div>
      </header>

      {match.round === 0 && (
        <p className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100">
          <strong>{match.market.name}.</strong> {match.market.description}
        </p>
      )}

      {match.rivalJustTook.length > 0 && (
        <p className="rounded-2xl bg-white/[0.04] px-4 py-3 text-sm text-zinc-300" aria-live="polite">
          {match.cpu.name} took {match.rivalJustTook.map((entry) => `${entry.song.title} ($${songPrice(entry.song)})`).join(' and ')}.
        </p>
      )}

      <div>
        <h2 className="mb-2 text-sm font-bold text-zinc-300">Suggestions</h2>
        <ul className="flex flex-col gap-2">
          {recs.map((rec) => (
            <SongRow
              key={rec.song.id}
              song={rec.song}
              label={rec.label}
              affordable={canAfford(match, rec.song)}
              onPick={() => pick(rec.song)}
              snippet={snippet}
              highlight
            />
          ))}
        </ul>
      </div>

      <div>
        <h2 className="mb-2 text-sm font-bold text-zinc-300">
          {showAll ? 'Every song left' : `Songs that suit the ${role.name.toLowerCase()}`}
        </h2>
        <ul className="flex flex-col gap-2">
          {songs.map((song) => (
            <SongRow key={song.id} song={song} affordable={canAfford(match, song)} onPick={() => pick(song)} snippet={snippet} />
          ))}
        </ul>
        <button
          type="button"
          onClick={() => setShowAll((value) => !value)}
          className="mt-3 min-h-11 w-full rounded-full border border-white/10 text-sm font-bold text-zinc-300 hover:border-white/30 hover:text-white"
        >
          {showAll ? 'Show only songs that suit this slot' : 'Show every song left'}
        </button>
      </div>

      <AlbumSoFar picks={match.player} />
    </section>
  );
}

function AlbumSoFar({ picks }: { picks: ArtistPick[] }) {
  return (
    <details className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3" open={picks.length > 0}>
      <summary className="cursor-pointer text-sm font-bold text-zinc-300">Your album so far</summary>
      <ol className="mt-2 flex flex-col gap-1 text-sm">
        {ARTIST_ROLES.map((role) => {
          const pick = picks.find((entry) => entry.role === role.id);
          return (
            <li key={role.id} className="flex justify-between gap-3">
              <span className="text-zinc-500">{role.name}</span>
              <span className={`truncate text-right ${pick ? 'text-white' : 'text-zinc-600'}`}>
                {pick ? `${pick.song.title} · $${songPrice(pick.song)}` : 'Open'}
              </span>
            </li>
          );
        })}
      </ol>
    </details>
  );
}

function LeadSinglePick({
  match,
  setMatch,
  snippet,
  onDrop,
}: {
  match: ArtistMatch;
  setMatch: (match: ArtistMatch) => void;
  snippet: ReturnType<typeof useSnippet>;
  onDrop: () => void;
}) {
  const left = budgetLeft(match.player);
  return (
    <section aria-labelledby="lead-title" className="flex flex-col gap-4">
      <header>
        <h1 id="lead-title" className="text-2xl font-black text-white">Pick your lead single</h1>
        <p className="mt-1 text-sm leading-6 text-zinc-400">
          It sells best when it&apos;s the song you drafted for the lead single slot and people already know it.
          {left > 0 ? ` Your $${left} left over goes into promotion.` : ''}
        </p>
      </header>
      <fieldset>
        <legend className="sr-only">Lead single</legend>
        <ul className="flex flex-col gap-2">
          {match.player.map((pick) => {
            const checked = match.leadSingleId === pick.song.id;
            return (
              <li key={pick.song.id} className="flex items-center gap-3">
                <PlayButton song={pick.song} snippet={snippet} />
                <label
                  className={`flex min-h-14 flex-1 cursor-pointer items-center gap-3 rounded-2xl border px-3 py-2 ${
                    checked ? 'border-rose-400/70 bg-rose-400/10' : 'border-white/[0.08] bg-white/[0.02]'
                  }`}
                >
                  <input
                    type="radio"
                    name="lead-single"
                    checked={checked}
                    onChange={() => setMatch(chooseLeadSingle(match, pick.song.id))}
                    className="h-4 w-4 accent-rose-400"
                  />
                  <span className="min-w-0">
                    <span className="block truncate text-[15px] font-bold text-white">{pick.song.title}</span>
                    <span className="block text-xs text-zinc-400">Drafted as {roleById(pick.role).name}</span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <button
        type="button"
        onClick={onDrop}
        disabled={!match.leadSingleId}
        className="min-h-14 w-full rounded-full bg-white px-8 py-4 text-lg font-black text-black transition hover:bg-zinc-200 active:scale-[0.98] disabled:bg-white/20"
      >
        Drop the album
      </button>
    </section>
  );
}

function Receipt({ title, picks, total, reasons }: { title: string; picks: ArtistPick[]; total: number; reasons: { label: string; units: number }[] }) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-bold text-zinc-300">{title}</h2>
        <p className="text-lg font-black text-white">{units(total)}</p>
      </div>
      <ul className="mt-2 flex flex-col gap-1 text-[13px]">
        {reasons.map((reason) => (
          <li key={reason.label} className="flex justify-between gap-3">
            <span className="text-zinc-400">{reason.label}</span>
            <span className={reason.units < 0 ? 'text-rose-300' : 'text-zinc-200'}>
              {reason.units < 0 ? '−' : '+'}
              {units(Math.abs(reason.units))}
            </span>
          </li>
        ))}
      </ul>
      <details className="mt-2">
        <summary className="cursor-pointer text-xs font-bold text-zinc-500">Tracklist</summary>
        <ol className="mt-1 flex flex-col gap-0.5 text-xs text-zinc-400">
          {picks.map((pick) => (
            <li key={pick.song.id}>
              {roleById(pick.role).name}: <span className="text-zinc-200">{pick.song.title}</span>
            </li>
          ))}
        </ol>
      </details>
    </div>
  );
}

function Results({
  match,
  result,
  onRematch,
  onChange,
}: {
  match: ArtistMatch;
  result: ArtistMatchResult;
  onRematch: () => void;
  onChange: () => void;
}) {
  return (
    <section aria-labelledby="result-title" className="flex flex-col gap-4">
      <header className="flex flex-col items-center gap-2 py-2 text-center">
        {result.playerWon && <Trophy className="h-8 w-8 text-amber-300" aria-hidden="true" />}
        <h1 id="result-title" className="text-3xl font-black text-white">
          {result.playerWon ? 'You outsold them' : `${match.cpu.name} outsold you`}
        </h1>
        <p className="text-sm text-zinc-300">
          {units(result.player.units)} vs {units(result.rival.units)} in week one, a gap of {units(Math.abs(result.margin))}.
        </p>
        <p className="text-xs text-zinc-500">
          Album score {result.player.grade.toFixed(1)} vs {result.rival.grade.toFixed(1)} · {match.market.name}
        </p>
      </header>
      <Receipt title="Your album" picks={match.player} total={result.player.units} reasons={result.player.reasons} />
      <Receipt title={`${match.cpu.name}'s album`} picks={match.rival} total={result.rival.units} reasons={result.rival.reasons} />
      <button
        type="button"
        onClick={onRematch}
        className="min-h-14 w-full rounded-full bg-white px-8 py-4 text-lg font-black text-black transition hover:bg-zinc-200 active:scale-[0.98]"
      >
        Run it back
      </button>
      <button
        type="button"
        onClick={onChange}
        className="min-h-12 w-full rounded-full border border-white/10 text-sm font-bold text-zinc-300 hover:border-white/30 hover:text-white"
      >
        Change artist or level
      </button>
    </section>
  );
}
