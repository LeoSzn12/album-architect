'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { FIRST_WEEK_RECORDS } from '@/data/firstWeekRecords';
import { partyNames, PARTY_NAME_MAX } from '@/lib/artistMode/party';
import type { ArtistCatalog } from '@/lib/artistMode/types';
import { readChallenge, units, type Challenge } from '@/lib/biddingWar/challenge';
import { dailyNumber, dayOf, loadLog, outsellArtist, outsellSeed, streakOf, todayKey, type DailyLog } from '@/lib/biddingWar/daily';
import { knowsRules, learnedRules } from '@/lib/biddingWar/player';
import { finishAlone, startingMoney, type Level } from '@/lib/biddingWar/rival';
import { BUDGET, MAX_PLAYERS, MIN_PLAYERS, SPOTS, isOver, maxBid, startMatch, type Match } from '@/lib/biddingWar/rules';
import { countTry, loadBid, storeBid, type SavedBid } from '@/lib/biddingWar/savedBid';
import { countPlay } from '@/lib/playCounter';
import { SONG_CLIPS } from '@/lib/realMedia';
import { INKS } from '@/lib/sleeveArt';
import { Finale } from './Finale';
import { CPU, LEVELS, SEATS, cpuName, type Play } from './parts';
import { SongLot } from './SongLot';
import { useSongDeck } from './useSongDeck';

type Mode = SavedBid['mode'];

const newSeed = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;

export interface BiddingWarProps {
  catalogs: ArtistCatalog[];
  sound: { enabled: boolean; toggle: () => void };
  /** The other games, on the first screen. */
  menu?: ReactNode;
  /** One short line under the artists, for a build that has something to say. */
  note?: string;
  /** The artist whose page this is: their number comes first, then the rest. */
  artist?: string;
  /** The site's address for challenge links, or null where links can't open the game. */
  siteUrl: () => string | null;
}

/** Bidding war: name a song, grab it before they do, and outsell the artist's real best week. */
export function BiddingWar({ catalogs, sound, menu, note, artist, siteUrl }: BiddingWarProps) {
  const [mode, setMode] = useState<Mode>('computer');
  const [level, setLevel] = useState<Level>('easy');
  const [names, setNames] = useState<string[]>(['', '']);
  const [slow, setSlow] = useState(false);
  const [play, setPlay] = useState<Play | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [saved, setSaved] = useState<SavedBid | null>(null);
  const [landing, setLanding] = useState<ArtistCatalog | null>(() => catalogs.find((entry) => entry.id === artist) ?? null);
  const deck = useSongDeck(sound.enabled);
  const { stop, unlock, prepare } = deck;

  useEffect(() => {
    queueMicrotask(() => {
      setSaved(loadBid(catalogs));
      // The first game is an easy one. After that the choice is yours.
      if (knowsRules()) setLevel('normal');
    });
  }, [catalogs]);

  // The phone's Back button goes to the first screen instead of out of the game.
  const inHistory = useRef(false);
  const goHome = useCallback(() => {
    stop();
    setPlay(null);
    setChallenge(null);
    setLanding(null);
    setSaved(loadBid(catalogs));
    window.scrollTo({ top: 0 });
  }, [stop, catalogs]);
  useEffect(() => {
    const back = () => {
      if (!inHistory.current) return;
      inHistory.current = false;
      goHome();
    };
    window.addEventListener('popstate', back);
    return () => window.removeEventListener('popstate', back);
  }, [goHome]);
  const leave = () => {
    if (inHistory.current) window.history.back();
    else goHome();
  };

  // A friend's result comes in the link.
  useEffect(() => {
    const found = readChallenge(window.location.search, catalogs);
    if (!found) return;
    countPlay('challenge-opened');
    queueMicrotask(() => setChallenge(found));
  }, [catalogs]);

  /** Always called from a tap, which is what lets a phone play sound later. */
  const enter = (next: Play) => {
    stop();
    unlock();
    void prepare(next.match.drops.slice(next.match.sales.length, next.match.sales.length + 3));
    if (!inHistory.current) {
      // The friend's link leaves the address, so Back and a reload don't ask twice.
      try {
        window.history.replaceState(window.history.state, '', window.location.pathname);
        window.history.pushState(window.history.state, '', window.location.pathname);
        inHistory.current = true;
      } catch {
        // Some embedded pages have no address of their own. The Home button still works.
      }
    }
    setPlay(next);
    window.scrollTo({ top: 0 });
  };

  /** The rules show once. After a finished match, a tap on an artist goes straight to the first song. */
  const firstPhase = () => (knowsRules() ? 'song' as const : 'intro' as const);
  const start = (catalog: ArtistCatalog, seenRules = false) => {
    const vsCpu = mode === 'computer';
    countPlay('game-started');
    const match = startMatch(catalog, vsCpu ? ['You', cpuName(level)] : partyNames(names), newSeed(), vsCpu ? startingMoney(level) : []);
    enter({ match, mode, level, slow, toBeat: null, tries: 1, phase: seenRules ? 'song' : firstPhase() });
  };
  /** Everyone's daily is played at the same level, so the numbers compare. */
  const startDaily = (key: string) => {
    countPlay('game-started');
    const match = startMatch(outsellArtist(catalogs, key), ['You', cpuName('normal')], outsellSeed(key), startingMoney('normal'));
    enter({ match, mode: 'computer', level: 'normal', slow, toBeat: null, tries: countTry(match.seed), phase: firstPhase() });
  };
  const accept = (dared: Challenge) => {
    countPlay('game-started');
    countPlay('dare-started');
    const match = startMatch(dared.catalog, ['You', cpuName(dared.level)], dared.seed, startingMoney(dared.level), dared.golden);
    enter({ match, mode: 'computer', level: dared.level, slow, toBeat: dared, tries: countTry(dared.seed), phase: 'song' });
  };
  const resume = (game: SavedBid) => {
    setMode(game.mode);
    setLevel(game.level);
    enter({ ...game, phase: isOver(game.match) ? 'finale' : 'song' });
  };

  // Every sale is kept on this device, so a reload, a call or the Back button never loses a match.
  const keep = useCallback((match: Match) => setPlay((game) => {
    if (game) storeBid({ ...game, match });
    return game;
  }), []);
  const next = useCallback(
    (match: Match) => {
      void prepare(match.drops.slice(match.sales.length, match.sales.length + 3));
      setPlay((game) => {
        if (!game) return game;
        const alone = game.mode === 'computer' && maxBid(match.seats[0]) < 1 && !isOver(match);
        const now = alone ? finishAlone(match, CPU) : match;
        if (alone) storeBid({ ...game, match: now });
        return { ...game, match: now, phase: isOver(now) ? 'finale' : 'song' };
      });
      window.scrollTo({ top: 0 });
    },
    [prepare],
  );
  const forget = useCallback(() => {
    storeBid(null);
    learnedRules();
  }, []);
  const again = (finished: Play) => {
    const day = dayOf(finished.match.seed);
    if (finished.toBeat) accept(finished.toBeat);
    else if (day) startDaily(day);
    else start(catalogs.find((entry) => entry.id === finished.match.artist.id)!, true);
  };

  return (
    <main className="min-h-dvh overflow-x-clip touch-manipulation select-none bg-[#08080c] text-zinc-200 [&_button]:touch-manipulation">
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-3 px-3 pb-4 pt-3">
        <nav className="flex min-h-11 items-center justify-between">
          {play ? (
            <button type="button" onClick={leave} className="min-h-11 rounded-full border border-white/10 px-4 text-sm font-bold text-zinc-200">🏠 Home</button>
          ) : (
            <span className="text-sm font-black text-white">First Week</span>
          )}
          <span className="flex items-center gap-1">
            {play && <span className="text-sm font-black text-amber-300">🏆 {units(play.match.record.units)}</span>}
            <button type="button" onClick={sound.toggle} aria-pressed={sound.enabled} aria-label={sound.enabled ? 'Turn sound off' : 'Turn sound on'} className="flex h-11 w-11 items-center justify-center text-zinc-300">
              {sound.enabled ? <Volume2 className="h-5 w-5" aria-hidden="true" /> : <VolumeX className="h-5 w-5" aria-hidden="true" />}
            </button>
          </span>
        </nav>
        {!play && challenge && <Challenged challenge={challenge} onStart={() => accept(challenge)} onSkip={() => setChallenge(null)} />}
        {!play && !challenge && landing && <Intro catalog={landing} onGo={() => start(landing, true)} onSkip={() => setLanding(null)} />}
        {!play && !challenge && !landing && (
          <Setup catalogs={catalogs} mode={mode} setMode={setMode} level={level} setLevel={setLevel} names={names} setNames={setNames} slow={slow} setSlow={setSlow} saved={saved} note={note} onResume={resume} onStart={start} onDaily={startDaily} />
        )}
        {!play && !challenge && !landing && menu}
        {play?.phase === 'intro' && <Intro catalog={catalogs.find((entry) => entry.id === play.match.artist.id)!} onGo={() => { unlock(); setPlay({ ...play, phase: 'song' }); }} />}
        {play?.phase === 'song' && <SongLot key={`${play.match.seed}-${play.match.sales.length}`} play={play} deck={deck} soundOn={sound.enabled} onSold={keep} onNext={next} />}
        {play?.phase === 'finale' && (
          <Finale
            key={`${play.match.seed}-${play.tries}`}
            play={play}
            deck={deck}
            soundOn={sound.enabled}
            siteUrl={siteUrl}
            onAgain={() => again(play)}
            onDone={forget}
            onChange={leave}
          />
        )}
      </div>
    </main>
  );
}

/* ---------- First screen ---------- */

const choice = (on: boolean) => `rounded-full border transition ${on ? 'border-white bg-white text-black' : 'border-white/10 bg-white/[0.04] text-zinc-200'}`;

function Setup({ catalogs, mode, setMode, level, setLevel, names, setNames, slow, setSlow, saved, note, onResume, onStart, onDaily }: {
  catalogs: ArtistCatalog[];
  mode: Mode;
  setMode: (mode: Mode) => void;
  level: Level;
  setLevel: (level: Level) => void;
  names: string[];
  setNames: (names: string[]) => void;
  slow: boolean;
  setSlow: (slow: boolean) => void;
  saved: SavedBid | null;
  note?: string;
  onResume: (game: SavedBid) => void;
  onStart: (catalog: ArtistCatalog) => void;
  onDaily: (key: string) => void;
}) {
  return (
    <section aria-labelledby="bid-title" className="flex flex-1 flex-col gap-4">
      <h1 id="bid-title" className="text-balance text-[2.6rem] font-black leading-[0.95] tracking-tight text-white">
        Who can you <span className="text-amber-300">outsell?</span>
      </h1>
      <p className="-mt-1 text-[15px] font-bold leading-5 text-zinc-300">Their best first week, against your $20.</p>

      {saved && saved.match.sales.length > 0 && (
        <button type="button" onClick={() => onResume(saved)} className="flex min-h-14 items-center justify-between rounded-2xl bg-white px-4 text-base font-black text-black active:scale-[0.98]">
          <span>▶ Continue {saved.match.artist.name}</span>
          <span className="tabular-nums">{saved.match.sales.length} of {saved.match.drops.length}</span>
        </button>
      )}

      <DailyTile catalogs={catalogs} onDaily={onDaily} />

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Who's playing">
        <button type="button" aria-pressed={mode === 'computer'} onClick={() => setMode('computer')} className={`min-h-12 text-base font-black ${choice(mode === 'computer')}`}>🤖 Solo</button>
        <button type="button" aria-pressed={mode === 'table'} onClick={() => setMode('table')} className={`min-h-12 text-base font-black ${choice(mode === 'table')}`}>📱 Friends</button>
      </div>

      {mode === 'table' && (
        <div className="grid grid-cols-2 gap-2">
          {names.map((name, index) => (
            <label key={index} className={`flex items-center rounded-2xl border-2 bg-white/[0.04] px-3 ${SEATS[index].ring}`}>
              <span className="sr-only">Player {index + 1} name</span>
              <input
                value={name}
                maxLength={PARTY_NAME_MAX}
                placeholder={`Player ${index + 1}`}
                autoComplete="off"
                onChange={(event) => setNames(names.map((entry, at) => (at === index ? event.target.value : entry)))}
                className="min-h-12 w-full min-w-0 bg-transparent text-base font-bold text-white placeholder:text-zinc-400 focus:outline-none"
              />
            </label>
          ))}
          {names.length < MAX_PLAYERS && <button type="button" onClick={() => setNames([...names, ''])} className={`min-h-12 text-sm font-black ${choice(false)}`}>+ Player</button>}
          {names.length > MIN_PLAYERS && <button type="button" onClick={() => setNames(names.slice(0, -1))} className={`min-h-12 text-sm font-black ${choice(false)}`}>− Player</button>}
        </div>
      )}

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Pick an artist to start">
        {catalogs.map((catalog, index) => {
          const [ground, shape, ink] = INKS[index % INKS.length];
          return (
            <button
              key={catalog.id}
              type="button"
              onClick={() => onStart(catalog)}
              className="relative flex min-h-[5.5rem] flex-col justify-end overflow-hidden rounded-2xl p-3 text-left font-black leading-none active:scale-[0.97]"
              style={{ background: ground, color: ink }}
            >
              <span aria-hidden="true" className="absolute -right-5 -top-6 h-20 w-20 rounded-full" style={{ background: shape }} />
              <span className="relative text-3xl tabular-nums">{units(FIRST_WEEK_RECORDS[catalog.id].units)}</span>
              <span className="relative mt-1 text-base">{catalog.name}</span>
            </button>
          );
        })}
      </div>
      <p className="text-center text-sm font-bold text-zinc-300">{note ?? 'Their real best first weeks'}</p>

      <div className="mt-auto flex flex-wrap justify-center gap-2" role="group" aria-label="Level and speed">
        {mode === 'computer' && LEVELS.map((entry) => (
          <button key={entry.id} type="button" aria-pressed={level === entry.id} onClick={() => setLevel(entry.id)} className={`min-h-11 px-4 text-sm font-black ${choice(level === entry.id)}`}>{entry.label}</button>
        ))}
        <button type="button" aria-pressed={slow} onClick={() => setSlow(!slow)} className={`min-h-11 px-4 text-sm font-black ${choice(slow)}`}>🐢 Slower</button>
      </div>
    </section>
  );
}

const RULES = [SONG_CLIPS ? ['🎧', 'Hear it'] : ['🔤', 'Guess it'], ['💸', `Grab it. $${BUDGET}`], ['💿', `Best ${SPOTS} count`]];
function Rules() {
  return (
    <ul className="mt-4 grid w-full grid-cols-3 gap-2 text-base font-black leading-tight text-white">
      {RULES.map(([icon, text]) => (
        <li key={text} className="rounded-2xl bg-white/[0.06] px-2 py-4">
          <span className="mb-1.5 block text-4xl" aria-hidden="true">{icon}</span>
          {text}
        </li>
      ))}
    </ul>
  );
}
const GO = 'mt-4 min-h-16 w-full rounded-full bg-rose-400 text-xl font-black text-black active:scale-[0.98]';
const SKIP = 'min-h-12 w-full rounded-full border border-white/15 text-base font-bold text-zinc-200';

/** Today's artist. The day comes from the phone, so the tile keeps its size until that is known. */
function DailyTile({ catalogs, onDaily }: { catalogs: ArtistCatalog[]; onDaily: (key: string) => void }) {
  const [today, setToday] = useState<{ key: string; log: DailyLog } | null>(null);
  useEffect(() => {
    const look = () => {
      if (document.visibilityState !== 'hidden') setToday({ key: todayKey(), log: loadLog() });
    };
    queueMicrotask(look);
    // A page left open overnight shows the new day.
    document.addEventListener('visibilitychange', look);
    return () => document.removeEventListener('visibilitychange', look);
  }, []);
  if (!today) return <div aria-hidden="true" className="h-[8.5rem] rounded-3xl bg-white/[0.06]" />;
  const catalog = outsellArtist(catalogs, today.key);
  const done = today.log[today.key];
  const streak = streakOf(today.log, today.key);
  return (
    <button type="button" onClick={() => onDaily(today.key)} className="flex h-[8.5rem] flex-col justify-between rounded-3xl bg-amber-300 p-4 text-left text-black active:scale-[0.98]">
      <span className="flex items-center justify-between text-sm font-black">
        <span>Daily #{dailyNumber(today.key)}</span>
        {streak > 1 && <span>🔥 {streak} days</span>}
      </span>
      <span className="flex items-end justify-between gap-3">
        <span className="min-w-0">
          <span className="block truncate text-3xl font-black leading-none">{catalog.name}</span>
          <span className="mt-1.5 block text-sm font-bold">{done ? `You did ${units(done.units)} ${done.beat ? '✅' : '❌'} Play again` : 'Everyone gets the same songs'}</span>
        </span>
        <span className="text-4xl font-black leading-none tabular-nums">{units(FIRST_WEEK_RECORDS[catalog.id].units)}</span>
      </span>
    </button>
  );
}

/** The number to beat and the three things to know, then the first song. */
function Intro({ catalog, onGo, onSkip }: { catalog: ArtistCatalog; onGo: () => void; onSkip?: () => void }) {
  const record = FIRST_WEEK_RECORDS[catalog.id];
  return (
    <section aria-labelledby="intro-title" className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <h1 id="intro-title" className="text-balance text-4xl font-black leading-none text-white">Can you outsell {catalog.name}?</h1>
      <p className="bid-pop text-8xl font-black leading-none tabular-nums text-amber-300">{units(record.units)}</p>
      <p className="text-lg font-bold text-zinc-200">first week, {record.album}, {record.year}</p>
      <Rules />
      <button type="button" onClick={onGo} className={GO}>Drop the first song</button>
      {onSkip && <button type="button" onClick={onSkip} className={SKIP}>Pick another artist</button>}
    </section>
  );
}

/** Opened from a friend's link: who to beat, the rules, and one tap to the first song. */
function Challenged({ challenge, onStart, onSkip }: { challenge: Challenge; onStart: () => void; onSkip: () => void }) {
  const { name, catalog, tries, others } = challenge;
  return (
    <section aria-labelledby="beat-title" className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <h1 id="beat-title" className="text-4xl font-black leading-none text-white">Beat {name}</h1>
      <p className="bid-pop text-8xl font-black leading-none tabular-nums text-rose-300">{units(challenge.units)}</p>
      <p className="text-lg font-bold text-zinc-200">
        {catalog.name}, same songs{tries > 1 ? `. It took them ${tries} tries` : ''}
      </p>
      {others.length > 0 && <p className="text-base font-bold text-zinc-300">{others.length + 1} played. The best is {units(Math.max(challenge.units, others[0].units))}</p>}
      <Rules />
      <button type="button" onClick={onStart} className={GO}>Drop the first song</button>
      <button type="button" onClick={onSkip} className={SKIP}>Pick another artist</button>
    </section>
  );
}
