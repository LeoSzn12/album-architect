'use client';

import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { CalendarDays, ChevronLeft, ExternalLink, Loader2, Pause, Play, Search, Share2, Shuffle, Smartphone, Sparkles, Trophy, Volume2, VolumeX } from 'lucide-react';
import { ARTIST_CATALOGS, getArtistCatalog } from '@/data/artistCatalogs';
import { playableCatalog } from '@/lib/artistMode/songCheck';
import { loadSavedDraft, resumeDraft, saveParty, saveSolo, storeDraft, type ResumedDraft } from '@/lib/artistMode/savedDraft';
import { useModalA11y } from '@/hooks/useModalA11y';
import { getAppleMusicUrl } from '@/lib/musicBridge';
import { SONG_CLIPS } from '@/lib/realMedia';
import {
  artistChallengeHeadline,
  buildArtistChallengeUrl,
  challengeFromMatch,
  challengePick,
  challengeProblemMessage,
  computerMatchAfterChallenge,
  finishChallenge,
  loadArtistChallenge,
  matchForWeek,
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
  formatPartyShareText,
  renderArtistShareImage,
  saveArtistImage,
  shareArtistResult,
  shareVerdict,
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
  closePartyEar,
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
import { ARTIST_BUDGET, ARTIST_ROLES, EAR_PRICE, HAND_SIZE, RESHUFFLE_FEE, WILDCARD_FEE, roleById, roleFit, songPrice } from '@/lib/artistMode/rules';
import {
  budgetLeft,
  canAfford,
  canReshuffle,
  canUseWildcard,
  chooseLeadSingle,
  closeEar,
  earSong,
  finishMatch,
  isDraftDone,
  mysterySong,
  playerMoney,
  playerPick,
  priceCap,
  redealHand,
  reshuffle,
  reshuffleBlock,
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
import { WEEK_DAYS, leaderOn, salesAt, salesByDay } from '@/lib/artistMode/releaseWeek';
import { PROMO_FULL_DOLLARS, PROMO_UNITS_PER_DOLLAR, type ArtistScoreParts } from '@/lib/artistMode/scoring';
import type { ArtistPick, ArtistRoleId, ArtistSong } from '@/lib/artistMode/types';
import { albumVerdict, type AlbumVerdict } from '@/lib/artistMode/verdict';
import {
  playAirhornSound,
  playCrowdCheerSound,
  playCrowdGaspSound,
  playDraftCompleteFanfare,
  playDraftLockSound,
} from '@/lib/audioEngine';
import { countPlay } from '@/lib/playCounter';
import { siteBaseUrl } from '@/lib/siteUrl';
import { useSoundSetting } from '@/lib/soundSetting';
import { loadName, saveName } from '@/lib/biddingWar/player';
import { ROLE_ICON, barWidth, hypeIcon, marketIcon, shortReason } from '@/lib/artistMode/visuals';
import { albumQuery } from '@/lib/artistMode/albumCover';
import { SongCover } from './SongCover';
import { EarRound } from './EarRound';
import { useSongDeck, wasPlayed, type SongDeck } from '@/components/biddingWar/useSongDeck';
import { useSnippet, type SnippetStatus } from './useSnippet';

const LEVELS: { id: CpuLevel; label: string; detail: string }[] = [
  { id: 'easy', label: 'Easy', detail: 'Crate Digger' },
  { id: 'normal', label: 'Normal', detail: 'Hitmaker' },
  { id: 'hard', label: 'Hard', detail: 'Vibe Curator' },
];

/** How long the computer "thinks" after your pick, so you see its answer land. */
const RIVAL_BEAT_MS = 650;
/** A new hand ignores taps this long, so a double tap on the last screen never drafts a song. */
const SETTLE_MS = 400;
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

/** How a pick suits its slot, said in a word or two after the pick. The number itself stays hidden. */
function fitWords(song: ArtistSong, role: ArtistRoleId): { text: string; tone: string } {
  const fit = roleFit(song, role);
  if (fit >= 6.5) return { text: '✅ Great fit', tone: 'text-emerald-300' };
  if (fit >= 4) return { text: '👍 OK fit', tone: 'text-amber-200' };
  return { text: '⚠️ A stretch', tone: 'text-rose-300' };
}

function useSound() {
  const { enabled, toggle } = useSoundSetting();
  return { enabled, toggle };
}

function SoundButton({ sound }: { sound: ReturnType<typeof useSound> }) {
  return (
    <button
      type="button"
      onClick={sound.toggle}
      aria-pressed={sound.enabled}
      aria-label={sound.enabled ? 'Turn sound effects off' : 'Turn sound effects on'}
      className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full text-zinc-400 hover:text-white"
    >
      {sound.enabled ? <Volume2 className="h-4 w-4" aria-hidden="true" /> : <VolumeX className="h-4 w-4" aria-hidden="true" />}
    </button>
  );
}

/** What a pick cost: the song's price, or the flat price for one grabbed by ear. */
const paidFor = (pick: ArtistPick) => (pick.byEar ? EAR_PRICE : songPrice(pick.song));

/**
 * Artist mode: draft 7 songs from one artist on a $22 budget, then see who sells more in week one.
 * standIns: play the game's own beats where clips can't play, for a build outside the site.
 */
export function ArtistModeGame({ standIns = false }: { standIns?: boolean }) {
  const [artistId, setArtistId] = useState(ARTIST_CATALOGS[0].id);
  const [level, setLevel] = useState<CpuLevel>('normal');
  const [match, setMatch] = useState<ArtistMatch | null>(null);
  const [result, setResult] = useState<ArtistMatchResult | null>(null);
  const [challenge, setChallenge] = useState<ResolvedArtistChallenge | null>(null);
  const [challengeNotice, setChallengeNotice] = useState<string | null>(null);
  /** A draft left on this device, offered on the first screen. */
  const [saved, setSaved] = useState<ResumedDraft | null>(null);
  const [mode, setMode] = useState<GameMode>('computer');
  const [names, setNames] = useState<string[]>(['', '']);
  const [party, setParty] = useState<PartyMatch | null>(null);
  const [standings, setStandings] = useState<PartyStanding[] | null>(null);
  /** Day key while playing the daily artist. */
  const [daily, setDaily] = useState<string | null>(null);
  const [dailyRecord, setDailyRecord] = useState<DailyRecord>({ best: {} });
  const [today, setToday] = useState<string | null>(null);
  /** A new start waiting for a yes, because it would replace the saved draft. */
  const [replacing, setReplacing] = useState<{ go: () => void } | null>(null);
  const snippet = useSnippet();

  // The daily artist and your scores come from this device's date and storage, so read them after the page loads.
  useEffect(() => {
    queueMicrotask(() => {
      setToday(dailyKey(new Date()));
      setDailyRecord(loadDailyRecord());
      const draft = loadSavedDraft();
      const resumed = draft ? resumeDraft(draft, ARTIST_CATALOGS) : null;
      if (draft && !resumed) storeDraft(null);
      setSaved(resumed);
    });
  }, []);
  // A page left open overnight moves on to the new day's artist.
  useEffect(() => {
    const refresh = () => { if (document.visibilityState === 'visible') setToday(dailyKey(new Date())); };
    document.addEventListener('visibilitychange', refresh);
    return () => document.removeEventListener('visibilitychange', refresh);
  }, []);
  const sound = useSound();
  const deck = useSongDeck(sound.enabled, { beats: standIns, patience: 3000 });

  // A friend's challenge comes in the link. It stays in the address until you start it or
  // turn it down, so a reload or "Open in Safari" keeps it.
  useEffect(() => {
    const loaded = loadArtistChallenge(window.location.search, ARTIST_CATALOGS);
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

  const playing = Boolean(match || party);
  /** Choosing a song: that screen has its own Home and sound buttons. */
  const picking = Boolean(match && !isDraftDone(match)) || Boolean(party && !isPartyDone(party) && !party.handoff);

  // Every move is kept on this device, so a reload, a call or the Back button never loses a draft.
  useEffect(() => {
    if (match && !result) storeDraft(saveSolo(match, challenge, daily, Date.now()));
    else if (party && !standings) storeDraft(saveParty(party, Date.now()));
  }, [match, result, party, standings, challenge, daily]);

  const goHome = useCallback(() => {
    snippet.stop();
    // Leaving mid-draft keeps it: the first screen offers to carry on.
    setSaved(
      match && !result
        ? { kind: 'solo', match, challenge, daily }
        : party && !standings
          ? { kind: 'party', party: { ...party, handoff: !isPartyDone(party) } }
          : null,
    );
    setMatch(null);
    setResult(null);
    setParty(null);
    setStandings(null);
    setDaily(null);
    setChallenge(null);
    setChallengeNotice(null);
    setToday(dailyKey(new Date()));
    window.scrollTo({ top: 0 });
  }, [match, result, party, standings, challenge, daily, snippet]);

  // The phone's Back button goes back to the artist list instead of out of the game.
  const onBack = useRef(goHome);
  useEffect(() => {
    onBack.current = goHome;
  }, [goHome]);
  const inHistory = useRef(false);
  const leaving = useRef(false);
  useEffect(() => {
    const back = () => {
      if (!inHistory.current) return;
      inHistory.current = false;
      leaving.current = false;
      onBack.current();
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, []);
  const leave = () => {
    // A double tap is one step back, not two.
    if (leaving.current) return;
    if (!inHistory.current) { goHome(); return; }
    leaving.current = true;
    window.history.back();
  };
  /** Runs a new start, after asking when it would replace picks already made. */
  const startOver = (go: () => void) => {
    const picks = saved?.kind === 'party' ? saved.party.moves.length : saved?.match.player.length ?? 0;
    if (picks > 0) setReplacing({ go });
    else go();
  };

  /** Common to every way into a draft: the challenge link leaves the address, and Back leads here. */
  const enter = () => {
    snippet.stop();
    // Inside the tap, so the phone lets each round's mystery song start by itself.
    deck.unlock();
    setSaved(null);
    try {
      const cleaned = stripArtistChallengeParams(window.location.href);
      if (cleaned) window.history.replaceState(window.history.state, '', cleaned);
      if (!inHistory.current) {
        window.history.pushState(window.history.state, '', window.location.href);
        inHistory.current = true;
      }
    } catch {
      // Some embedded pages have no address of their own. The Home button still works.
    }
    window.scrollTo({ top: 0 });
  };

  const resume = () => {
    if (!saved) return;
    enter();
    setResult(null);
    setStandings(null);
    if (saved.kind === 'party') {
      setMode('party');
      setParty(saved.party);
      return;
    }
    setChallenge(saved.challenge);
    setDaily(saved.daily);
    setArtistId(saved.match.catalog.id);
    setMatch(saved.match);
  };

  const declineChallenge = () => {
    const cleaned = stripArtistChallengeParams(window.location.href);
    if (cleaned) window.history.replaceState(window.history.state, '', cleaned);
    setChallenge(null);
    setChallengeNotice(null);
  };

  const begin = (next: ArtistMatch) => {
    enter();
    setResult(null);
    setMatch(next);
    countPlay('game-started');
  };

  const startDaily = () => {
    const key = dailyKey(new Date());
    const catalog = dailyArtist(ARTIST_CATALOGS, key);
    setToday(key);
    setDaily(key);
    setArtistId(catalog.id);
    begin(startMatch(playableCatalog(catalog), 'normal', new Date(), dailySeed(key)));
  };

  const start = () => {
    const catalog = getArtistCatalog(artistId);
    if (!catalog) return;
    setDaily(null);
    const ready = playableCatalog(catalog);
    if (mode === 'party') beginParty(startParty(ready, names, new Date(), newSeed()));
    else begin(startMatch(ready, level, new Date(), newSeed()));
  };

  // "/artist/#daily" opens today's artist and "/artist/#party" the names for one phone. A draft
  // left on this device is asked about first, as with any new start.
  useEffect(() => {
    const way = window.location.hash;
    if (way !== '#daily' && way !== '#party') return;
    window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    const draft = loadSavedDraft();
    const resumed = draft ? resumeDraft(draft, ARTIST_CATALOGS) : null;
    const picks = resumed?.kind === 'party' ? resumed.party.moves.length : resumed?.match.player.length ?? 0;
    queueMicrotask(() => {
      if (way === '#party') setMode('party');
      else if (picks > 0) setReplacing({ go: startDaily });
      else startDaily();
    });
    // Only the address the page opened with counts.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const beginParty = (next: PartyMatch) => {
    enter();
    setStandings(null);
    setParty(next);
    countPlay('game-started');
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
    storeDraft(null);
    setStandings(scored);
    countPlay('game-finished');
    window.scrollTo({ top: 0 });
  };

  /** Rematch: a computer game keeps the artist and level with a new seed; a challenge replays the same album to beat. */
  const rematch = () => {
    if (!match) return;
    if (daily) {
      // The same week as before, so a replay after midnight is still the same game.
      begin(redealHand(matchForWeek(match.catalog, 'normal', match.weekKey, dailySeed(daily))));
      return;
    }
    begin(challenge ? rematchChallenge(challenge) : rematchMatch(match, new Date(), newSeed()));
  };

  const playComputer = () => {
    if (!challenge) return;
    const full = getArtistCatalog(challenge.catalog.id);
    const next = computerMatchAfterChallenge(challenge, new Date(), newSeed(), full ? playableCatalog(full) : undefined);
    setChallenge(null);
    begin(next);
  };

  const pickSong = (songId: string, options: PickOptions = {}) =>
    setMatch((current) =>
      current ? (challenge ? challengePick(current, challenge.picks, songId, options) : playerPick(current, songId, options)) : current,
    );

  const redeal = () => setMatch((current) => (current ? reshuffle(current) : current));

  const drop = () => {
    if (!match) return;
    snippet.stop();
    const finished = challenge ? finishChallenge(match, challenge) : finishMatch(match);
    setResult(finished);
    if (finished) storeDraft(null);
    if (daily && finished) {
      const next = recordDaily(dailyRecord, daily, finished.player.units);
      setDailyRecord(next);
      saveDailyRecord(next);
    }
    countPlay('game-finished');
    window.scrollTo({ top: 0 });
  };

  return (
    <main className="min-h-screen overflow-x-clip bg-[#08080c] px-4 pb-28 pt-5 text-zinc-200 sm:px-6">
      <div className="mx-auto flex w-full max-w-xl flex-col gap-5">
        {!picking && <nav className="flex items-center justify-between">
          {playing ? (
            <button
              type="button"
              onClick={leave}
              aria-label="Home: back to the artist list"
              className="flex min-h-11 items-center gap-1.5 rounded-full border border-white/10 px-3 text-sm font-bold text-zinc-200 hover:border-white/30 hover:text-white"
            >
              <span aria-hidden="true">🏠</span> Home
            </button>
          ) : (
            <BackToFirstWeek />
          )}
          <div className="flex items-center gap-2">
            <span className="text-xs font-bold uppercase tracking-widest text-rose-400">Artist mode · Beta</span>
            <SoundButton sound={sound} />
          </div>
        </nav>}

        {challengeNotice && !playing && (
          <p role="status" className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100">
            {challengeNotice}
          </p>
        )}
        {!playing && challenge && <ChallengeIntro challenge={challenge} saved={saved} onResume={resume} onStart={() => startOver(() => begin(startChallengeMatch(challenge)))} onDecline={declineChallenge} />}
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
            onStart={() => startOver(start)}
            today={today}
            dailyRecord={dailyRecord}
            onDaily={() => startOver(startDaily)}
            saved={saved}
            onResume={resume}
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
            sound={sound}
            deck={deck}
            onHeard={() => setParty((current) => (current ? closePartyEar(current) : current))}
            toBeat={null}
            party={party}
            onHome={leave}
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
            sound={sound}
            deck={deck}
            onHeard={() => setMatch((current) => (current ? closeEar(current) : current))}
            toBeat={challenge ? { name: challenge.rivalName, units: challenge.units } : null}
            onHome={leave}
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

        <ReplaceDraftDialog open={replacing !== null} onKeep={() => setReplacing(null)} onReplace={() => { setReplacing(null); replacing?.go(); }} />

        <p className="text-center text-[11px] leading-5 text-zinc-400">
          {SONG_CLIPS && 'Previews from Apple Music, or Deezer when Apple has none. '}Song ratings and sales are game numbers. Fan-made game, not
          affiliated with any artist or label.
        </p>
      </div>
    </main>
  );
}

/** False for a moment after a screen opens, so the second half of a double tap can't press its button. */
function useSettled(): boolean {
  const [settled, setSettled] = useState(false);
  useEffect(() => {
    const timer = setTimeout(() => setSettled(true), SETTLE_MS);
    return () => clearTimeout(timer);
  }, []);
  return settled;
}

function BackToFirstWeek() {
  const settled = useSettled();
  return (
    <Link href="/" prefetch={false} className={`flex min-h-11 items-center gap-1 text-sm font-bold text-zinc-400 hover:text-white ${settled ? '' : 'pointer-events-none'}`}>
      <ChevronLeft className="h-4 w-4" aria-hidden="true" /> First Week
    </Link>
  );
}

function ReplaceDraftDialog({ open, onKeep, onReplace }: { open: boolean; onKeep: () => void; onReplace: () => void }) {
  const { modalRef, handleBackdropClick, modalProps } = useModalA11y({ isOpen: open, onClose: onKeep });
  if (!open) return null;
  return (
    <div onClick={handleBackdropClick} className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 animate-fade-in">
      <div ref={modalRef} {...modalProps} aria-labelledby="replace-title" className="flex w-full max-w-sm flex-col gap-3 rounded-3xl border border-white/10 bg-[#121216] p-5 text-center">
        <p className="text-4xl" aria-hidden="true">💿</p>
        <h2 id="replace-title" className="text-xl font-black text-white">Replace the album you started?</h2>
        <button type="button" onClick={onKeep} className="min-h-12 rounded-full bg-white text-base font-black text-black hover:bg-zinc-200">Keep it</button>
        <button type="button" onClick={onReplace} className="min-h-12 rounded-full border border-white/15 text-base font-bold text-zinc-200 hover:border-white/40">Start new</button>
      </div>
    </div>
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
  saved,
  onResume,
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
  saved: ResumedDraft | null;
  onResume: () => void;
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
        <p className="text-[15px] font-bold leading-6 text-zinc-300">
          {party ? '📱 Draft with friends on one phone.' : '🤖 Draft against the computer.'} 🏆 Most first-week sales wins.
        </p>
      </header>

      {saved && <ResumeCard saved={saved} onResume={onResume} />}

      {/* The day comes from the phone. Its place is kept until then, so nothing jumps under a thumb. */}
      {!today && <div aria-hidden="true" className="h-[5.25rem] rounded-2xl bg-white/[0.04]" />}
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
              {todaysBest ? `Your best today: ${units(todaysBest)}` : 'Same songs for everyone'}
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
              <span className="min-w-0 text-[15px] font-black leading-tight text-white">{catalog.name}</span>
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
          <p className="text-xs text-zinc-400">🐍 Snake order: last to pick in a round picks first next round.</p>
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

      <details className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
        <summary className="cursor-pointer text-sm font-bold text-zinc-300">How it works</summary>
        <ul className="mt-3 grid grid-cols-2 gap-2 text-[13px] font-bold leading-5 text-zinc-200">
          {[
            ['🎬', '7 rounds, Intro to Outro'],
            SONG_CLIPS ? ['🎧', `Know it by ear? Grab it for $${EAR_PRICE}`] : ['🔀', `Bad hand? New songs for $${RESHUFFLE_FEE}`],
            ['🃏', `${HAND_SIZE} songs a round`],
            ['💵', 'Hits cost more ($1 to $5)'],
            party ? ['🔄', 'Pass the phone each pick'] : ['⭐', 'Pick a lead single, drop it'],
          ].map(([icon, text]) => (
            <li key={text} className="flex items-center gap-2 rounded-2xl bg-white/[0.04] px-3 py-2.5">
              <span className="text-xl" aria-hidden="true">{icon}</span> {text}
            </li>
          ))}
        </ul>
        <div className="mt-2">
          <PromoTip />
        </div>
      </details>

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

/** The draft you left, one tap away. */
function ResumeCard({ saved, onResume }: { saved: ResumedDraft; onResume: () => void }) {
  const catalog = saved.kind === 'party' ? saved.party.catalog : saved.match.catalog;
  const round = saved.kind === 'party' ? saved.party.round : saved.match.round;
  const picks = saved.kind === 'party' ? saved.party.moves.map((entry) => entry.pick) : saved.match.player;
  const versus = saved.kind === 'party' ? saved.party.players.map((player) => player.name).join(', ') : `vs ${saved.match.cpu.name}`;
  return (
    <button
      type="button"
      onClick={onResume}
      className="flex min-h-16 flex-col gap-2 rounded-2xl border border-emerald-300/40 bg-emerald-300/[0.08] px-3 py-3 text-left transition hover:border-emerald-300/70 active:scale-[0.99]"
    >
      <span className="flex items-center gap-3">
        <span className="min-w-0 flex-1">
          <span className="block text-[11px] font-bold uppercase tracking-wide text-emerald-300">Your draft · {Math.min(round + 1, ARTIST_ROLES.length)}/{ARTIST_ROLES.length}</span>
          <span className="block truncate text-[17px] font-black text-white">{catalog.name}</span>
          <span className="block truncate text-xs text-zinc-400">{versus}</span>
        </span>
        <span className="flex-shrink-0 rounded-full bg-emerald-300 px-3 py-2 text-sm font-black text-black">Continue</span>
      </span>
      {picks.length > 0 && (
        <span className="flex gap-1">
          {picks.slice(-8).map((pick) => (
            <SongCover key={pick.song.id} song={pick.song} className="h-8 w-8 rounded-md" />
          ))}
        </span>
      )}
    </button>
  );
}

function ChallengeIntro({ challenge, saved, onResume, onStart, onDecline }: { challenge: ResolvedArtistChallenge; saved: ResumedDraft | null; onResume: () => void; onStart: () => void; onDecline: () => void }) {
  const market = challenge.rescored.market;
  return (
    <section aria-labelledby="challenge-title" className="flex flex-col gap-5">
      {saved && <ResumeCard saved={saved} onResume={onResume} />}
      <header className="flex flex-col gap-2">
        <p className="text-xs font-bold uppercase tracking-widest text-rose-300">Challenge</p>
        <h1 id="challenge-title" className="text-3xl font-black leading-tight text-white">
          {challenge.rivalName} sold {units(challenge.units)} with a {challenge.catalog.name} album.
        </h1>
        <p className="text-[15px] font-bold leading-6 text-zinc-300">🎯 Same artist, same ${ARTIST_BUDGET}. Their 7 songs are off the board. Outsell them.</p>
        {!challenge.claimMatches && (
          <p className="text-xs text-zinc-400">Their album was rescored on this device for this version of the game.</p>
        )}
      </header>
      <p className="rounded-2xl border border-amber-300/20 bg-amber-300/[0.06] px-4 py-3 text-sm text-amber-100">
        {marketIcon(market.id)} <strong>{market.name}.</strong> {market.description}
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

function PlayButton({ song, snippet, small = false }: { song: ArtistSong; snippet: ReturnType<typeof useSnippet>; small?: boolean }) {
  const status: SnippetStatus = snippet.current.id === song.id ? snippet.current.status : 'idle';
  const label =
    status === 'playing' ? `Stop ${song.title}` : status === 'none' ? `No preview for ${song.title}` : `Play a preview of ${song.title}`;
  return (
    <button
      type="button"
      aria-label={label}
      title={status === 'none' ? 'No preview found' : undefined}
      onClick={() => snippet.toggle(song.id, song.title, song.artist, [albumQuery(song).owner, ...song.features])}
      className={`flex flex-shrink-0 items-center justify-center rounded-full border text-white backdrop-blur transition ${
        small ? 'h-10 w-10' : 'h-11 w-11'
      } ${status === 'playing' ? 'border-rose-300 bg-rose-500/80' : small ? 'border-white/20 bg-black/55 hover:bg-black/75' : 'border-white/10 bg-white/[0.05] hover:bg-white/10'}`}
    >
      {status === 'loading' ? (
        <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
      ) : status === 'playing' ? (
        <Pause className="h-4 w-4" aria-hidden="true" />
      ) : status === 'none' ? (
        <VolumeX className="h-4 w-4 text-zinc-400" aria-hidden="true" />
      ) : (
        <Play className="h-4 w-4" aria-hidden="true" />
      )}
    </button>
  );
}

/** Where to hear a song when the game plays no clips: its search page on Apple Music. */
function HearLink({ song }: { song: ArtistSong }) {
  return (
    <a
      href={getAppleMusicUrl(song)}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Hear ${song.title} on Apple Music`}
      className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-white/10 bg-white/[0.05] text-white transition hover:bg-white/10"
    >
      <ExternalLink className="h-4 w-4" aria-hidden="true" />
    </a>
  );
}

/** One song in the hand: tap the card to pick it. With clips on, the round button on the cover plays it. */
function SongCard({
  song,
  reason,
  affordable,
  disabled,
  onPick,
  snippet,
  rides,
  heard = false,
  fee = 0,
}: {
  song: ArtistSong;
  /** Why it's suggested, for the songs recommended for this slot. */
  reason?: string;
  affordable: boolean;
  disabled: boolean;
  onPick: () => void;
  snippet: ReturnType<typeof useSnippet>;
  rides: boolean;
  /** It opened this round with its name hidden. */
  heard?: boolean;
  /** Added cost of taking it this way (the Wildcard). */
  fee?: number;
}) {
  const price = songPrice(song);
  const ready = affordable && !disabled;
  return (
    <li className="relative scroll-mt-40">
      <button
        type="button"
        disabled={!affordable || disabled}
        onClick={onPick}
        aria-label={
          affordable
            ? `Pick ${song.title} for $${price + fee}${fee ? `, including the $${fee} Wildcard` : ''}${reason ? `. ${reason}` : ''}`
            : `${song.title} costs $${price}, more than you can spend this round`
        }
        className={`flex h-full w-full flex-col rounded-2xl border p-1.5 text-left transition ${
          reason ? 'border-amber-300/60 bg-amber-300/[0.08]' : 'border-white/[0.08] bg-white/[0.03]'
        } ${ready ? 'hover:border-white/50 active:scale-[0.96]' : ''} ${affordable ? '' : 'opacity-40'} disabled:cursor-not-allowed`}
      >
        <span className="relative block">
          <SongCover song={song} className="aspect-square w-full rounded-xl" />
          <span
            className={`absolute bottom-1 right-1 rounded-full px-2 py-0.5 text-sm font-black tabular-nums shadow ${
              affordable ? 'bg-white text-black' : 'bg-black/70 text-zinc-300'
            }`}
          >
            ${price + fee}
          </span>
          {rides && (
            <span className="absolute bottom-1 left-1 rounded-full bg-black/60 px-1.5 py-0.5 text-xs" title="Hot this week">
              🔥
            </span>
          )}
        </span>
        <span className="mt-1.5 line-clamp-2 break-words px-0.5 text-[13px] font-black leading-tight text-white">{song.title}</span>
        {heard ? (
          <span className="mt-auto truncate px-0.5 pt-1 text-[11px] font-bold text-rose-200">👂 You heard it</span>
        ) : reason ? (
          <span className="mt-auto truncate px-0.5 pt-1 text-[11px] font-bold text-amber-200">{shortReason(reason)}</span>
        ) : song.isSingle ? (
          <span className="mt-auto truncate px-0.5 pt-1 text-[11px] font-bold text-zinc-400">📀 Single</span>
        ) : null}
      </button>
      {SONG_CLIPS && (
        <span className="absolute right-2.5 top-2.5">
          <PlayButton song={song} snippet={snippet} small />
        </span>
      )}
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

/** Seven slots per album, under one row of slot pictures: filled, the one up now, and still open. */
function DraftStrip({ rows, round }: { rows: AlbumRow[]; round: number }) {
  return (
    <div className="mt-2 flex flex-col gap-1">
      <div className="flex items-center gap-2" aria-hidden="true">
        <span className="w-16 flex-shrink-0" />
        <div className="grid flex-1 grid-cols-7 gap-1 text-center text-sm leading-none">
          {ARTIST_ROLES.map((role, index) => (
            <span key={role.id} className={index === round ? '' : index < round ? 'opacity-60' : 'opacity-30'}>
              {ROLE_ICON[role.id]}
            </span>
          ))}
        </div>
      </div>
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
  sound,
  deck,
  onHeard,
  toBeat,
  party,
  onHome,
}: {
  match: ArtistMatch;
  onPick: (songId: string, options?: PickOptions) => void;
  onReshuffle: () => void;
  snippet: ReturnType<typeof useSnippet>;
  sound: ReturnType<typeof useSound>;
  deck: SongDeck;
  /** The mystery song has gone by: show the hand. */
  onHeard: () => void;
  toBeat: { name: string; units: number } | null;
  /** Pass the phone: whose turn it is and everyone's albums. */
  party?: PartyMatch;
  /** Back to the artist list. The draft is kept. */
  onHome: () => void;
}) {
  const rows = albumRows(match, party);
  const turnName = party ? party.players[currentPlayer(party)]?.name : null;
  const soundOn = sound.enabled;
  /** A round can open by ear: clips are on in this build, and so is the sound. */
  const canHear = SONG_CLIPS && soundOn;
  const [busy, setBusy] = useState(true);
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
  const reshuffleShut = reshuffleBlock(match) === 'songs' ? `No new songs for ${role.name}` : 'Not enough $';
  const wildcardOpen = canUseWildcard(match);
  const wildcardGone = wildcardUsed(match.player);

  useEffect(() => {
    timer.current = setTimeout(() => setBusy(false), SETTLE_MS);
    return () => {
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  // The tapped card is gone after a pick, so move focus to the new slot's name.
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const firstRound = useRef(match.round);
  useEffect(() => {
    if (match.round !== firstRound.current) headingRef.current?.focus({ preventScroll: true });
  }, [match.round]);

  const pick = (song: ArtistSong, options: PickOptions = {}) => {
    if (busy) return;
    snippet.stop();
    playDraftLockSound(soundOn);
    setBusy(true);
    setWildOpen(false);
    setQuery('');
    setLastPick({ role: role.id, song, ...(options.wildcard ? { wildcard: true } : {}), ...(options.byEar ? { byEar: true } : {}) });
    onPick(song.id, options);
    sectionRef.current?.scrollIntoView({ block: 'start', behavior: prefersReducedMotion() ? 'auto' : 'smooth' });
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setBusy(false), RIVAL_BEAT_MS);
  };

  const redeal = () => {
    if (busy || !reshuffleOpen) return;
    snippet.stop();
    setWildOpen(false);
    onReshuffle();
    // A double tap mustn't pay for two hands.
    setBusy(true);
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => setBusy(false), SETTLE_MS);
  };

  const fit = lastPick ? fitWords(lastPick.song, lastPick.role) : null;
  const tookLine =
    match.rivalJustTook.length > 0
      ? `${match.cpu.name} ${match.rivalJustTook.map(rivalMove).join(', then ')}.`
      : '';
  // With clips or the sound off there is nothing to hear, so the hand shows at once and stays.
  const mystery = earSong(match);
  const listening = mystery !== null && canHear;
  const skipEar = mystery !== null && !canHear;
  useEffect(() => {
    if (skipEar) onHeard();
  }, [skipEar, onHeard]);
  /** The song that just played comes first in the hand, with its name. One with no clip never played, so it isn't marked. */
  const opener = !listening && match.reshuffles === 0 && canHear ? mysterySong(match) : null;
  const justHeard = opener && wasPlayed(opener.id) ? opener : null;
  const shown = [...recs.map((rec) => ({ song: rec.song, reason: rec.label as string | undefined })), ...rest.map((song) => ({ song, reason: undefined as string | undefined }))];
  const handSongs = justHeard ? [...shown.filter((entry) => entry.song === justHeard), ...shown.filter((entry) => entry.song !== justHeard)] : shown;

  return (
    <section ref={sectionRef} aria-labelledby="round-title" className="flex scroll-mt-2 flex-col gap-3">
      <header className="sticky top-0 z-10 -mx-4 border-b border-white/[0.06] bg-[#08080c]/95 px-4 py-3 backdrop-blur sm:-mx-6 sm:px-6">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onHome}
            aria-label="Home. Your draft is kept"
            className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-white/10 text-lg hover:border-white/30"
          >
            <span aria-hidden="true">🏠</span>
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-xs font-bold text-zinc-400">
              {turnName ? <span className="text-white">{turnName}&apos;s pick · </span> : null}
              {match.catalog.name} · {match.round + 1}/{ARTIST_ROLES.length}
            </p>
            <h1 id="round-title" ref={headingRef} tabIndex={-1} className="truncate text-2xl font-black leading-tight text-white outline-none">
              <span aria-hidden="true">{ROLE_ICON[role.id]}</span> {role.name}
            </h1>
          </div>
          <SoundButton sound={sound} />
          <div className="flex-shrink-0 text-right">
            <p className={`text-2xl font-black leading-tight tabular-nums ${tight ? 'text-amber-300' : 'text-white'}`}>${money}</p>
            <p className="text-[11px] font-bold text-zinc-400">Max ${cap} now</p>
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
          <span aria-hidden="true">{marketIcon(match.market.id)} </span>
          {match.market.name}
          <span className="text-zinc-400"> · 🎵 {match.available.length} songs left</span>
          {toBeat ? <span className="text-rose-300"> · {toBeat.name}: {units(toBeat.units)} to beat</span> : null}
        </p>
      </header>

      {match.round === 0 && match.reshuffles === 0 && !listening && (
        <div className="flex flex-col gap-1.5">
          <p className="text-center text-lg font-black text-white">👆 Tap a song to draft it</p>
          <p className="rounded-xl border border-amber-300/20 bg-amber-300/[0.06] px-3 py-2 text-center text-xs font-bold text-amber-100">
            {marketIcon(match.market.id)} {match.market.description} 🔥 = sells more
          </p>
        </div>
      )}

      <div aria-live="polite" className="flex flex-col gap-1.5">
        {lastPick && fit && (
          <p key={`mine-${lastPick.song.id}`} className="flex animate-fade-in items-center gap-2 rounded-xl bg-white/[0.04] px-2 py-1.5 text-sm text-zinc-200">
            <SongCover song={lastPick.song} className="h-8 w-8 rounded-md" />
            <span className="min-w-0 flex-1 truncate">
              <span className="sr-only">You took </span>
              <strong className="text-white">{lastPick.song.title}</strong>
              {lastPick.wildcard ? ' ✨' : lastPick.byEar ? ' 👂' : ''}
            </span>
            <span className={`flex-shrink-0 font-bold ${fit.tone}`}>{fit.text}</span>
          </p>
        )}
        {busy && tookLine ? (
          <p className="flex items-center gap-2 rounded-xl bg-white/[0.04] px-3 py-2 text-sm text-zinc-400">
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> {match.cpu.name} is picking…
          </p>
        ) : (
          tookLine && (
            <div key={tookLine} className="flex animate-fade-in items-center gap-2 rounded-xl border border-white/10 bg-white/[0.04] px-2 py-1.5 text-sm text-zinc-300">
              <span className="sr-only">{tookLine}</span>
              <span aria-hidden="true" className="flex-shrink-0 pl-1">🤖</span>
              <ul aria-hidden="true" className="flex min-w-0 flex-1 flex-col gap-1">
                {match.rivalJustTook.map((taken) => (
                  <li key={taken.song.id} className="flex min-w-0 items-center gap-2">
                    <SongCover song={taken.song} className="h-7 w-7 rounded-md" />
                    <span className="min-w-0 flex-1 truncate text-zinc-200">
                      {taken.reshuffles ? '🔀 ' : ''}
                      {taken.wildcard ? '✨ ' : taken.byEar ? '👂 ' : ''}
                      {taken.song.title}
                    </span>
                    <span className="flex-shrink-0 text-xs font-bold text-zinc-400">
                      {ROLE_ICON[taken.role]} ${paidFor(taken)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )
        )}
      </div>

      {listening && (
        <EarRound
          key={mystery.id}
          song={mystery}
          role={role.id}
          deck={deck}
          soundOn={soundOn}
          disabled={busy}
          onGrab={() => pick(mystery, { byEar: true })}
          onPass={onHeard}
        />
      )}

      {!listening && <>
      <div>
        <h2 className="sr-only">
          Your hand: {HAND_SIZE} songs, {recs.length} suggested for this slot
          {match.reshuffles > 0 ? `, reshuffled ${match.reshuffles === 1 ? 'once' : `${match.reshuffles} times`}` : ''}
        </h2>
        <ul key={match.hand.join(',')} className="grid animate-fade-in grid-cols-3 gap-2 sm:grid-cols-4">
          {handSongs.map(({ song, reason }) => (
            <SongCard
              key={song.id}
              song={song}
              reason={reason}
              affordable={canAfford(match, song)}
              disabled={busy}
              onPick={() => pick(song)}
              snippet={snippet}
              rides={ridesMarket(match.market, match.catalog, song)}
              heard={song === justHeard}
            />
          ))}
        </ul>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <button
          type="button"
          onClick={redeal}
          disabled={busy || !reshuffleOpen}
          aria-label={reshuffleOpen ? `Reshuffle: deal ${HAND_SIZE} new songs for $${RESHUFFLE_FEE}` : `New hand: ${reshuffleShut}`}
          className="flex min-h-12 flex-col items-center justify-center rounded-2xl border border-white/15 px-3 py-2 text-sm font-black text-white transition hover:border-white/40 active:scale-95 disabled:cursor-not-allowed disabled:opacity-40"
        >
          <span className="flex items-center gap-1.5">
            <Shuffle className="h-4 w-4" aria-hidden="true" /> New hand · ${RESHUFFLE_FEE}
          </span>
          <span className="text-[11px] font-bold text-zinc-400">{reshuffleOpen ? `${HAND_SIZE} new songs` : reshuffleShut}</span>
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
          <span className="text-[11px] font-bold text-zinc-400">{wildcardGone ? 'Used' : wildcardOpen ? 'Any song · once' : 'Not enough $'}</span>
        </button>
      </div>

      {wildOpen && wildcardOpen && (
        <div className="animate-fade-in rounded-2xl border border-amber-300/30 bg-amber-300/[0.04] p-3">
          <label htmlFor="wildcard-search" className="text-sm font-bold text-amber-100">
            ✨ Any {match.catalog.name} song left · ${WILDCARD_FEE} + its price · once
          </label>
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
            <ul className="mt-3 grid grid-cols-3 gap-2 sm:grid-cols-4">
              {wildMatches.map((song) => (
                <SongCard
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
      </>}

      {!listening && <AlbumSoFar rows={rows} />}
    </section>
  );
}

/** "took Stronger (Banger, $4)", "reshuffled, then took ...", or "played a Wildcard on ...". */
function rivalMove(pick: ArtistPick): string {
  const what = `${pick.song.title} (${roleById(pick.role).name}, $${paidFor(pick)})`;
  const redeal = pick.reshuffles ? `reshuffled for $${pick.reshuffles * RESHUFFLE_FEE}, then ` : '';
  if (pick.byEar) return `grabbed ${what} by ear`;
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
            <th className={`${many ? 'w-8' : 'w-28'} pb-1 font-bold`}>Slot</th>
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
              <td className="truncate py-0.5 pr-1 text-zinc-400">
                <span aria-hidden="true">{ROLE_ICON[role.id]} </span>
                <span className={many ? 'sr-only' : ''}>{role.name}</span>
              </td>
              {rows.map((row) => {
                const pick = row.picks.find((entry) => entry.role === role.id);
                return (
                  <td key={row.label} className={`truncate py-0.5 pr-2 ${pick ? (row.current ? 'text-white' : 'text-zinc-300') : 'text-zinc-500'}`}>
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
  const settled = useSettled();
  useEffect(() => {
    playDraftCompleteFanfare(soundOn);
    // Only when the screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  return (
    <section aria-labelledby="lead-title" className="flex flex-col gap-3">
      <header>
        <h1 id="lead-title" className="text-2xl font-black text-white">
          ⭐ Pick your lead single
        </h1>
        <p className="mt-1 text-sm font-bold text-zinc-400">
          Best bet: a known hit you drafted as {ROLE_ICON.lead} Lead single.{left > 0 ? ` 📣 $${left} left goes to promo.` : ''}
        </p>
      </header>
      <fieldset className="min-w-0">
        <legend className="sr-only">Lead single</legend>
        <ul className="flex flex-col gap-2">
          {match.player.map((pick) => {
            const checked = match.leadSingleId === pick.song.id;
            return (
              <li key={pick.song.id} className="flex items-center gap-2">
                <label
                  className={`flex min-h-16 min-w-0 flex-1 cursor-pointer items-center gap-3 rounded-2xl border p-2 focus-within:ring-2 focus-within:ring-white ${
                    checked ? 'border-rose-400/70 bg-rose-400/10' : 'border-white/[0.08] bg-white/[0.02]'
                  }`}
                >
                  <input
                    type="radio"
                    name="lead-single"
                    checked={checked}
                    onChange={() => setMatch(chooseLeadSingle(match, pick.song.id))}
                    aria-label={`${pick.song.title}, drafted as ${roleById(pick.role).name}${pick.song.isSingle ? ', was a single' : ''}`}
                    className="sr-only"
                  />
                  <SongCover song={pick.song} className="h-12 w-12 rounded-lg" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-[15px] font-bold text-white">{pick.song.title}</span>
                    <span className="block text-xs font-bold text-zinc-400">
                      {ROLE_ICON[pick.role]} {roleById(pick.role).name}
                      {pick.song.isSingle ? ' · 📀 Single' : ''}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`flex h-6 w-6 flex-shrink-0 items-center justify-center rounded-full border-2 text-xs ${
                      checked ? 'border-rose-400 bg-rose-400 text-black' : 'border-white/25'
                    }`}
                  >
                    {checked ? '⭐' : ''}
                  </span>
                </label>
                {SONG_CLIPS ? <PlayButton song={pick.song} snippet={snippet} /> : <HearLink song={pick.song} />}
              </li>
            );
          })}
        </ul>
      </fieldset>
      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-white/[0.06] bg-[#08080c]/95 px-4 pt-3 backdrop-blur">
        <button
          type="button"
          onClick={onDrop}
          disabled={!match.leadSingleId || !settled}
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
        <h3 className="text-sm font-bold text-zinc-300">{title}</h3>
        <p className="text-lg font-black tabular-nums text-white">{units(total)}</p>
      </div>
      <ol className="mt-2 grid grid-cols-7 gap-1" aria-label="Tracklist">
        {picks.map((pick) => (
          <li key={pick.song.id} className="flex flex-col items-center gap-0.5" title={`${roleById(pick.role).name}: ${pick.song.title}`}>
            <SongCover song={pick.song} className="aspect-square w-full rounded-md" />
            <span className="text-xs leading-none" aria-hidden="true">
              {ROLE_ICON[pick.role]}
            </span>
            <span className="sr-only">
              {roleById(pick.role).name}: {pick.song.title}
            </span>
          </li>
        ))}
      </ol>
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
    </div>
  );
}

/** Your album as seven covers, each with its slot picture; the lead single gets a star. */
function AlbumCovers({ picks, leadSingleId, label }: { picks: ArtistPick[]; leadSingleId: string | null; label: string }) {
  return (
    <ol className="grid grid-cols-7 gap-1.5" aria-label={label}>
      {picks.map((pick) => (
        <li key={pick.song.id} className="flex flex-col items-center gap-1">
          <span className="relative block w-full">
            <SongCover song={pick.song} className={`aspect-square w-full rounded-lg ${pick.song.id === leadSingleId ? 'ring-2 ring-amber-300' : ''}`} />
            {pick.song.id === leadSingleId && (
              <span className="absolute -right-1 -top-1 text-xs" aria-hidden="true">
                ⭐
              </span>
            )}
          </span>
          <span className="text-sm leading-none" aria-hidden="true">
            {ROLE_ICON[pick.role]}
          </span>
          <span className="sr-only">
            {roleById(pick.role).name}: {pick.song.title}
            {pick.song.id === leadSingleId ? ' (lead single)' : ''}
          </span>
        </li>
      ))}
    </ol>
  );
}

/** Each album's covers and sales receipt, folded away so the results screen stays short. */
function Receipts({ children }: { children: ReactNode }) {
  return (
    <details className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
      <summary className="cursor-pointer text-sm font-bold text-zinc-300">🧾 Tracklists and how each album added up</summary>
      <div className="mt-3 flex flex-col gap-2">{children}</div>
    </details>
  );
}

/** Seconds the whole week takes on the screen. */
const WEEK_MS = 5600;

/** Runs the first week day by day: 0 is release night, 7 is the end of Thursday. finish() jumps to the end. */
function useReleaseWeek(): { moment: number; finish: () => void } {
  const length = WEEK_DAYS.length;
  const [moment, setMoment] = useState(() => (prefersReducedMotion() ? length : 0));
  const over = useRef(false);
  const finish = useCallback(() => {
    over.current = true;
    setMoment(length);
  }, [length]);
  useEffect(() => {
    if (prefersReducedMotion()) return;
    // Start from the first frame's own clock. A frame time can be a little earlier than
    // performance.now(), which made the first frame count below zero.
    let startedAt: number | null = null;
    let frame = 0;
    const step = (now: number) => {
      if (over.current) return;
      startedAt ??= now;
      const at = Math.max(0, Math.min(length, ((now - startedAt) / WEEK_MS) * length));
      setMoment(at);
      if (at < length) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [length]);
  return { moment, finish };
}

interface WeekEntry {
  key: number;
  name: string;
  tone: string;
  /** Sales so far at the end of each day. */
  days: number[];
  note?: string;
  picks: ArtistPick[];
}

/** The albums' first week as a race, Friday to Thursday. Hits jump out first, and good albums come back. */
function ReleaseWeek({ entries, moment, onSkip }: { entries: WeekEntry[]; moment: number; onSkip: () => void }) {
  const landed = moment >= WEEK_DAYS.length;
  const day = Math.min(WEEK_DAYS.length - 1, Math.floor(moment));
  const sold = entries.map((entry) => salesAt(entry.days, moment));
  const top = Math.max(1, ...entries.map((entry) => entry.days[entry.days.length - 1]));
  const best = Math.max(...sold);
  const ahead = moment > 0 ? sold.indexOf(best) : -1;
  // Who led at the end of each day that is over, so a change at the top gets its moment.
  const before = day > 0 ? leaderOn(entries.map((entry) => entry.days), day - 1) : null;
  const changed = !landed && before !== null && ahead !== before;
  const hits = day < 3;
  return (
    <div className="flex flex-col gap-4 rounded-3xl border border-white/[0.08] bg-white/[0.03] p-4">
      <ol className="grid grid-cols-7 gap-1" aria-hidden="true">
        {WEEK_DAYS.map((name, index) => (
          <li key={name} className={`rounded-lg py-1.5 text-center text-xs font-black transition-colors ${landed || index < day ? 'bg-white/15 text-zinc-200' : index === day ? 'bg-white text-black' : 'bg-white/[0.05] text-zinc-400'}`}>
            {name}
          </li>
        ))}
      </ol>
      {entries.map((entry, index) => (
        <div key={entry.key} className="flex flex-col gap-1">
          <div className="flex items-baseline justify-between gap-3">
            <span className="min-w-0 truncate text-base font-black text-zinc-200">
              {index === ahead && <span aria-hidden="true">👑 </span>}
              {entry.name}
            </span>
            <span className="text-3xl font-black tabular-nums text-white">{units(sold[index])}</span>
          </div>
          <div className="h-5 overflow-hidden rounded-full bg-white/10">
            <div className={`h-full rounded-full ${entry.tone}`} style={{ width: `${(sold[index] / top) * 100}%` }} />
          </div>
          {entry.note && <p className="truncate text-[11px] text-zinc-400">{entry.note}</p>}
          <ul aria-hidden="true" className="mt-1 grid grid-cols-7 gap-1">
            {entry.picks.map((pick) => <li key={pick.song.id}><SongCover song={pick.song} className="aspect-square w-full rounded-md" /></li>)}
          </ul>
        </div>
      ))}
      {!landed && (
        <div className="flex items-center justify-between gap-2">
          <p className="text-base font-black text-amber-200">{changed ? '🔄 New leader!' : hits ? '🎤 Hits sell first' : '🧩 Good albums grow'}</p>
          <button type="button" onClick={onSkip} className="min-h-11 rounded-full px-4 text-sm font-bold text-zinc-300">Skip</button>
        </div>
      )}
    </div>
  );
}

/** The meme-style card: a big caption, one roast and the covers. */
function VerdictCard({
  verdict,
  picks,
  leadSingleId,
  landed,
  owner = null,
  onSave,
  saveState,
}: {
  verdict: AlbumVerdict;
  picks: ArtistPick[];
  leadSingleId: string | null;
  landed: boolean;
  /** Whose album, when it isn't the player's own. */
  owner?: string | null;
  /** Null while the picture is being drawn. */
  onSave: (() => void) | null;
  saveState: 'idle' | 'saved' | 'failed';
}) {
  return (
    <div
      className={`flex flex-col items-center gap-2 rounded-3xl border border-amber-300/30 bg-gradient-to-b from-amber-300/[0.12] to-rose-500/[0.06] p-4 text-center transition-opacity duration-300 ${
        landed ? 'opacity-100' : 'opacity-0'
      }`}
    >
      <p className="text-5xl leading-none" aria-hidden="true">
        {verdict.emoji}
      </p>
      <p className="text-3xl font-black uppercase leading-tight tracking-tight text-white">{verdict.caption}</p>
      <p className="text-sm font-bold text-amber-200">{verdict.roast}</p>
      <div className="mt-1 w-full">
        <AlbumCovers picks={picks} leadSingleId={leadSingleId} label={owner ? `${owner}'s tracklist` : 'Your tracklist'} />
      </div>
      <button
        type="button"
        onClick={onSave ?? undefined}
        disabled={!onSave}
        className="mt-1 flex min-h-11 items-center justify-center gap-2 rounded-full bg-white px-5 text-sm font-black text-black transition hover:bg-zinc-200 active:scale-95 disabled:bg-white/20 disabled:text-zinc-400"
      >
        <span aria-hidden="true">📸</span> {saveState === 'saved' ? 'Saved' : 'Save image'}
      </button>
      {saveState === 'failed' && (
        <p role="status" className="text-xs text-zinc-400">
          Couldn&apos;t save here. Take a screenshot instead.
        </p>
      )}
    </div>
  );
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
  const [name, setName] = useState(loadName);
  const [image, setImage] = useState<Blob | null>(null);
  const [shareState, setShareState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const { moment, finish } = useReleaseWeek();
  const landed = moment >= WEEK_DAYS.length;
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
  const verdict = useMemo(() => shareVerdict(shareInput), [shareInput]);
  const [saveState, setSaveState] = useState<'idle' | 'saved' | 'failed'>('idle');

  // A short wait so typing a name doesn't redraw the image on every key.
  // Drawing holds the phone up, so it waits for the week to finish.
  useEffect(() => {
    if (!landed) return;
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
  }, [shareInput, landed]);

  const saveImage = async () => {
    if (!image) return;
    const outcome = await saveArtistImage(image, artistShareFileName(match.catalog.name));
    setSaveState(outcome === 'saved' ? 'saved' : outcome === 'failed' ? 'failed' : 'idle');
  };

  const share = async () => {
    const outcome = await shareArtistResult(formatArtistShareText(shareInput), image, artistShareFileName(match.catalog.name));
    if (outcome === 'shared' || outcome === 'copied') countPlay('challenge-sent');
    setShareState(outcome === 'copied' ? 'copied' : outcome === 'failed' ? 'failed' : 'idle');
  };

  const title = headline
    ? headline.title
    : result.tie
      ? `Dead heat with ${rivalName}`
      : result.playerWon
        ? `You beat ${rivalName} by ${units(Math.abs(result.margin))}`
        : `${rivalName} outsold you by ${units(Math.abs(result.margin))}`;

  const entries: WeekEntry[] = [
    { key: 0, name: 'You', tone: 'bg-rose-400', days: salesByDay(result.player.parts, result.player.units), picks: match.player },
    { key: 1, name: rivalName, tone: 'bg-zinc-400', days: salesByDay(result.rival.parts, result.rival.units), picks: match.rival },
  ];

  return (
    <section aria-labelledby="result-title" className="flex flex-col gap-4">
      <p className="text-center text-xs font-bold uppercase tracking-widest text-rose-300">
        {headline ? headline.versus : daily ? `Today's artist · ${dailyLabel(daily.key)} · ${match.catalog.name}` : `My ${match.catalog.name} album · week one`}
      </p>
      <ReleaseWeek entries={entries} moment={moment} onSkip={finish} />
      <header className={`flex flex-col items-center gap-2 py-1 text-center transition-opacity duration-300 ${landed ? 'opacity-100' : 'opacity-0'}`}>
        {result.playerWon && landed && <Trophy className="animate-fade-in h-9 w-9 text-amber-300" aria-hidden="true" />}
        <h1 id="result-title" className="text-3xl font-black text-white">
          {title}
        </h1>
        <p className="text-2xl" aria-label="How each song suited its slot">
          {artistSquares(match.player)}
        </p>
        <p className="text-xs font-bold text-zinc-400">
          ⭐ Album score {result.player.grade.toFixed(1)} vs {result.rival.grade.toFixed(1)}
        </p>
        {daily && (
          <p className="text-xs font-bold text-rose-200">
            🏅 Best today: {units(Math.max(daily.best, result.player.units))}
            {daily.streak > 1 ? ` · 🔥 ${daily.streak}-day streak` : ''}
          </p>
        )}
      </header>

      <VerdictCard verdict={verdict} picks={match.player} leadSingleId={match.leadSingleId} landed={landed} onSave={image ? saveImage : null} saveState={saveState} />

      <label className="flex flex-col gap-1 text-sm font-bold text-zinc-300">
        Your name (your friend sees it)
        <input
          value={name}
          maxLength={24}
          onChange={(event) => {
            setName(event.target.value);
            saveName(event.target.value);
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

      <ScoreBreakdown
        columns={[
          { name: 'You', tone: 'bg-rose-400', parts: result.player.parts, total: result.player.units },
          { name: rivalName, tone: 'bg-zinc-400', parts: result.rival.parts, total: result.rival.units },
        ]}
      />

      <Receipts>
        <Receipt title="Your album" picks={match.player} total={result.player.units} reasons={result.player.reasons} />
        <Receipt title={`${rivalName}'s album`} picks={match.rival} total={result.rival.units} reasons={result.rival.reasons} />
      </Receipts>
    </section>
  );
}

/** Before the draft: unspent money is not wasted. */
function PromoTip() {
  return (
    <p className="flex items-center gap-2 rounded-2xl border border-emerald-300/20 bg-emerald-300/[0.06] px-3 py-2.5 text-[13px] font-bold text-emerald-100">
      <span className="text-xl" aria-hidden="true">📣</span>
      <span>
        Money you don&apos;t spend becomes promo: about +{units(PROMO_UNITS_PER_DOLLAR)} sales per $1 (first ${PROMO_FULL_DOLLARS}).
      </span>
    </p>
  );
}

const BREAKDOWN_ROWS: { key: keyof ArtistScoreParts | 'hype'; label: string; icon: string; why: string }[] = [
  { key: 'songs', label: 'Hit songs', icon: '🎤', why: 'hit songs' },
  { key: 'fit', label: 'Slot fit', icon: '🧩', why: 'slot fit' },
  { key: 'promo', label: 'Promo', icon: '📣', why: 'promo' },
  { key: 'rest', label: 'Fans & luck', icon: '🎲', why: 'fans, the market and luck' },
  { key: 'hype', label: 'Hype card', icon: '🃏', why: 'the hype card' },
];

interface BreakdownColumn {
  name: string;
  /** Bar color, the same as this album's bar in the race above. */
  tone: string;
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

/** Where each album's sales came from, as bars side by side. */
function ScoreBreakdown({ columns }: { columns: BreakdownColumn[] }) {
  const sorted = [...columns].sort((a, b) => b.total - a.total);
  const rows = BREAKDOWN_ROWS.filter((row) => row.key !== 'hype' || sorted.some((column) => column.hype !== undefined));
  const why = breakdownWhy(sorted);
  return (
    <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
      <h2 className="text-sm font-bold text-zinc-300">Where the sales came from</h2>
      {why && <p className="mt-1 text-sm font-bold text-white">{why}</p>}
      <p className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-bold text-zinc-400" aria-hidden="true">
        {sorted.map((column) => (
          <span key={column.name} className="flex items-center gap-1">
            <span className={`h-2 w-2 rounded-full ${column.tone}`} />
            {column.name}
          </span>
        ))}
      </p>
      <ul className="mt-2 flex flex-col gap-2 text-xs tabular-nums">
        {rows.map((row) => {
          const values = sorted.map((column) => partValue(column, row.key));
          return (
            <li key={row.key} className="grid grid-cols-[34%_1fr] items-start gap-2">
              <span className="font-bold text-zinc-300">
                <span aria-hidden="true">{row.icon} </span>
                {row.label}
              </span>
              <span className="flex flex-col gap-0.5">
                {values.map((value, at) => (
                  <span key={sorted[at].name} className="flex items-center gap-1.5">
                    <span className="sr-only">{sorted[at].name}: </span>
                    <span aria-hidden="true" className="h-2.5 flex-1 overflow-hidden rounded-full bg-white/[0.06]">
                      <span className={`block h-full rounded-full ${sorted[at].tone}`} style={{ width: `${barWidth(value, values)}%` }} />
                    </span>
                    <span className={`w-11 flex-shrink-0 text-right ${value < 0 ? 'text-rose-300' : 'text-zinc-300'}`}>
                      {value > 0 && row.key === 'hype' ? '+' : ''}
                      {shortUnits(value)}
                    </span>
                  </span>
                ))}
              </span>
            </li>
          );
        })}
        <li className="grid grid-cols-[34%_1fr] items-center gap-2 border-t border-white/10 pt-1.5">
          <span className="font-bold text-zinc-300">Total</span>
          <span className="flex flex-wrap justify-end gap-x-3 font-black text-white">
            {sorted.map((column) => (
              <span key={column.name} className="flex items-center gap-1">
                <span aria-hidden="true" className={`h-2 w-2 rounded-full ${column.tone}`} />
                <span className="sr-only">{column.name}: </span>
                {shortUnits(column.total)}
              </span>
            ))}
          </span>
        </li>
      </ul>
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
  const settled = useSettled();
  return (
    <section aria-labelledby="handoff-title" className="flex flex-col gap-5">
      <div className="flex flex-col items-center gap-3 pt-6 text-center">
        <span className={`flex h-16 w-16 items-center justify-center rounded-2xl text-black ${SEAT_TONES[seat]}`}>
          <Smartphone className="h-8 w-8" aria-hidden="true" />
        </span>
        <p className="text-xs font-bold uppercase tracking-widest text-zinc-400">
          {party.catalog.name} · {party.round + 1}/{ARTIST_ROLES.length} · {ROLE_ICON[role.id]} {role.name}
        </p>
        <h1 id="handoff-title" className="text-3xl font-black leading-tight text-white">
          {first ? `${name} picks first` : `Pass the phone to ${name}`}
        </h1>
        <p className="text-sm font-bold text-zinc-400">🙈 Everyone else, look away · 💵 ${money} left</p>
      </div>
      {moves.length > 0 && (
        <div className="rounded-2xl border border-white/[0.08] bg-white/[0.02] px-4 py-3">
          <h2 className="text-sm font-bold text-zinc-300">{party.players[seat]?.picks.length ? `Since ${name}'s last pick` : 'Picked so far'}</h2>
          <ul className="mt-2 flex flex-col gap-1.5 text-sm text-zinc-300">
            {moves.map((move, index) => (
              <li key={`${move.pick.song.id}-${index}`} className="flex min-w-0 items-center gap-2">
                <span className={`h-2.5 w-2.5 flex-shrink-0 rounded-full ${SEAT_TONES[move.player]}`} aria-hidden="true" />
                <SongCover song={move.pick.song} className="h-8 w-8 rounded-md" />
                <span className="sr-only">
                  {party.players[move.player]?.name} {rivalMove(move.pick)}
                </span>
                <span aria-hidden="true" className="min-w-0 flex-1 truncate">
                  <span className="font-bold text-white">{party.players[move.player]?.name}</span> · {move.pick.wildcard ? '✨ ' : move.pick.byEar ? '👂 ' : ''}
                  {move.pick.song.title}
                </span>
                <span aria-hidden="true" className="flex-shrink-0 text-xs font-bold text-zinc-400">
                  {ROLE_ICON[move.pick.role]} ${paidFor(move.pick)}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-white/[0.06] bg-[#08080c]/95 px-4 pt-3 backdrop-blur">
        <button
          type="button"
          onClick={onReady}
          disabled={!settled}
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
        <p className="mt-1 text-sm font-bold text-zinc-400">📱 Phone in the middle. 🃏 Everyone flips a hype card: a small boost or hit.</p>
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
                  <p className="flex items-center gap-3">
                    <span className="text-3xl" aria-hidden="true">
                      {hypeIcon(card.id)}
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block text-xs font-bold text-zinc-400">{player.name}</span>
                      <span className="block truncate text-[15px] font-black text-white" title={card.text}>
                        {card.name}
                      </span>
                    </span>
                    <span className={`text-xl font-black ${card.share > 0 ? 'text-emerald-300' : card.share < 0 ? 'text-rose-300' : 'text-zinc-300'}`}>
                      {hypeShareText(card)}
                    </span>
                  </p>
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
                    <span aria-hidden="true">🃏</span> Flip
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
  const { moment, finish } = useReleaseWeek();
  const landed = moment >= WEEK_DAYS.length;
  const cheered = useRef(false);
  // In seat order while the week runs, so the order doesn't give the winner away.
  const entries: WeekEntry[] = (landed ? standings : [...standings].sort((a, b) => a.player - b.player)).map((entry) => {
    const lead = party.players[entry.player]?.picks.find((pick) => pick.song.id === entry.result.leadSingleId);
    return {
      key: entry.player,
      name: landed ? `${entry.place}. ${entry.name}` : entry.name,
      tone: SEAT_TONES[entry.player],
      days: salesByDay(entry.result.parts, entry.result.units, entry.result.units - entry.beforeHype),
      note: `${hypeIcon(entry.hype.id)} ${entry.hype.name} ${hypeShareText(entry.hype)}${lead ? ` · ⭐ ${lead.song.title}` : ''}`,
      picks: party.players[entry.player]?.picks ?? [],
    };
  });
  const winners = standings.filter((entry) => entry.place === 1);
  const someoneWon = winners.length < standings.length;
  const second = standings.find((entry) => entry.place > 1);
  const margin = winners.length === 1 && second ? winners[0].result.units - second.result.units : 0;
  const nextFirst = party.players[party.players.length - 1]?.name;
  const winner = winners[0];
  const winnerPicks = party.players[winner.player].picks;
  const [image, setImage] = useState<Blob | null>(null);
  const [saveState, setSaveState] = useState<'idle' | 'saved' | 'failed'>('idle');
  const [shareState, setShareState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const fileName = artistShareFileName(party.catalog.name);
  const shareInput = useMemo(() => {
    const runnerUp = second ? { name: second.name, units: second.result.units } : null;
    const picks = party.players[winner.player].picks;
    return {
      artistName: party.catalog.name,
      picks,
      leadSingleId: winner.result.leadSingleId,
      units: winner.result.units,
      versus: runnerUp,
      owner: winner.name,
      verdict: albumVerdict({ units: winner.result.units, rivalUnits: runnerUp?.units ?? winner.result.units, picks, leadSingleId: winner.result.leadSingleId }),
    };
  }, [party, winner, second]);
  useEffect(() => {
    if (!landed) return;
    let cancelled = false;
    void renderArtistShareImage(shareInput)
      .then((blob) => {
        if (!cancelled) setImage(blob);
      })
      .catch(() => {});
    return () => {
      cancelled = true;
    };
    // The result is fixed once this screen opens.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [landed]);
  const saveImage = async () => {
    if (!image) return;
    const outcome = await saveArtistImage(image, fileName);
    setSaveState(outcome === 'cancelled' ? 'idle' : outcome);
  };
  const share = async () => {
    const text = formatPartyShareText({
      artistName: party.catalog.name,
      standings: standings.map((entry) => ({ name: entry.name, place: entry.place, units: entry.result.units })),
      url: `${siteBaseUrl()}/artist/`,
    });
    const outcome = await shareArtistResult(text, image, fileName);
    setShareState(outcome === 'copied' ? 'copied' : outcome === 'failed' ? 'failed' : 'idle');
  };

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
      <ReleaseWeek entries={entries} moment={moment} onSkip={finish} />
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

      <VerdictCard
        verdict={shareInput.verdict}
        picks={winnerPicks}
        leadSingleId={winner.result.leadSingleId}
        landed={landed}
        owner={winner.name}
        onSave={image ? saveImage : null}
        saveState={saveState}
      />
      <button
        type="button"
        onClick={share}
        className="flex min-h-14 w-full items-center justify-center gap-2 rounded-full bg-rose-500 px-8 py-4 text-lg font-black text-white transition hover:bg-rose-400 active:scale-[0.98]"
      >
        <Share2 className="h-5 w-5" aria-hidden="true" /> Share the results
      </button>
      {shareState !== 'idle' && (
        <p role="status" className="text-center text-xs text-zinc-400">
          {shareState === 'copied' ? 'Copied. Paste it in your group chat.' : "Couldn't share here. Take a screenshot instead."}
        </p>
      )}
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

      <ScoreBreakdown
        columns={standings.map((entry) => ({
          name: entry.name,
          tone: SEAT_TONES[entry.player],
          parts: entry.result.parts,
          hype: entry.result.units - entry.beforeHype,
          total: entry.result.units,
        }))}
      />

      <Receipts>
        {standings.map((entry) => (
          <Receipt
            key={entry.player}
            title={`${entry.name}'s album`}
            picks={party.players[entry.player]?.picks ?? []}
            total={entry.result.units}
            reasons={entry.result.reasons}
          />
        ))}
      </Receipts>
    </section>
  );
}
