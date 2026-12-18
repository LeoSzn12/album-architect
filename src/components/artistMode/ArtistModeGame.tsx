'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ChevronLeft, Flame, Loader2, Pause, Play, Search, Share2, Shuffle, Sparkles, Trophy, Volume2, VolumeX } from 'lucide-react';
import { ConfirmModal } from '@/components/ConfirmModal';
import { ARTIST_CATALOGS, getArtistCatalog } from '@/data/artistCatalogs';
import { withoutMissingSongs } from '@/lib/artistMode/songCheck';
import { checkUnsureSongs, knownMissing } from '@/lib/artistMode/songVerify';
import {
  artistChallengeHeadline,
  buildArtistChallengeUrl,
  challengeFromMatch,
  challengePick,
  challengeProblemMessage,
  computerMatchAfterChallenge,
  finishChallenge,
  loadArtistChallenge,
  rematchChallenge,
  rematchMatch,
  startChallengeMatch,
  stripArtistChallengeParams,
  type ResolvedArtistChallenge,
} from '@/lib/artistMode/artistChallenge';
import {
  artistShareFileName,
  artistSquares,
  formatArtistShareText,
  renderArtistShareImage,
  shareArtistResult,
  tileColorsFor,
} from '@/lib/artistMode/artistShare';
import { ridesMarket } from '@/lib/artistMode/market';
import { ARTIST_BUDGET, ARTIST_ROLES, HAND_SIZE, RESHUFFLE_FEE, WILDCARD_FEE, roleById, roleFit, songPrice } from '@/lib/artistMode/rules';
import {
  budgetLeft,
  canAfford,
  canReshuffle,
  canUseWildcard,
  chooseLeadSingle,
  finishMatch,
  isDraftDone,
  playerMoney,
  playerPick,
  priceCap,
  reshuffle,
  songsForRound,
  startMatch,
  suggestions,
  wildcardSongs,
  wildcardUsed,
  type ArtistMatch,
  type ArtistMatchResult,
  type CpuLevel,
  type PickOptions,
} from '@/lib/artistMode/session';
import type { ArtistPick, ArtistRoleId, ArtistSong } from '@/lib/artistMode/types';
import {
  playAirhornSound,
  playCrowdCheerSound,
  playCrowdGaspSound,
  playDraftCompleteFanfare,
  playDraftLockSound,
} from '@/lib/audioEngine';
import { countPlay } from '@/lib/playCounter';
import { siteBaseUrl } from '@/lib/siteUrl';
import { useDraftStore } from '@/store/useDraftStore';
import { useSnippet, type SnippetStatus } from './useSnippet';

const LEVELS: { id: CpuLevel; label: string; detail: string }[] = [
  { id: 'easy', label: 'Easy', detail: 'Crate Digger' },
  { id: 'normal', label: 'Normal', detail: 'Hitmaker' },
  { id: 'hard', label: 'Hard', detail: 'Vibe Curator' },
];

/** How long the computer "thinks" after your pick, so you see its answer land. */
const RIVAL_BEAT_MS = 650;
/** How many Wildcard search results show at once. */
const WILDCARD_RESULTS = 12;

const units = (value: number) => Math.round(value).toLocaleString('en-US');

function newSeed(): string {
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

function prefersReducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** How a pick suits its slot, said in words after the pick. The number itself stays hidden. */
function fitWords(song: ArtistSong, role: ArtistRoleId): { text: string; tone: string } {
  const fit = roleFit(song, role);
  const name = roleById(role).name;
  if (fit >= 6.5) return { text: `Great ${name} fit`, tone: 'text-emerald-300' };
  if (fit >= 4) return { text: `Decent ${name} fit`, tone: 'text-amber-200' };
  return { text: `A stretch for ${name}`, tone: 'text-rose-300' };
}

function useSound() {
  const enabled = useDraftStore((state) => state.audioEnabled);
  const toggle = useDraftStore((state) => state.toggleAudio);
  return { enabled, toggle };
}

/** Artist mode: draft 7 songs from one artist on a $22 budget, then see who sells more in week one. */
export function ArtistModeGame() {
  const [artistId, setArtistId] = useState(ARTIST_CATALOGS[0].id);
  const [level, setLevel] = useState<CpuLevel>('normal');
  const [match, setMatch] = useState<ArtistMatch | null>(null);
  const [result, setResult] = useState<ArtistMatchResult | null>(null);
  const [challenge, setChallenge] = useState<ResolvedArtistChallenge | null>(null);
  const [challengeNotice, setChallengeNotice] = useState<string | null>(null);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const snippet = useSnippet();
  const sound = useSound();

  // A friend's challenge comes in the link. Read it once, then take it out of the address
  // so a reload never drops you back into someone else's challenge.
  useEffect(() => {
    const loaded = loadArtistChallenge(window.location.search, ARTIST_CATALOGS);
    const cleaned = stripArtistChallengeParams(window.location.href);
    if (cleaned) window.history.replaceState(window.history.state, '', cleaned);
    if (!loaded) return;
    queueMicrotask(() => {
      if (!loaded.ok) {
        setChallengeNotice(challengeProblemMessage(loaded.problem));
        return;
      }
      countPlay('challenge-opened');
      setChallenge(loaded.value);
      setArtistId(loaded.value.catalog.id);
      setLevel(loaded.value.challenge.level);
    });
  }, []);

  const drafting = Boolean(match && !result);

  // While you pick an artist, quietly check that artist's unsure songs against
  // Apple and Deezer. Songs neither store can find are left out of your next match.
  useEffect(() => {
    if (match) return;
    const catalog = getArtistCatalog(artistId);
    if (!catalog) return;
    let cancelled = false;
    void checkUnsureSongs(catalog.songs, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [artistId, match]);

  // Leaving the page mid-draft loses the draft, so the browser asks first.
  useEffect(() => {
    if (!drafting) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
    };
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [drafting]);

  const begin = (next: ArtistMatch) => {
    snippet.stop();
    setResult(null);
    setMatch(next);
    countPlay('game-started');
    window.scrollTo({ top: 0 });
  };

  const start = () => {
    const catalog = getArtistCatalog(artistId);
    if (catalog) begin(startMatch(withoutMissingSongs(catalog, knownMissing()), level, new Date(), newSeed()));
  };

  /** Rematch: a computer game keeps the artist and level with a new seed; a challenge replays the same album to beat. */
  const rematch = () => {
    if (!match) return;
    begin(challenge ? rematchChallenge(challenge) : rematchMatch(match, new Date(), newSeed()));
  };

  const playComputer = () => {
    if (!challenge) return;
    const next = computerMatchAfterChallenge(challenge, new Date(), newSeed());
    setChallenge(null);
    begin(next);
  };

  const pickSong = (songId: string, options: PickOptions = {}) =>
    setMatch((current) =>
      current ? (challenge ? challengePick(current, challenge.picks, songId, options) : playerPick(current, songId, options)) : current,
    );

  const redeal = () => setMatch((current) => (current ? reshuffle(current) : current));

  const leave = () => {
    snippet.stop();
    setConfirmLeave(false);
    setMatch(null);
    setResult(null);
    setChallenge(null);
    setChallengeNotice(null);
  };

  const askToLeave = () => (drafting ? setConfirmLeave(true) : leave());

  const drop = () => {
    if (!match) return;
    snippet.stop();
    setResult(challenge ? finishChallenge(match, challenge) : finishMatch(match));
    countPlay('game-finished');
    window.scrollTo({ top: 0 });
  };

  return (
    <main className="min-h-screen bg-[#08080c] px-4 pb-28 pt-5 text-zinc-200 sm:px-6">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
        <nav className="flex items-center justify-between">
          {match ? (
            <button type="button" onClick={askToLeave} className="flex min-h-11 items-center gap-1 text-sm font-bold text-zinc-400 hover:text-white">
              <ChevronLeft className="h-4 w-4" aria-hidden="true" /> Change artist
            </button>
          ) : (
            <Link href="/" className="flex min-h-11 items-center gap-1 text-sm font-bold text-zinc-400 hover:text-white">
              <ChevronLeft className="h-4 w-4" aria-hidden="true" /> First Week
            </Link>
          )}
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-widest text-rose-400">Artist mode · Beta</span>
            <button
              type="button"
              onClick={sound.toggle}
              aria-pressed={sound.enabled}
              aria-label={sound.enabled ? 'Turn sound effects off' : 'Turn sound effects on'}
              className="flex h-11 w-11 items-center justify-center rounded-full text-zinc-400 hover:text-white"
            >
              {sound.enabled ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
            </button>
          </div>
        </nav>

        {challengeNotice && !match && (
          <p role="status" className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100">
            {challengeNotice}
          </p>
        )}
        {!match && challenge && <ChallengeIntro challenge={challenge} onStart={() => begin(startChallengeMatch(challenge))} onDecline={leave} />}
        {!match && !challenge && (
          <Setup artistId={artistId} setArtistId={setArtistId} level={level} setLevel={setLevel} onStart={start} />
        )}
        {match && !isDraftDone(match) && (
          <DraftRound
            match={match}
            onPick={pickSong}
            onReshuffle={redeal}
            snippet={snippet}
            soundOn={sound.enabled}
            toBeat={challenge ? { name: challenge.rivalName, units: challenge.units } : null}
          />
        )}
        {match && isDraftDone(match) && !result && (
          <LeadSinglePick match={match} setMatch={setMatch} snippet={snippet} soundOn={sound.enabled} onDrop={drop} />
        )}
        {match && result && (
          <Results
            match={match}
            result={result}
            challenge={challenge}
            soundOn={sound.enabled}
            onRematch={rematch}
            onChange={leave}
            onPlayComputer={playComputer}
          />
        )}

        <p className="text-center text-[11px] leading-5 text-zinc-400">
          Previews from Apple Music, or Deezer when Apple has none. Song ratings and sales are game numbers. Fan-made game, not
          affiliated with any artist or label.
        </p>
      </div>
      <ConfirmModal
        isOpen={confirmLeave}
        title="Leave this draft?"
        message="Your picks so far won't be saved."
        confirmText="Leave"
        cancelText="Keep drafting"
        isDestructive
        onConfirm={leave}
        onCancel={() => setConfirmLeave(false)}
      />
    </main>
  );
}

function ArtistTile({ name, size = 'md' }: { name: string; size?: 'sm' | 'md' }) {
  const [from, to] = tileColorsFor(name);
  const initials = name
    .replace(/[^A-Za-zÀ-ÿ0-9 ]/g, '')
    .split(' ')
    .map((word) => word[0])
    .join('')
    .slice(0, 2)
    .toUpperCase();
  return (
    <span
      aria-hidden="true"
      className={`flex flex-shrink-0 items-center justify-center rounded-xl font-black text-white/90 ${size === 'sm' ? 'h-9 w-9 text-xs' : 'h-12 w-12 text-sm'}`}
      style={{ backgroundImage: `linear-gradient(135deg, ${from}, ${to})` }}
    >
      {initials}
    </span>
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
  const chosen = getArtistCatalog(artistId);
  return (
    <section aria-labelledby="artist-title" className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 id="artist-title" className="text-3xl font-black leading-tight text-white sm:text-4xl">
          One artist. Seven songs. <span className="text-rose-400">${ARTIST_BUDGET} to spend.</span>
        </h1>
        <p className="text-[15px] leading-6 text-zinc-300">
          Draft an album from one artist&apos;s songs against the computer. Big hits cost more, so you can&apos;t have them all.
          Whoever sells more in the first week wins.
        </p>
      </header>

      <fieldset className="flex flex-col gap-2">
        <legend className="mb-2 text-sm font-bold text-zinc-300">Pick an artist</legend>
        <div className="grid grid-cols-2 gap-2">
          {ARTIST_CATALOGS.map((catalog) => (
            <button
              key={catalog.id}
              type="button"
              aria-pressed={artistId === catalog.id}
              onClick={() => setArtistId(catalog.id)}
              className={`flex min-h-16 items-center gap-3 rounded-2xl border px-3 py-2.5 text-left transition active:scale-[0.98] ${
                artistId === catalog.id ? 'border-rose-400/70 bg-rose-400/10' : 'border-white/10 bg-white/[0.03] hover:border-white/30'
              }`}
            >
              <ArtistTile name={catalog.name} />
              <span className="min-w-0">
                <span className="block truncate text-[15px] font-black text-white">{catalog.name}</span>
                <span className="block text-xs text-zinc-400">{catalog.songs.length} songs</span>
              </span>
            </button>
          ))}
        </div>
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
              <span className={`text-[11px] ${level === entry.id ? 'text-black/60' : 'text-zinc-400'}`}>{entry.detail}</span>
            </button>
          ))}
        </div>
      </fieldset>

      <ol className="flex flex-col gap-1.5 text-sm text-zinc-400">
        <li>1. Each round fills one slot, from Intro to Outro. You and the computer take turns.</li>
        <li>2. You&apos;re dealt {HAND_SIZE} songs a round: 3 recommended for the slot and {HAND_SIZE - 3} more. Reshuffle for ${RESHUFFLE_FEE}, or play your once-per-draft Wildcard for ${WILDCARD_FEE} to take any song.</li>
        <li>3. Every song has a price. Money you don&apos;t spend goes into promotion.</li>
        <li>4. Pick your lead single, drop the album and see your first-week sales.</li>
      </ol>

      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-white/[0.06] bg-[#08080c]/95 px-4 pt-3 backdrop-blur">
        <button
          type="button"
          onClick={onStart}
          className="mx-auto block min-h-14 w-full max-w-xl rounded-full bg-white px-8 py-4 text-lg font-black text-black shadow-2xl transition hover:bg-zinc-200 active:scale-[0.98]"
        >
          Draft {chosen?.name ?? 'the album'}
        </button>
      </div>
    </section>
  );
}

function ChallengeIntro({ challenge, onStart, onDecline }: { challenge: ResolvedArtistChallenge; onStart: () => void; onDecline: () => void }) {
  const market = challenge.rescored.market;
  return (
    <section aria-labelledby="challenge-title" className="flex flex-col gap-5">
      <header className="flex flex-col gap-2">
        <p className="text-xs font-bold uppercase tracking-widest text-rose-300">Challenge</p>
        <h1 id="challenge-title" className="text-3xl font-black leading-tight text-white">
          {challenge.rivalName} sold {units(challenge.units)} with a {challenge.catalog.name} album.
        </h1>
        <p className="text-[15px] leading-6 text-zinc-300">
          Same artist, same week, same ${ARTIST_BUDGET}. Their 7 songs are off the board, and you&apos;ll see each one at the turn
          they took it. Outsell them.
        </p>
        {!challenge.claimMatches && (
          <p className="text-xs text-zinc-400">Their album was rescored on this device for this version of the game.</p>
        )}
      </header>
      <p className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100">
        <strong>{market.name}.</strong> {market.description}
      </p>
      <button
        type="button"
        onClick={onStart}
        className="min-h-14 w-full rounded-full bg-white px-8 py-4 text-lg font-black text-black transition hover:bg-zinc-200 active:scale-[0.98]"
      >
        Start the draft
      </button>
      <button
        type="button"
        onClick={onDecline}
        className="min-h-12 w-full rounded-full border border-white/10 text-sm font-bold text-zinc-300 hover:border-white/30 hover:text-white"
      >
        Play the computer instead
      </button>
    </section>
  );
}

function PlayButton({ song, snippet }: { song: ArtistSong; snippet: ReturnType<typeof useSnippet> }) {
  const status: SnippetStatus = snippet.current.id === song.id ? snippet.current.status : 'idle';
  const label =
    status === 'playing' ? `Stop ${song.title}` : status === 'none' ? `No preview for ${song.title}` : `Play a preview of ${song.title}`;
  return (
    <button
      type="button"
      aria-label={label}
      title={status === 'none' ? 'No preview found' : undefined}
      onClick={() => snippet.toggle(song.id, song.title, song.artist)}
      className={`flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border text-white transition ${
        status === 'playing' ? 'border-rose-400/60 bg-rose-400/20' : 'border-white/10 bg-white/[0.05] hover:bg-white/10'
      }`}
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
  disabled,
  onPick,
  snippet,
  highlight,
  rides,
  fee = 0,
}: {
  song: ArtistSong;
  label?: string;
  affordable: boolean;
  disabled: boolean;
  onPick: () => void;
  snippet: ReturnType<typeof useSnippet>;
  highlight?: boolean;
  rides: boolean;
  /** Added cost of taking it this way (the Wildcard). */
  fee?: number;
}) {
  const price = songPrice(song);
  const cost = fee ? `$${price} + $${fee}` : `$${price}`;
  return (
    <li
      className={`flex scroll-mt-40 items-center gap-3 rounded-2xl border px-3 py-2.5 ${
        highlight ? 'border-rose-400/40 bg-rose-400/[0.07]' : 'border-white/[0.08] bg-white/[0.02]'
      }`}
    >
      <PlayButton song={song} snippet={snippet} />
      <div className={`min-w-0 flex-1 ${affordable ? '' : 'opacity-50'}`}>
        {label && <p className="text-[11px] font-bold uppercase tracking-wide text-rose-300">{label}</p>}
        <p className="line-clamp-2 text-[15px] font-bold leading-5 text-white">{song.title}</p>
        <p className="truncate text-xs text-zinc-400">
          {song.album} · {song.year}
          {song.features.length > 0 ? ` · with ${song.features.join(', ')}` : ''}
        </p>
        {(song.isSingle || rides) && (
          <p className="mt-1 flex flex-wrap gap-1.5">
            {song.isSingle && <span className="rounded-full bg-white/[0.06] px-2 py-0.5 text-[10px] font-bold text-zinc-300">Single</span>}
            {rides && (
              <span className="flex items-center gap-1 rounded-full bg-amber-300/10 px-2 py-0.5 text-[10px] font-bold text-amber-200">
                <Flame className="h-3 w-3" aria-hidden="true" /> Hot this week
              </span>
            )}
          </p>
        )}
      </div>
      <button
        type="button"
        disabled={!affordable || disabled}
        onClick={onPick}
        aria-label={
          affordable
            ? `Pick ${song.title} for $${price + fee}${fee ? `, including the $${fee} Wildcard` : ''}`
            : `${song.title} costs $${price}, more than you can spend this round`
        }
        className="min-h-11 min-w-[5.25rem] flex-shrink-0 rounded-full bg-white px-3 text-sm font-black tabular-nums text-black transition hover:bg-zinc-200 active:scale-95 disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-zinc-500"
      >
        {affordable ? `Pick · ${cost}` : `$${price} · Over`}
      </button>
    </li>
  );
}

/** Seven slots for you and the computer: filled, the one up now, and still open. */
function DraftStrip({ match }: { match: ArtistMatch }) {
  const row = (picks: ArtistPick[], label: string, tone: string) => (
    <div className="flex items-center gap-2">
      <span className="w-14 flex-shrink-0 text-[10px] font-bold uppercase tracking-wide text-zinc-400">{label}</span>
      <ol className="grid flex-1 grid-cols-7 gap-1" aria-label={`${label}: ${picks.length} of ${ARTIST_ROLES.length} slots filled`}>
        {ARTIST_ROLES.map((role, index) => (
          <li
            key={role.id}
            className={`h-1.5 rounded-full ${
              index < picks.length ? tone : index === match.round && label === 'You' ? 'animate-pulse bg-white' : 'bg-white/10'
            }`}
          />
        ))}
      </ol>
    </div>
  );
  return (
    <div className="mt-2 flex flex-col gap-1">
      {row(match.player, 'You', 'bg-rose-400')}
      {row(match.rival, match.cpu.name.length > 8 ? 'Rival' : match.cpu.name, 'bg-zinc-400')}
    </div>
  );
}

function DraftRound({
  match,
  onPick,
  onReshuffle,
  snippet,
  soundOn,
  toBeat,
}: {
  match: ArtistMatch;
  onPick: (songId: string, options?: PickOptions) => void;
  onReshuffle: () => void;
  snippet: ReturnType<typeof useSnippet>;
  soundOn: boolean;
  toBeat: { name: string; units: number } | null;
}) {
  const [busy, setBusy] = useState(false);
  const [wildOpen, setWildOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [lastPick, setLastPick] = useState<ArtistPick | null>(null);
  const sectionRef = useRef<HTMLElement | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const role = ARTIST_ROLES[match.round];
  const recs = useMemo(() => suggestions(match), [match]);
  const rest = useMemo(() => {
    const suggested = new Set(recs.map((rec) => rec.song.id));
    return songsForRound(match).filter((song) => !suggested.has(song.id));
  }, [match, recs]);
  const wildSongs = useMemo(() => (wildOpen ? wildcardSongs(match) : []), [match, wildOpen]);
  const wildMatches = useMemo(() => {
    const words = query.trim().toLowerCase();
    const list = words ? wildSongs.filter((song) => `${song.title} ${song.album} ${song.features.join(' ')}`.toLowerCase().includes(words)) : wildSongs;
    return list.slice(0, WILDCARD_RESULTS);
  }, [wildSongs, query]);
  const money = playerMoney(match);
  const cap = priceCap(match);
  const tight = cap <= 2;
  const reshuffleOpen = canReshuffle(match);
  const wildcardOpen = canUseWildcard(match);
  const wildcardGone = wildcardUsed(match.player);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  const pick = (song: ArtistSong, options: PickOptions = {}) => {
    if (busy) return;
    snippet.stop();
    playDraftLockSound(soundOn);
    setBusy(true);
    setWildOpen(false);
    setQuery('');
    setLastPick({ role: role.id, song, ...(options.wildcard ? { wildcard: true } : {}) });
    onPick(song.id, options);
    sectionRef.current?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    timer.current = setTimeout(() => setBusy(false), RIVAL_BEAT_MS);
  };

  const redeal = () => {
    if (busy || !reshuffleOpen) return;
    snippet.stop();
    setWildOpen(false);
    onReshuffle();
  };

  const fit = lastPick ? fitWords(lastPick.song, lastPick.role) : null;
  const tookLine =
    match.rivalJustTook.length > 0
      ? `${match.cpu.name} ${match.rivalJustTook.map(rivalMove).join(', then ')}.`
      : '';

  return (
    <section ref={sectionRef} aria-labelledby="round-title" className="flex scroll-mt-2 flex-col gap-4">
      <header className="sticky top-0 z-10 -mx-4 border-b border-white/[0.06] bg-[#08080c]/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex items-end justify-between gap-3">
          <div className="min-w-0">
            <p className="truncate text-xs font-bold text-zinc-400">
              {match.catalog.name} · Round {match.round + 1} of {ARTIST_ROLES.length}
            </p>
            <h1 id="round-title" className="text-2xl font-black text-white">
              {role.name}
            </h1>
          </div>
          <div className="text-right">
            <p className={`text-2xl font-black tabular-nums ${tight ? 'text-amber-300' : 'text-white'}`}>${money}</p>
            <p className="text-[11px] text-zinc-400">Max ${cap} this round</p>
          </div>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <div
            className={`h-full rounded-full transition-all duration-500 ${tight ? 'bg-amber-400' : 'bg-emerald-400'}`}
            style={{ width: `${Math.max(0, (money / ARTIST_BUDGET) * 100)}%` }}
          />
        </div>
        <DraftStrip match={match} />
        <p className="mt-2 truncate text-[11px] font-bold text-amber-200">
          <Flame className="mr-1 inline h-3 w-3" aria-hidden="true" />
          {match.market.name}
          {toBeat ? <span className="text-rose-300"> · {toBeat.name}: {units(toBeat.units)} to beat</span> : null}
        </p>
      </header>

      {match.round === 0 && (
        <p className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100">
          <strong>{match.market.name}.</strong> {match.market.description} Songs marked hot this week get a lift.
        </p>
      )}
      {match.round === 0 && match.reshuffles === 0 && (
        <p className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3 text-sm leading-6 text-zinc-300">
          Each round you&apos;re dealt {HAND_SIZE} songs: 3 recommended for the slot and {HAND_SIZE - 3} more. Don&apos;t like them? <strong className="text-white">Reshuffle</strong> for $
          {RESHUFFLE_FEE}, or once per draft play your <strong className="text-white">Wildcard</strong> for ${WILDCARD_FEE} to take any
          song left. Both come out of your ${ARTIST_BUDGET}, so there&apos;s less left for promotion.
        </p>
      )}

      <div aria-live="polite" className="flex flex-col gap-2">
        {lastPick && fit && (
          <p key={`mine-${lastPick.song.id}`} className="animate-fade-in rounded-2xl bg-white/[0.04] px-4 py-3 text-sm text-zinc-200">
            You took <strong className="text-white">{lastPick.song.title}</strong>
            {lastPick.wildcard ? ' with your Wildcard' : ''}. <span className={`font-bold ${fit.tone}`}>{fit.text}.</span>
          </p>
        )}
        {busy && tookLine ? (
          <p className="flex items-center gap-2 rounded-2xl bg-white/[0.04] px-4 py-3 text-sm text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {match.cpu.name} is picking…
          </p>
        ) : (
          tookLine && (
            <p key={tookLine} className="animate-fade-in rounded-2xl border border-white/10 bg-white/[0.04] px-4 py-3 text-sm text-zinc-300">
              {tookLine}
            </p>
          )
        )}
      </div>

      <div>
        <h2 className="mb-2 text-sm font-bold text-zinc-300">
          Your hand · {HAND_SIZE} songs{match.reshuffles > 0 ? ` · reshuffled ${match.reshuffles === 1 ? 'once' : `${match.reshuffles} times`}` : ''}
        </h2>
        <div key={match.hand.join(',')} className="flex animate-fade-in flex-col gap-2">
          {recs.length > 0 && <h3 className="text-xs font-bold uppercase tracking-wide text-amber-200">Recommended for this slot</h3>}
          <ul className="flex flex-col gap-2">
          {recs.map((rec) => (
            <SongRow
              key={rec.song.id}
              song={rec.song}
              label={rec.label}
              affordable={canAfford(match, rec.song)}
              disabled={busy}
              onPick={() => pick(rec.song)}
              snippet={snippet}
              rides={ridesMarket(match.market, match.catalog, rec.song)}
              highlight
            />
          ))}
          </ul>
          {rest.length > 0 && (
            <h3 className="mt-2 text-xs font-bold uppercase tracking-wide text-zinc-400">
              {rest.length} more in your hand
            </h3>
          )}
          <ul className="flex flex-col gap-2">
          {rest.map((song) => (
            <SongRow
              key={song.id}
              song={song}
              affordable={canAfford(match, song)}
              disabled={busy}
              onPick={() => pick(song)}
              snippet={snippet}
              rides={ridesMarket(match.market, match.catalog, song)}
            />
          ))}
          </ul>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={redeal}
          disabled={busy || !reshuffleOpen}
          aria-label={reshuffleOpen ? `Reshuffle: deal ${HAND_SIZE} new songs for $${RESHUFFLE_FEE}` : 'Reshuffle: not enough money left to finish your album'}
          className="flex min-h-12 flex-col items-center justify-center rounded-2xl border border-white/15 px-3 py-2 text-sm font-black text-white transition hover:border-white/40 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="flex items-center gap-1.5">
            <Shuffle className="h-4 w-4" aria-hidden="true" /> Reshuffle · ${RESHUFFLE_FEE}
          </span>
          <span className="text-[11px] font-bold text-zinc-400">{reshuffleOpen ? `${HAND_SIZE} new songs` : 'Not enough money'}</span>
        </button>
        <button
          type="button"
          onClick={() => setWildOpen((value) => !value)}
          disabled={busy || !wildcardOpen}
          aria-expanded={wildOpen}
          aria-label={
            wildcardGone
              ? 'Wildcard: already used this draft'
              : wildcardOpen
                ? `Wildcard: pick any song left for $${WILDCARD_FEE} plus its price, once per draft`
                : 'Wildcard: not enough money left to finish your album'
          }
          className={`flex min-h-12 flex-col items-center justify-center rounded-2xl border px-3 py-2 text-sm font-black transition active:scale-95 disabled:cursor-not-allowed disabled:opacity-40 ${
            wildOpen ? 'border-amber-300/60 bg-amber-300/10 text-amber-100' : 'border-white/15 text-white hover:border-white/40'
          }`}
        >
          <span className="flex items-center gap-1.5">
            <Sparkles className="h-4 w-4" aria-hidden="true" /> Wildcard · ${WILDCARD_FEE}
          </span>
          <span className="text-[11px] font-bold text-zinc-400">{wildcardGone ? 'Used' : wildcardOpen ? 'Any song · once' : 'Not enough money'}</span>
        </button>
      </div>

      {wildOpen && wildcardOpen && (
        <div className="animate-fade-in rounded-2xl border border-amber-300/30 bg-amber-300/[0.04] p-3">
          <label htmlFor="wildcard-search" className="text-sm font-bold text-amber-100">
            Wildcard: pick any {match.catalog.name} song still on the board
          </label>
          <p className="mt-0.5 text-xs text-zinc-400">
            Costs ${WILDCARD_FEE} on top of the song. Once per draft. Songs you can&apos;t afford with the fee aren&apos;t listed.
          </p>
          <div className="relative mt-2">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" aria-hidden="true" />
            <input
              id="wildcard-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder="Search songs, albums, features"
              autoComplete="off"
              className="min-h-11 w-full rounded-full border border-white/15 bg-black/40 pl-9 pr-4 text-base text-white placeholder:text-zinc-500 focus:border-amber-300/60 focus:outline-none"
            />
          </div>
          {wildMatches.length === 0 ? (
            <p className="mt-3 text-sm text-zinc-400">{query ? 'No song left matches that.' : 'No songs left you can afford with the Wildcard.'}</p>
          ) : (
            <ul className="mt-3 flex flex-col gap-2">
              {wildMatches.map((song) => (
                <SongRow
                  key={song.id}
                  song={song}
                  affordable
                  fee={WILDCARD_FEE}
                  disabled={busy}
                  onPick={() => pick(song, { wildcard: true })}
                  snippet={snippet}
                  rides={ridesMarket(match.market, match.catalog, song)}
                />
              ))}
            </ul>
          )}
        </div>
      )}

      <AlbumSoFar match={match} />
    </section>
  );
}

/** "took Stronger (Banger, $4)", "reshuffled, then took ...", or "played a Wildcard on ...". */
function rivalMove(pick: ArtistPick): string {
  const what = `${pick.song.title} (${roleById(pick.role).name}, $${songPrice(pick.song)})`;
  const redeal = pick.reshuffles ? `reshuffled for $${pick.reshuffles * RESHUFFLE_FEE}, then ` : '';
  return pick.wildcard ? `${redeal}played a Wildcard on ${what}` : `${redeal}took ${what}`;
}

function AlbumSoFar({ match }: { match: ArtistMatch }) {
  return (
    <details className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3" open={match.player.length > 0}>
      <summary className="cursor-pointer text-sm font-bold text-zinc-300">Both albums so far</summary>
      <table className="mt-2 w-full table-fixed text-sm">
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wide text-zinc-400">
            <th className="w-24 pb-1 font-bold">Slot</th>
            <th className="pb-1 font-bold">You</th>
            <th className="pb-1 font-bold">{match.cpu.name}</th>
          </tr>
        </thead>
        <tbody>
          {ARTIST_ROLES.map((role) => {
            const mine = match.player.find((entry) => entry.role === role.id);
            const theirs = match.rival.find((entry) => entry.role === role.id);
            return (
              <tr key={role.id} className="align-top">
                <td className="py-0.5 text-zinc-400">{role.name}</td>
                <td className={`truncate py-0.5 pr-2 ${mine ? 'text-white' : 'text-zinc-600'}`}>{mine ? mine.song.title : 'Open'}</td>
                <td className={`truncate py-0.5 ${theirs ? 'text-zinc-300' : 'text-zinc-600'}`}>{theirs ? theirs.song.title : 'Open'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </details>
  );
}

function LeadSinglePick({
  match,
  setMatch,
  snippet,
  soundOn,
  onDrop,
}: {
  match: ArtistMatch;
  setMatch: (match: ArtistMatch) => void;
  snippet: ReturnType<typeof useSnippet>;
  soundOn: boolean;
  onDrop: () => void;
}) {
  const left = budgetLeft(match.player);
  useEffect(() => {
    playDraftCompleteFanfare(soundOn);
    // Only when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <section aria-labelledby="lead-title" className="flex flex-col gap-4">
      <header>
        <h1 id="lead-title" className="text-2xl font-black text-white">
          Pick your lead single
        </h1>
        <p className="mt-1 text-sm leading-6 text-zinc-400">
          A lead single sells most when people already know it and it has energy. It counts fully only if you drafted it for the
          Lead single slot. Anywhere else, a hit helps less and a miss hurts more.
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
                    <span className="block text-xs text-zinc-400">
                      Drafted as {roleById(pick.role).name}
                      {pick.song.isSingle ? ' · Was a single' : ''}
                    </span>
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </fieldset>
      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-white/[0.06] bg-[#08080c]/95 px-4 pt-3 backdrop-blur">
        <button
          type="button"
          onClick={onDrop}
          disabled={!match.leadSingleId}
          className="mx-auto block min-h-14 w-full max-w-xl rounded-full bg-white px-8 py-4 text-lg font-black text-black transition hover:bg-zinc-200 active:scale-[0.98] disabled:bg-white/20"
        >
          Drop the album
        </button>
      </div>
    </section>
  );
}

function Receipt({ title, picks, total, reasons }: { title: string; picks: ArtistPick[]; total: number; reasons: { label: string; units: number }[] }) {
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
      <div className="flex items-baseline justify-between gap-3">
        <h2 className="text-sm font-bold text-zinc-300">{title}</h2>
        <p className="text-lg font-black tabular-nums text-white">{units(total)}</p>
      </div>
      <ul className="mt-2 flex flex-col gap-1 text-[13px]">
        {reasons.map((reason) => (
          <li key={reason.label} className="flex justify-between gap-3">
            <span className="text-zinc-400">{reason.label}</span>
            <span className={`tabular-nums ${reason.units < 0 ? 'text-rose-300' : 'text-zinc-200'}`}>
              {reason.units < 0 ? '−' : '+'}
              {units(Math.abs(reason.units))}
            </span>
          </li>
        ))}
      </ul>
      <details className="mt-2">
        <summary className="cursor-pointer text-xs font-bold text-zinc-400">Tracklist</summary>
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

/** Counts both totals up together, so the result lands as a race. */
function useCountUp(done: boolean): number {
  const [progress, setProgress] = useState(() => (prefersReducedMotion() ? 1 : 0));
  useEffect(() => {
    if (!done || progress >= 1) return;
    // Start from the first frame's own clock. A frame time can be a little earlier than
    // performance.now(), which made the first frame count below zero.
    let startedAt: number | null = null;
    let frame = 0;
    const step = (now: number) => {
      startedAt ??= now;
      const t = Math.max(0, Math.min(1, (now - startedAt) / 1600));
      setProgress(1 - (1 - t) ** 3);
      if (t < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done]);
  return progress;
}

function Results({
  match,
  result,
  challenge,
  soundOn,
  onRematch,
  onChange,
  onPlayComputer,
}: {
  match: ArtistMatch;
  result: ArtistMatchResult;
  challenge: ResolvedArtistChallenge | null;
  soundOn: boolean;
  onRematch: () => void;
  onChange: () => void;
  onPlayComputer: () => void;
}) {
  const playerAlias = useDraftStore((state) => state.playerAlias);
  const setPlayerAlias = useDraftStore((state) => state.setPlayerAlias);
  const [name, setName] = useState(playerAlias === 'Executive Architect' ? '' : playerAlias);
  const [image, setImage] = useState<Blob | null>(null);
  const [shareState, setShareState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const progress = useCountUp(true);
  const landed = progress >= 1;
  const cheered = useRef(false);

  const rivalName = challenge ? challenge.rivalName : match.cpu.name;
  const headline = challenge ? artistChallengeHeadline({ youUnits: result.player.units, themUnits: result.rival.units, rivalName }) : null;

  useEffect(() => {
    if (!landed || cheered.current) return;
    cheered.current = true;
    if (result.playerWon) {
      playCrowdCheerSound(soundOn);
      playAirhornSound(soundOn);
    } else if (!result.tie) {
      playCrowdGaspSound(soundOn);
    }
  }, [landed, result.playerWon, result.tie, soundOn]);

  const link = useMemo(() => {
    const own = challengeFromMatch(match, result, name);
    return own ? buildArtistChallengeUrl(siteBaseUrl(), own) : null;
  }, [match, result, name]);

  const shareInput = useMemo(
    () => ({
      artistName: match.catalog.name,
      picks: match.player,
      leadSingleId: match.leadSingleId,
      units: result.player.units,
      versus: { name: rivalName, units: result.rival.units, isFriend: Boolean(challenge) },
      from: name || null,
      url: link,
    }),
    [match, result, rivalName, challenge, name, link],
  );

  // A short wait so typing a name doesn't redraw the image on every key.
  useEffect(() => {
    let cancelled = false;
    const wait = setTimeout(() => {
      void renderArtistShareImage(shareInput)
        .then((blob) => {
          if (!cancelled) setImage(blob);
        })
        .catch(() => {});
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(wait);
    };
  }, [shareInput]);

  const share = async () => {
    const outcome = await shareArtistResult(formatArtistShareText(shareInput), image, artistShareFileName(match.catalog.name));
    if (outcome === 'shared' || outcome === 'copied') countPlay('challenge-sent');
    setShareState(outcome === 'copied' ? 'copied' : outcome === 'failed' ? 'failed' : 'idle');
  };

  const top = Math.max(result.player.units, result.rival.units, 1);
  const title = headline
    ? headline.title
    : result.tie
      ? `Dead heat with ${rivalName}`
      : result.playerWon
        ? `You beat ${rivalName} by ${units(Math.abs(result.margin))}`
        : `${rivalName} outsold you by ${units(Math.abs(result.margin))}`;

  const bar = (label: string, value: number, tone: string) => (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-sm font-bold text-zinc-300">{label}</span>
        <span className="text-2xl font-black tabular-nums text-white">{units(value * progress)}</span>
      </div>
      <div className="h-3 overflow-hidden rounded-full bg-white/10">
        <div className={`h-full rounded-full ${tone}`} style={{ width: `${((value * progress) / top) * 100}%` }} />
      </div>
    </div>
  );

  return (
    <section aria-labelledby="result-title" className="flex flex-col gap-4">
      <p className="text-center text-xs font-bold uppercase tracking-widest text-rose-300">
        {headline ? headline.versus : `My ${match.catalog.name} album · week one`}
      </p>
      <div className="flex flex-col gap-3 rounded-3xl border border-white/[0.08] bg-white/[0.03] p-4">
        {bar('You', result.player.units, 'bg-rose-400')}
        {bar(rivalName, result.rival.units, 'bg-zinc-400')}
      </div>
      <header className={`flex flex-col items-center gap-2 py-1 text-center transition-opacity duration-300 ${landed ? 'opacity-100' : 'opacity-0'}`}>
        {result.playerWon && landed && <Trophy className="animate-fade-in h-9 w-9 text-amber-300" aria-hidden="true" />}
        <h1 id="result-title" className="text-3xl font-black text-white">
          {title}
        </h1>
        <p className="text-2xl" aria-label="How each song suited its slot">
          {artistSquares(match.player)}
        </p>
        <p className="text-xs text-zinc-400">
          Album score {result.player.grade.toFixed(1)} vs {result.rival.grade.toFixed(1)} · {match.market.name}
        </p>
      </header>

      <label className="flex flex-col gap-1 text-sm font-bold text-zinc-300">
        Your name (your friend sees it)
        <input
          value={name}
          maxLength={24}
          onChange={(event) => {
            setName(event.target.value);
            setPlayerAlias(event.target.value);
          }}
          className="min-h-12 rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-base text-white"
          placeholder="Optional"
        />
      </label>
      <button
        type="button"
        onClick={share}
        className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-rose-500 px-8 py-4 text-lg font-black text-white transition hover:bg-rose-400 active:scale-[0.98]"
      >
        <Share2 className="h-5 w-5" aria-hidden="true" />
        {challenge ? 'Send my score back' : 'Challenge a friend'}
      </button>
      {shareState === 'copied' && (
        <p role="status" className="text-center text-xs text-zinc-400">
          Copied. Paste it in your group chat.
        </p>
      )}
      {shareState === 'failed' && link && <p className="break-all text-center text-xs text-zinc-400">{link}</p>}
      <button
        type="button"
        onClick={onRematch}
        className="min-h-14 w-full rounded-full bg-white px-8 py-4 text-lg font-black text-black transition hover:bg-zinc-200 active:scale-[0.98]"
      >
        {challenge ? `Rematch ${rivalName === 'Your friend' ? 'your friend' : rivalName}` : 'Run it back'}
      </button>
      <button
        type="button"
        onClick={challenge ? onPlayComputer : onChange}
        className="min-h-12 w-full rounded-full border border-white/10 text-sm font-bold text-zinc-300 hover:border-white/30 hover:text-white"
      >
        {challenge ? 'Play the computer' : 'Change artist or level'}
      </button>

      <Receipt title="Your album" picks={match.player} total={result.player.units} reasons={result.player.reasons} />
      <Receipt title={`${rivalName}'s album`} picks={match.rival} total={result.rival.units} reasons={result.rival.reasons} />
    </section>
  );
}
