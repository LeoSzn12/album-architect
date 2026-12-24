'use client';

import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { FIRST_WEEK_RECORDS } from '@/data/firstWeekRecords';
import { partyNames, PARTY_NAME_MAX } from '@/lib/artistMode/party';
import type { ArtistCatalog } from '@/lib/artistMode/types';
import { readChallenge, units, type Challenge } from '@/lib/biddingWar/challenge';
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
  /** The site's address for challenge links, or null where links can't open the game. */
  siteUrl: () => string | null;
}

/** Bidding war: name a song, grab it before they do, and outsell the artist's real best week. */
export function BiddingWar({ catalogs, sound, menu, note, siteUrl }: BiddingWarProps) {
  const [mode, setMode] = useState<Mode>('computer');
  const [level, setLevel] = useState<Level>('normal');
  const [names, setNames] = useState<string[]>(['', '']);
  const [slow, setSlow] = useState(false);
  const [play, setPlay] = useState<Play | null>(null);
  const [challenge, setChallenge] = useState<Challenge | null>(null);
  const [saved, setSaved] = useState<SavedBid | null>(null);
  const deck = useSongDeck(sound.enabled);
  const { stop, unlock, prepare } = deck;

  useEffect(() => {
    queueMicrotask(() => setSaved(loadBid(catalogs)));
  }, [catalogs]);

  // The phone's Back button goes to the first screen instead of out of the game.
  const inHistory = useRef(false);
  const goHome = useCallback(() => {
    stop();
    setPlay(null);
    setChallenge(null);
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

  const start = (catalog: ArtistCatalog) => {
    const vsCpu = mode === 'computer';
    countPlay('game-started');
    const match = startMatch(catalog, vsCpu ? ['You', cpuName(level)] : partyNames(names), newSeed(), vsCpu ? startingMoney(level) : []);
    enter({ match, mode, level, slow, toBeat: null, tries: 1, phase: 'intro' });
  };
  const accept = (dared: Challenge) => {
    countPlay('game-started');
    const match = startMatch(dared.catalog, ['You', cpuName(dared.level)], dared.seed, startingMoney(dared.level));
    enter({ match, mode: 'computer', level: dared.level, slow, toBeat: dared, tries: countTry(dared.seed), phase: 'intro' });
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
  const forget = useCallback(() => storeBid(null), []);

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
        {!play && !challenge && menu}
        {!play && challenge && <Challenged challenge={challenge} onStart={() => accept(challenge)} onSkip={() => setChallenge(null)} />}
        {!play && !challenge && (
          <Setup catalogs={catalogs} mode={mode} setMode={setMode} level={level} setLevel={setLevel} names={names} setNames={setNames} slow={slow} setSlow={setSlow} saved={saved} note={note} onResume={resume} onStart={start} />
        )}
        {play?.phase === 'intro' && <Intro match={play.match} onGo={() => { unlock(); setPlay({ ...play, phase: 'song' }); }} />}
        {play?.phase === 'song' && <SongLot key={`${play.match.seed}-${play.match.sales.length}`} play={play} deck={deck} soundOn={sound.enabled} onSold={keep} onNext={next} />}
        {play?.phase === 'finale' && (
          <Finale
            play={play}
            deck={deck}
            soundOn={sound.enabled}
            siteUrl={siteUrl}
            onAgain={() => (play.toBeat ? accept(play.toBeat) : start(catalogs.find((entry) => entry.id === play.match.artist.id)!))}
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

function Setup({ catalogs, mode, setMode, level, setLevel, names, setNames, slow, setSlow, saved, note, onResume, onStart }: {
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
}) {
  return (
    <section aria-labelledby="bid-title" className="flex flex-1 flex-col gap-4">
      <h1 id="bid-title" className="text-balance text-[2.6rem] font-black leading-[0.95] tracking-tight text-white">
        Who can you <span className="text-amber-300">outsell?</span>
      </h1>

      {saved && saved.match.sales.length > 0 && (
        <button type="button" onClick={() => onResume(saved)} className="flex min-h-14 items-center justify-between rounded-2xl bg-white px-4 text-base font-black text-black active:scale-[0.98]">
          <span>▶ Continue {saved.match.artist.name}</span>
          <span className="tabular-nums">{saved.match.sales.length} of {saved.match.drops.length}</span>
        </button>
      )}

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

/** The number to beat and the three things to know, then the first song. */
function Intro({ match, onGo }: { match: Match; onGo: () => void }) {
  return (
    <section aria-labelledby="intro-title" className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
      <h1 id="intro-title" className="text-3xl font-black leading-none text-white">Outsell {match.artist.name}</h1>
      <p className="bid-pop text-8xl font-black leading-none tabular-nums text-amber-300">{units(match.record.units)}</p>
      <p className="text-lg font-bold text-zinc-200">{match.record.album}, {match.record.year}</p>
      <ul className="mt-6 grid w-full grid-cols-3 gap-2 text-base font-black leading-tight text-white">
        {[SONG_CLIPS ? ['🎧', 'Hear it'] : ['🔤', 'Guess it'], ['💸', `Grab it. $${BUDGET}`], ['💿', `Best ${SPOTS} count`]].map(([icon, text]) => (
          <li key={text} className="rounded-2xl bg-white/[0.06] px-2 py-4">
            <span className="mb-1.5 block text-4xl" aria-hidden="true">{icon}</span>
            {text}
          </li>
        ))}
      </ul>
      <button type="button" onClick={onGo} className="mt-6 min-h-16 w-full rounded-full bg-rose-400 text-xl font-black text-black active:scale-[0.98]">Drop the first song</button>
    </section>
  );
}

/** Opened from a friend's link. */
function Challenged({ challenge, onStart, onSkip }: { challenge: Challenge; onStart: () => void; onSkip: () => void }) {
  return (
    <section aria-labelledby="beat-title" className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <p className="text-6xl" aria-hidden="true">💸</p>
      <h1 id="beat-title" className="text-4xl font-black leading-none text-white">Beat {challenge.name}</h1>
      <p className="text-7xl font-black leading-none tabular-nums text-rose-300">{units(challenge.units)}</p>
      <p className="text-lg font-bold text-zinc-200">
        {challenge.catalog.name}, same songs{challenge.tries > 1 ? `. It took them ${challenge.tries} tries` : ''}
      </p>
      <button type="button" onClick={onStart} className="mt-4 min-h-16 w-full rounded-full bg-rose-400 text-xl font-black text-black active:scale-[0.98]">Take the dare</button>
      <button type="button" onClick={onSkip} className="min-h-12 w-full rounded-full border border-white/15 text-base font-bold text-zinc-200">Pick another artist</button>
    </section>
  );
}
