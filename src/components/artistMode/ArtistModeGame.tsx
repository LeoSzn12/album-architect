'use client';

import Link from 'next/link';
import { useEffect, useMemo, useRef, useState } from 'react';
import { CalendarDays, ChevronLeft, Flame, Loader2, Megaphone, Pause, Play, Search, Share2, Shuffle, Smartphone, Sparkles, Trophy, Volume2, VolumeX } from 'lucide-react';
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
import {
  dailyArtist,
  dailyKey,
  dailyLabel,
  dailySeed,
  dailyStreak,
  loadDailyRecord,
  recordDaily,
  saveDailyRecord,
  type DailyRecord,
} from '@/lib/artistMode/daily';
import { hypeShareText } from '@/lib/artistMode/hype';
import { ridesMarket } from '@/lib/artistMode/market';
import {
  PARTY_MAX_PLAYERS,
  PARTY_MIN_PLAYERS,
  PARTY_NAME_MAX,
  currentPlayer,
  finishParty,
  isPartyDone,
  movesSinceLastTurn,
  openHand,
  partyHeadline,
  partyHypeCards,
  partyPick,
  partyRematch,
  partyReshuffle,
  partyView,
  startParty,
  type PartyMatch,
  type PartyStanding,
} from '@/lib/artistMode/party';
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
import { PROMO_FULL_DOLLARS, PROMO_UNITS_PER_DOLLAR, type ArtistScoreParts } from '@/lib/artistMode/scoring';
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

type GameMode = 'computer' | 'party';

/** Bar colors for up to four pass-the-phone players, in seat order. */
const SEAT_TONES = ['bg-rose-400', 'bg-sky-400', 'bg-amber-300', 'bg-emerald-400'];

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
  const [mode, setMode] = useState<GameMode>('computer');
  const [names, setNames] = useState<string[]>(['', '']);
  const [party, setParty] = useState<PartyMatch | null>(null);
  const [standings, setStandings] = useState<PartyStanding[] | null>(null);
  /** Day key while playing the daily artist. */
  const [daily, setDaily] = useState<string | null>(null);
  const [dailyRecord, setDailyRecord] = useState<DailyRecord>({ best: {} });
  const [today, setToday] = useState<string | null>(null);
  const snippet = useSnippet();

  // The daily artist and your scores come from this device's date and storage, so read them after the page loads.
  useEffect(() => {
    queueMicrotask(() => {
      setToday(dailyKey(new Date()));
      setDailyRecord(loadDailyRecord());
    });
  }, []);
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

  const drafting = Boolean(match && !result) || Boolean(party && !standings);
  const playing = Boolean(match || party);

  // While you pick an artist, quietly check that artist's unsure songs against
  // Apple and Deezer. Songs neither store can find are left out of your next match.
  useEffect(() => {
    if (playing) return;
    const catalog = getArtistCatalog(artistId);
    if (!catalog) return;
    let cancelled = false;
    void checkUnsureSongs(catalog.songs, () => cancelled);
    return () => {
      cancelled = true;
    };
  }, [artistId, playing]);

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

  const startDaily = () => {
    const key = dailyKey(new Date());
    const catalog = dailyArtist(ARTIST_CATALOGS, key);
    setToday(key);
    setDaily(key);
    setArtistId(catalog.id);
    begin(startMatch(withoutMissingSongs(catalog, knownMissing()), 'normal', new Date(), dailySeed(key)));
  };

  const start = () => {
    const catalog = getArtistCatalog(artistId);
    if (!catalog) return;
    setDaily(null);
    const ready = withoutMissingSongs(catalog, knownMissing());
    if (mode === 'party') beginParty(startParty(ready, names, new Date(), newSeed()));
    else begin(startMatch(ready, level, new Date(), newSeed()));
  };

  const beginParty = (next: PartyMatch) => {
    snippet.stop();
    setStandings(null);
    setParty(next);
    countPlay('game-started');
    window.scrollTo({ top: 0 });
  };

  const partyMove = (songId: string, options: PickOptions = {}) => {
    setParty((current) => (current ? partyPick(current, songId, options) : current));
  };

  const showHand = () => {
    setParty((current) => (current ? openHand(current) : current));
    window.scrollTo({ top: 0 });
  };

  const dropParty = () => {
    if (!party) return;
    const scored = finishParty(party);
    if (!scored) return;
    snippet.stop();
    setStandings(scored);
    countPlay('game-finished');
    window.scrollTo({ top: 0 });
  };

  /** Rematch: a computer game keeps the artist and level with a new seed; a challenge replays the same album to beat. */
  const rematch = () => {
    if (!match) return;
    if (daily) {
      begin(startMatch(match.catalog, 'normal', new Date(), dailySeed(daily)));
      return;
    }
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
    setParty(null);
    setStandings(null);
    setDaily(null);
    setChallenge(null);
    setChallengeNotice(null);
  };

  const askToLeave = () => (drafting ? setConfirmLeave(true) : leave());

  const drop = () => {
    if (!match) return;
    snippet.stop();
    const finished = challenge ? finishChallenge(match, challenge) : finishMatch(match);
    setResult(finished);
    if (daily && finished) {
      const next = recordDaily(dailyRecord, daily, finished.player.units);
      setDailyRecord(next);
      saveDailyRecord(next);
    }
    countPlay('game-finished');
    window.scrollTo({ top: 0 });
  };

  return (
    <main className="min-h-screen bg-[#08080c] px-4 pb-28 pt-5 text-zinc-200 sm:px-6">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
        <nav className="flex items-center justify-between">
          {playing ? (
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

        {challengeNotice && !playing && (
          <p role="status" className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100">
            {challengeNotice}
          </p>
        )}
        {!playing && challenge && <ChallengeIntro challenge={challenge} onStart={() => begin(startChallengeMatch(challenge))} onDecline={leave} />}
        {!playing && !challenge && (
          <Setup
            artistId={artistId}
            setArtistId={setArtistId}
            level={level}
            setLevel={setLevel}
            mode={mode}
            setMode={setMode}
            names={names}
            setNames={setNames}
            onStart={start}
            today={today}
            dailyRecord={dailyRecord}
            onDaily={startDaily}
          />
        )}
        {party && !isPartyDone(party) && party.handoff && <HandOff party={party} onReady={showHand} />}
        {party && !isPartyDone(party) && !party.handoff && (
          <DraftRound
            key={currentPlayer(party)}
            match={partyView(party)}
            onPick={partyMove}
            onReshuffle={() => setParty((current) => (current ? partyReshuffle(current) : current))}
            snippet={snippet}
            soundOn={sound.enabled}
            toBeat={null}
            party={party}
          />
        )}
        {party && isPartyDone(party) && !standings && <PartyDrop party={party} soundOn={sound.enabled} onDrop={dropParty} />}
        {party && standings && (
          <PartyResults
            party={party}
            standings={standings}
            soundOn={sound.enabled}
            onRematch={() => beginParty(partyRematch(party, new Date(), newSeed()))}
            onChange={leave}
          />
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
            daily={daily ? { key: daily, best: dailyRecord.best[daily] ?? 0, streak: dailyStreak(dailyRecord, daily) } : null}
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
  mode,
  setMode,
  names,
  setNames,
  onStart,
  today,
  dailyRecord,
  onDaily,
}: {
  artistId: string;
  setArtistId: (id: string) => void;
  level: CpuLevel;
  setLevel: (level: CpuLevel) => void;
  mode: GameMode;
  setMode: (mode: GameMode) => void;
  names: string[];
  setNames: (names: string[]) => void;
  onStart: () => void;
  today: string | null;
  dailyRecord: DailyRecord;
  onDaily: () => void;
}) {
  const chosen = getArtistCatalog(artistId);
  const todays = today ? dailyArtist(ARTIST_CATALOGS, today) : null;
  const todaysBest = today ? dailyRecord.best[today] : undefined;
  const streak = today ? dailyStreak(dailyRecord, today) : 0;
  const party = mode === 'party';
  const setCount = (count: number) => setNames(Array.from({ length: count }, (_, index) => names[index] ?? ''));
  return (
    <section aria-labelledby="artist-title" className="flex flex-col gap-6">
      <header className="flex flex-col gap-2">
        <h1 id="artist-title" className="text-3xl font-black leading-tight text-white sm:text-4xl">
          One artist. Seven songs. <span className="text-rose-400">${ARTIST_BUDGET} to spend.</span>
        </h1>
        <p className="text-[15px] leading-6 text-zinc-300">
          {party
            ? "Draft albums from one artist's songs with friends on this phone, passing it after each pick. Big hits cost more, so nobody gets them all."
            : "Draft an album from one artist's songs against the computer. Big hits cost more, so you can't have them all."}{' '}
          Whoever sells more in the first week wins.
        </p>
      </header>

      {todays && today && (
        <button
          type="button"
          onClick={onDaily}
          className="flex min-h-16 items-center gap-3 rounded-2xl border border-rose-400/40 bg-rose-400/[0.08] px-3 py-3 text-left transition hover:border-rose-400/70 active:scale-[0.99]"
        >
          <ArtistTile name={todays.name} />
          <span className="min-w-0 flex-1">
            <span className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wide text-rose-300">
              <CalendarDays className="h-3.5 w-3.5" aria-hidden="true" /> Today&apos;s artist · {dailyLabel(today)}
            </span>
            <span className="block truncate text-[17px] font-black text-white">{todays.name}</span>
            <span className="block text-xs text-zinc-400">
              {todaysBest ? `Your best today: ${units(todaysBest)}` : 'Same artist and first hand for everyone today'}
              {streak > 1 ? ` · ${streak}-day streak` : ''}
            </span>
          </span>
          <span className="flex-shrink-0 rounded-full bg-white px-3 py-2 text-sm font-black text-black">{todaysBest ? 'Again' : 'Play'}</span>
        </button>
      )}

      <fieldset>
        <legend className="mb-2 text-sm font-bold text-zinc-300">Play</legend>
        <div className="grid grid-cols-2 gap-2">
          {(
            [
              { id: 'computer', label: 'Vs computer', detail: 'Just you' },
              { id: 'party', label: 'Pass the phone', detail: `${PARTY_MIN_PLAYERS} to ${PARTY_MAX_PLAYERS} friends, one phone` },
            ] as const
          ).map((entry) => (
            <button
              key={entry.id}
              type="button"
              aria-pressed={mode === entry.id}
              onClick={() => setMode(entry.id)}
              className={`flex min-h-14 flex-col items-center justify-center rounded-2xl border px-2 py-2 transition ${
                mode === entry.id ? 'border-white bg-white text-black' : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/30'
              }`}
            >
              <span className="flex items-center gap-1.5 text-sm font-black">
                {entry.id === 'party' && <Smartphone className="h-4 w-4" aria-hidden="true" />}
                {entry.label}
              </span>
              <span className={`text-[11px] ${mode === entry.id ? 'text-black/60' : 'text-zinc-400'}`}>{entry.detail}</span>
            </button>
          ))}
        </div>
      </fieldset>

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

      {party ? (
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-2 text-sm font-bold text-zinc-300">Players</legend>
          <div className="grid grid-cols-3 gap-2">
            {Array.from({ length: PARTY_MAX_PLAYERS - PARTY_MIN_PLAYERS + 1 }, (_, index) => index + PARTY_MIN_PLAYERS).map((count) => (
              <button
                key={count}
                type="button"
                aria-pressed={names.length === count}
                onClick={() => setCount(count)}
                className={`min-h-12 rounded-2xl border text-sm font-black transition ${
                  names.length === count ? 'border-white bg-white text-black' : 'border-white/10 bg-white/[0.03] text-zinc-300 hover:border-white/30'
                }`}
              >
                {count} players
              </button>
            ))}
          </div>
          {names.map((name, index) => (
            <label key={index} className="flex items-center gap-3 text-sm font-bold text-zinc-300">
              <span className={`h-3 w-3 flex-shrink-0 rounded-full ${SEAT_TONES[index]}`} aria-hidden="true" />
              <span className="sr-only">Player {index + 1} name</span>
              <input
                value={name}
                maxLength={PARTY_NAME_MAX}
                onChange={(event) => setNames(names.map((entry, at) => (at === index ? event.target.value : entry)))}
                placeholder={`Player ${index + 1}`}
                autoComplete="off"
                className="min-h-12 flex-1 rounded-2xl border border-white/10 bg-white/[0.04] px-4 text-base text-white placeholder:text-zinc-500"
              />
            </label>
          ))}
          <p className="text-xs text-zinc-400">Picks go in snake order: whoever picks last in a round picks first in the next.</p>
        </fieldset>
      ) : (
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
      )}

      <ol className="flex flex-col gap-1.5 text-sm text-zinc-400">
        <li>
          1. Each round fills one slot, from Intro to Outro.{' '}
          {party ? 'Players take turns and pass the phone after every pick, so nobody sees your hand.' : 'You and the computer take turns.'}
        </li>
        <li>2. You&apos;re dealt {HAND_SIZE} songs a round: 3 recommended for the slot and {HAND_SIZE - 3} more. Reshuffle for ${RESHUFFLE_FEE}, or play your once-per-draft Wildcard for ${WILDCARD_FEE} to take any song.</li>
        <li>3. Every song has a price, from $1 to $5.</li>
        <li>
          4.{' '}
          {party
            ? 'Each album gets the lead single that sells most for it, then everyone sees their first-week sales side by side.'
            : 'Pick your lead single, drop the album and see your first-week sales.'}
        </li>
      </ol>

      <PromoTip />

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

interface AlbumRow {
  label: string;
  picks: ArtistPick[];
  tone: string;
  /** The album being picked for right now. */
  current: boolean;
}

/** One row per album: you and the computer, or every pass-the-phone player. */
function albumRows(match: ArtistMatch, party?: PartyMatch): AlbumRow[] {
  if (party) {
    const now = currentPlayer(party);
    return party.players.map((player, index) => ({ label: player.name, picks: player.picks, tone: SEAT_TONES[index], current: index === now }));
  }
  return [
    { label: 'You', picks: match.player, tone: 'bg-rose-400', current: true },
    { label: match.cpu.name.length > 8 ? 'Rival' : match.cpu.name, picks: match.rival, tone: 'bg-zinc-400', current: false },
  ];
}

/** Seven slots per album: filled, the one up now, and still open. */
function DraftStrip({ rows, round }: { rows: AlbumRow[]; round: number }) {
  return (
    <div className="mt-2 flex flex-col gap-1">
      {rows.map((row) => (
        <div key={row.label} className="flex items-center gap-2">
          <span className={`w-16 flex-shrink-0 truncate text-[10px] font-bold uppercase tracking-wide ${row.current ? 'text-white' : 'text-zinc-400'}`}>
            {row.label}
          </span>
          <ol className="grid flex-1 grid-cols-7 gap-1" aria-label={`${row.label}: ${row.picks.length} of ${ARTIST_ROLES.length} slots filled`}>
            {ARTIST_ROLES.map((role, index) => (
              <li
                key={role.id}
                className={`h-1.5 rounded-full ${
                  index < row.picks.length ? row.tone : index === round && row.current ? 'animate-pulse bg-white' : 'bg-white/10'
                }`}
              />
            ))}
          </ol>
        </div>
      ))}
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
  party,
}: {
  match: ArtistMatch;
  onPick: (songId: string, options?: PickOptions) => void;
  onReshuffle: () => void;
  snippet: ReturnType<typeof useSnippet>;
  soundOn: boolean;
  toBeat: { name: string; units: number } | null;
  /** Pass the phone: whose turn it is and everyone's albums. */
  party?: PartyMatch;
}) {
  const rows = albumRows(match, party);
  const turnName = party ? party.players[currentPlayer(party)]?.name : null;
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
              {turnName ? <span className="text-white">{turnName}&apos;s pick · </span> : null}
              {match.catalog.name} · Round {match.round + 1} of {ARTIST_ROLES.length}
            </p>
            <h1 id="round-title" className="text-2xl font-black text-white">
              {role.name}
            </h1>
          </div>
          <div className="text-right">
            <p className={`text-2xl font-black tabular-nums ${tight ? 'text-amber-300' : 'text-white'}`}>${money}</p>
            <p className="text-[11px] text-zinc-400">Max ${cap} this round</p>
            <p className="flex items-center justify-end gap-1 text-[11px] font-bold text-emerald-300">
              <Megaphone className="h-3 w-3" aria-hidden="true" /> Unspent = promo
            </p>
          </div>
        </div>
        <div className="mt-2 h-1.5 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <div
            className={`h-full rounded-full transition-all duration-500 ${tight ? 'bg-amber-400' : 'bg-emerald-400'}`}
            style={{ width: `${Math.max(0, (money / ARTIST_BUDGET) * 100)}%` }}
          />
        </div>
        <DraftStrip rows={rows} round={match.round} />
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
          song left. Both come out of your ${ARTIST_BUDGET}. Whatever you don&apos;t spend at the end goes into promo and adds first-week
          sales.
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

      <AlbumSoFar rows={rows} />
    </section>
  );
}

/** "took Stronger (Banger, $4)", "reshuffled, then took ...", or "played a Wildcard on ...". */
function rivalMove(pick: ArtistPick): string {
  const what = `${pick.song.title} (${roleById(pick.role).name}, $${songPrice(pick.song)})`;
  const redeal = pick.reshuffles ? `reshuffled for $${pick.reshuffles * RESHUFFLE_FEE}, then ` : '';
  return pick.wildcard ? `${redeal}played a Wildcard on ${what}` : `${redeal}took ${what}`;
}

function AlbumSoFar({ rows }: { rows: AlbumRow[] }) {
  const many = rows.length > 2;
  return (
    <details className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3" open={rows.some((row) => row.current && row.picks.length > 0)}>
      <summary className="cursor-pointer text-sm font-bold text-zinc-300">{many ? 'Every album so far' : 'Both albums so far'}</summary>
      <table className={`mt-2 w-full table-fixed ${many ? 'text-xs' : 'text-sm'}`}>
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wide text-zinc-400">
            <th className={`${many ? 'w-16' : 'w-24'} pb-1 font-bold`}>Slot</th>
            {rows.map((row) => (
              <th key={row.label} className="truncate pb-1 pr-2 font-bold">
                {row.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {ARTIST_ROLES.map((role) => (
            <tr key={role.id} className="align-top">
              <td className="truncate py-0.5 pr-1 text-zinc-400">{role.name}</td>
              {rows.map((row) => {
                const pick = row.picks.find((entry) => entry.role === role.id);
                return (
                  <td key={row.label} className={`truncate py-0.5 pr-2 ${pick ? (row.current ? 'text-white' : 'text-zinc-300') : 'text-zinc-600'}`}>
                    {pick ? pick.song.title : 'Open'}
                  </td>
                );
              })}
            </tr>
          ))}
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
  daily,
  soundOn,
  onRematch,
  onChange,
  onPlayComputer,
}: {
  match: ArtistMatch;
  result: ArtistMatchResult;
  challenge: ResolvedArtistChallenge | null;
  daily: { key: string; best: number; streak: number } | null;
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
      label: daily ? `Daily artist · ${dailyLabel(daily.key)}` : null,
    }),
    [match, result, rivalName, challenge, name, link, daily],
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
        {headline ? headline.versus : daily ? `Today's artist · ${dailyLabel(daily.key)} · ${match.catalog.name}` : `My ${match.catalog.name} album · week one`}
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
        {daily && (
          <p className="text-xs font-bold text-rose-200">
            Your best today: {units(Math.max(daily.best, result.player.units))}
            {daily.streak > 1 ? ` · ${daily.streak}-day streak` : ''} · Share it so friends can try to beat it
          </p>
        )}
      </header>

      <ScoreBreakdown
        columns={[
          { name: 'You', parts: result.player.parts, total: result.player.units },
          { name: rivalName, parts: result.rival.parts, total: result.rival.units },
        ]}
      />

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
        {challenge ? `Rematch ${rivalName === 'Your friend' ? 'your friend' : rivalName}` : daily ? "Replay today's artist" : 'Run it back'}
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

/** Before the draft: unspent money is not wasted. */
function PromoTip() {
  return (
    <p className="flex gap-2 rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.06] px-4 py-3 text-sm leading-6 text-emerald-100">
      <Megaphone className="mt-1 h-4 w-4 flex-shrink-0" aria-hidden="true" />
      <span>
        <strong>Money you don&apos;t spend isn&apos;t wasted.</strong> It goes into promo and adds first-week sales: about{' '}
        {units(PROMO_UNITS_PER_DOLLAR)} per dollar for the first ${PROMO_FULL_DOLLARS}, half that after. So a cheap song that fits can
        beat a pricey hit.
      </span>
    </p>
  );
}

const BREAKDOWN_ROWS: { key: keyof ArtistScoreParts | 'hype'; label: string; why: string }[] = [
  { key: 'songs', label: 'Hit songs', why: 'hit songs' },
  { key: 'fit', label: 'Slot fit', why: 'slot fit' },
  { key: 'promo', label: 'Promo', why: 'promo' },
  { key: 'rest', label: 'Fans, market, luck', why: 'fans, the market and luck' },
  { key: 'hype', label: 'Hype card', why: 'the hype card' },
];

interface BreakdownColumn {
  name: string;
  parts: ArtistScoreParts;
  /** Units from a hype card, if this game had them. */
  hype?: number;
  total: number;
}

const shortUnits = (value: number) => `${value < 0 ? '−' : ''}${Math.round(Math.abs(value) / 1000).toLocaleString('en-US')}K`;

function partValue(column: BreakdownColumn, key: keyof ArtistScoreParts | 'hype'): number {
  return key === 'hype' ? (column.hype ?? 0) : column.parts[key];
}

/**
 * "Maya's biggest edge over Sam was slot fit (+41K on that row)." The row where the winner gained
 * most over second place. Worded as one row's gap so it never reads as the winning margin.
 */
function breakdownWhy(columns: BreakdownColumn[]): string | null {
  const sorted = [...columns].sort((a, b) => b.total - a.total);
  const [first, second] = sorted;
  if (!first || !second || first.total === second.total) return null;
  let best = BREAKDOWN_ROWS[0];
  let gap = -Infinity;
  for (const row of BREAKDOWN_ROWS) {
    const diff = partValue(first, row.key) - partValue(second, row.key);
    if (diff > gap) {
      gap = diff;
      best = row;
    }
  }
  if (gap <= 0) return null;
  const owner = first.name === 'You' ? 'Your' : `${first.name}'s`;
  const other = second.name === 'You' ? 'you' : second.name;
  return `${owner} biggest edge over ${other} was ${best.why} (+${shortUnits(gap)} on that row).`;
}

/** Where each album's sales came from, side by side. */
function ScoreBreakdown({ columns }: { columns: BreakdownColumn[] }) {
  const sorted = [...columns].sort((a, b) => b.total - a.total);
  const rows = BREAKDOWN_ROWS.filter((row) => row.key !== 'hype' || sorted.some((column) => column.hype !== undefined));
  const why = breakdownWhy(sorted);
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
      <h2 className="text-sm font-bold text-zinc-300">Score breakdown</h2>
      {why && <p className="mt-1 text-sm font-bold text-white">{why}</p>}
      <table className={`mt-2 w-full table-fixed tabular-nums ${sorted.length > 2 ? 'text-xs' : 'text-sm'}`}>
        <thead>
          <tr className="text-left text-[11px] uppercase tracking-wide text-zinc-400">
            <th className="w-[38%] pb-1 font-bold">From</th>
            {sorted.map((column) => (
              <th key={column.name} className="truncate pb-1 pr-1 text-right font-bold">
                {column.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            const values = sorted.map((column) => partValue(column, row.key));
            const top = Math.max(...values);
            return (
              <tr key={row.key}>
                <td className="truncate py-0.5 pr-1 text-zinc-400">{row.label}</td>
                {values.map((value, index) => (
                  <td
                    key={sorted[index].name}
                    className={`py-0.5 pr-1 text-right ${value === top && values.some((other) => other !== top) ? 'font-bold text-white' : value < 0 ? 'text-rose-300' : 'text-zinc-300'}`}
                  >
                    {value > 0 && row.key === 'hype' ? '+' : ''}
                    {shortUnits(value)}
                  </td>
                ))}
              </tr>
            );
          })}
          <tr className="border-t border-white/10">
            <td className="pt-1 font-bold text-zinc-300">Total</td>
            {sorted.map((column) => (
              <td key={column.name} className="pt-1 pr-1 text-right font-black text-white">
                {shortUnits(column.total)}
              </td>
            ))}
          </tr>
        </tbody>
      </table>
    </div>
  );
}

/** Between two players: hide the last hand until the next player says they have the phone. */
function HandOff({ party, onReady }: { party: PartyMatch; onReady: () => void }) {
  const seat = currentPlayer(party);
  const name = party.players[seat]?.name ?? `Player ${seat + 1}`;
  const role = ARTIST_ROLES[party.round];
  const moves = movesSinceLastTurn(party, seat);
  const money = budgetLeft(party.players[seat]?.picks ?? []);
  const first = party.moves.length === 0;
  return (
    <section aria-labelledby="handoff-title" className="flex flex-col gap-5">
      <div className="flex flex-col items-center gap-3 pt-6 text-center">
        <span className={`flex h-16 w-16 items-center justify-center rounded-2xl text-black ${SEAT_TONES[seat]}`}>
          <Smartphone className="h-8 w-8" aria-hidden="true" />
        </span>
        <p className="text-xs font-bold uppercase tracking-widest text-zinc-400">
          {party.catalog.name} · Round {party.round + 1} of {ARTIST_ROLES.length} · {role.name}
        </p>
        <h1 id="handoff-title" className="text-3xl font-black leading-tight text-white">
          {first ? `${name} picks first` : `Pass the phone to ${name}`}
        </h1>
        <p className="text-sm text-zinc-400">
          Everyone else, look away. {name} has ${money} left, and whatever&apos;s unspent at the end goes into promo.
        </p>
      </div>
      {moves.length > 0 && (
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
          <h2 className="text-sm font-bold text-zinc-300">{party.players[seat]?.picks.length ? `Since ${name}'s last pick` : 'Picked so far'}</h2>
          <ul className="mt-1 flex flex-col gap-1 text-sm text-zinc-300">
            {moves.map((move, index) => (
              <li key={`${move.pick.song.id}-${index}`}>
                <span className="font-bold text-white">{party.players[move.player]?.name}</span> {rivalMove(move.pick)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-white/[0.06] bg-[#08080c]/95 px-4 pt-3 backdrop-blur">
        <button
          type="button"
          onClick={onReady}
          className="mx-auto block min-h-14 w-full max-w-xl truncate rounded-full bg-white px-8 py-4 text-lg font-black text-black transition hover:bg-zinc-200 active:scale-[0.98]"
        >
          I&apos;m {name}, show my hand
        </button>
      </div>
    </section>
  );
}

/** Every album is drafted: each player flips a hype card, then the albums drop. */
function PartyDrop({ party, soundOn, onDrop }: { party: PartyMatch; soundOn: boolean; onDrop: () => void }) {
  const cards = useMemo(() => partyHypeCards(party), [party]);
  const [flipped, setFlipped] = useState<number[]>([]);
  const all = flipped.length === party.players.length;
  useEffect(() => {
    playDraftCompleteFanfare(soundOn);
    // Only when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const flip = (index: number) => {
    if (flipped.includes(index)) return;
    playDraftLockSound(soundOn);
    setFlipped((current) => [...current, index]);
  };
  return (
    <section aria-labelledby="drop-title" className="flex flex-col gap-4">
      <header>
        <h1 id="drop-title" className="text-2xl font-black text-white">
          All {party.players.length} albums are drafted
        </h1>
        <p className="mt-1 text-sm leading-6 text-zinc-400">
          Put the phone where everyone can see it. Before release week, each player flips a hype card. It can help or hurt, but only a
          little, so the better album still usually wins. Each album&apos;s lead single is the song that sells most for it.
        </p>
      </header>
      <ul className="flex flex-col gap-2" aria-live="polite">
        {party.players.map((player, index) => {
          const card = cards[index];
          const open = flipped.includes(index);
          return (
            <li key={player.name}>
              {open ? (
                <div
                  className={`animate-fade-in rounded-2xl border px-4 py-3 ${
                    card.share > 0 ? 'border-emerald-300/40 bg-emerald-300/[0.06]' : card.share < 0 ? 'border-rose-400/40 bg-rose-400/[0.06]' : 'border-white/15 bg-white/[0.03]'
                  }`}
                >
                  <p className="flex items-baseline justify-between gap-3">
                    <span className="text-sm font-bold text-zinc-300">{player.name}</span>
                    <span className={`text-lg font-black ${card.share > 0 ? 'text-emerald-300' : card.share < 0 ? 'text-rose-300' : 'text-zinc-300'}`}>
                      {hypeShareText(card)}
                    </span>
                  </p>
                  <p className="text-[15px] font-black text-white">{card.name}</p>
                  <p className="text-xs text-zinc-400">{card.text}</p>
                </div>
              ) : (
                <button
                  type="button"
                  onClick={() => flip(index)}
                  className="flex min-h-16 w-full items-center gap-3 rounded-2xl border border-white/15 bg-white/[0.03] px-4 py-3 text-left transition hover:border-white/40 active:scale-[0.99]"
                >
                  <span className={`h-3 w-3 flex-shrink-0 rounded-full ${SEAT_TONES[index]}`} aria-hidden="true" />
                  <span className="flex-1 text-[15px] font-black text-white">{player.name}</span>
                  <span className="flex items-center gap-1 text-sm font-bold text-amber-200">
                    <Sparkles className="h-4 w-4" aria-hidden="true" /> Flip hype card
                  </span>
                </button>
              )}
            </li>
          );
        })}
      </ul>
      <AlbumSoFar rows={party.players.map((player, index) => ({ label: player.name, picks: player.picks, tone: SEAT_TONES[index], current: true }))} />
      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-white/[0.06] bg-[#08080c]/95 px-4 pt-3 backdrop-blur">
        <button
          type="button"
          onClick={onDrop}
          disabled={!all}
          className="mx-auto block min-h-14 w-full max-w-xl rounded-full bg-white px-8 py-4 text-lg font-black text-black transition hover:bg-zinc-200 active:scale-[0.98] disabled:bg-white/20"
        >
          {all ? 'Drop the albums' : `Flip ${party.players.length - flipped.length} more hype card${party.players.length - flipped.length === 1 ? '' : 's'}`}
        </button>
      </div>
    </section>
  );
}

/** Pass-the-phone results: every player's first week side by side, best first. */
function PartyResults({
  party,
  standings,
  soundOn,
  onRematch,
  onChange,
}: {
  party: PartyMatch;
  standings: PartyStanding[];
  soundOn: boolean;
  onRematch: () => void;
  onChange: () => void;
}) {
  const progress = useCountUp(true);
  const landed = progress >= 1;
  const cheered = useRef(false);
  const top = Math.max(1, ...standings.map((entry) => entry.result.units));
  const winners = standings.filter((entry) => entry.place === 1);
  const someoneWon = winners.length < standings.length;
  const second = standings.find((entry) => entry.place > 1);
  const margin = winners.length === 1 && second ? winners[0].result.units - second.result.units : 0;
  const nextFirst = party.players[party.players.length - 1]?.name;

  useEffect(() => {
    if (!landed || cheered.current) return;
    cheered.current = true;
    if (someoneWon) {
      playCrowdCheerSound(soundOn);
      playAirhornSound(soundOn);
    }
  }, [landed, someoneWon, soundOn]);

  return (
    <section aria-labelledby="party-result-title" className="flex flex-col gap-4">
      <p className="text-center text-xs font-bold uppercase tracking-widest text-rose-300">
        {party.catalog.name} · pass the phone · week one
      </p>
      <div className="flex flex-col gap-3 rounded-3xl border border-white/[0.08] bg-white/[0.03] p-4">
        {standings.map((entry) => {
          const lead = party.players[entry.player]?.picks.find((pick) => pick.song.id === entry.result.leadSingleId);
          const value = entry.result.units * progress;
          return (
            <div key={entry.player} className="flex flex-col gap-1">
              <div className="flex items-baseline justify-between gap-3">
                <span className="flex min-w-0 items-center gap-1.5 text-sm font-bold text-zinc-300">
                  {entry.place === 1 && someoneWon && landed && <Trophy className="h-4 w-4 flex-shrink-0 text-amber-300" aria-label="Winner" />}
                  <span className="truncate">
                    {entry.place}. {entry.name}
                  </span>
                </span>
                <span className="text-2xl font-black tabular-nums text-white">{units(value)}</span>
              </div>
              <div className="h-3 overflow-hidden rounded-full bg-white/10">
                <div className={`h-full rounded-full ${SEAT_TONES[entry.player]}`} style={{ width: `${(value / top) * 100}%` }} />
              </div>
              <p className="truncate text-[11px] text-zinc-400">
                {entry.hype.name} {hypeShareText(entry.hype)}
                {lead ? ` · Lead single: ${lead.song.title}` : ''}
              </p>
            </div>
          );
        })}
      </div>
      <header className={`flex flex-col items-center gap-2 py-1 text-center transition-opacity duration-300 ${landed ? 'opacity-100' : 'opacity-0'}`}>
        {someoneWon && landed && <Trophy className="animate-fade-in h-9 w-9 text-amber-300" aria-hidden="true" />}
        <h1 id="party-result-title" className="text-3xl font-black text-white">
          {partyHeadline(standings)}
        </h1>
        {margin > 0 && second && (
          <p className="text-sm text-zinc-400">
            by {units(margin)} over {second.name} · {party.market.name}
          </p>
        )}
      </header>

      <ScoreBreakdown
        columns={standings.map((entry) => ({
          name: entry.name,
          parts: entry.result.parts,
          hype: entry.result.units - entry.beforeHype,
          total: entry.result.units,
        }))}
      />

      <button
        type="button"
        onClick={onRematch}
        className="min-h-14 w-full rounded-full bg-white px-8 py-4 text-lg font-black text-black transition hover:bg-zinc-200 active:scale-[0.98]"
      >
        Play again{nextFirst ? ` · ${nextFirst} picks first` : ''}
      </button>
      <button
        type="button"
        onClick={onChange}
        className="min-h-12 w-full rounded-full border border-white/10 text-sm font-bold text-zinc-300 hover:border-white/30 hover:text-white"
      >
        Change artist or players
      </button>

      {standings.map((entry) => (
        <Receipt
          key={entry.player}
          title={`${entry.name}'s album`}
          picks={party.players[entry.player]?.picks ?? []}
          total={entry.result.units}
          reasons={entry.result.reasons}
        />
      ))}
    </section>
  );
}
