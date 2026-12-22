'use client';

import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Volume2, VolumeX } from 'lucide-react';
import { useSnippet } from '@/components/artistMode/useSnippet';
import { albumQuery } from '@/lib/artistMode/albumCover';
import { shareArtistResult } from '@/lib/artistMode/artistShare';
import { partyNames, PARTY_NAME_MAX } from '@/lib/artistMode/party';
import type { ArtistCatalog, ArtistSong } from '@/lib/artistMode/types';
import { ROLE_ICON } from '@/lib/artistMode/visuals';
import { playAirhornSound, playCrowdCheerSound, playCrowdGaspSound, playDraftLockSound, playHoverSound } from '@/lib/audioEngine';
import {
  BID_BUDGET,
  BID_MAX_PLAYERS,
  BID_MIN_PLAYERS,
  BID_SLOTS,
  albumSales,
  canRaise,
  hammer,
  isFull,
  isOver,
  isUncontested,
  nominate,
  openSlots,
  openingFor,
  place,
  raise,
  slotChoices,
  slotsFor,
  songOf,
  songSales,
  songsLeft,
  standings,
  startBidMatch,
  suits,
  talkingPoints,
  type BidLot,
  type BidMatch,
  type BidSlotId,
} from '@/lib/biddingWar/auction';
import { countPlay } from '@/lib/playCounter';
import { bidLimit, chooseNomination, chooseSlot, crushes, thinkingTime, type BidLevel } from '@/lib/biddingWar/rival';
import { bidChallengeUrl, readBidChallenge, type BidChallenge } from '@/lib/biddingWar/challenge';
import { SONG_CLIPS, maskedTitle, sleeveTitle } from '@/lib/biddingWar/media';
import { INKS, Sleeve } from './Sleeve';

type Mode = 'computer' | 'table';
type Phase = 'board' | 'lot' | 'sold' | 'place' | 'reveal';

interface Play {
  match: BidMatch;
  mode: Mode;
  level: BidLevel;
  phase: Phase;
  sold: BidLot | null;
  first: number;
  /** The number a friend sent, when this is their board. */
  toBeat: BidChallenge | null;
}

/** A wash of the bidder's color behind the song. */
const GLOW = [
  'bg-radial-[at_50%_30%] from-rose-500/45 to-transparent to-70%',
  'bg-radial-[at_50%_30%] from-sky-500/45 to-transparent to-70%',
  'bg-radial-[at_50%_30%] from-amber-400/40 to-transparent to-70%',
  'bg-radial-[at_50%_30%] from-emerald-500/45 to-transparent to-70%',
];

const LEVELS: { id: BidLevel; label: string; name: string }[] = [
  { id: 'easy', label: 'Easy', name: 'Crate Digger' },
  { id: 'normal', label: 'Normal', name: 'Hitmaker' },
  { id: 'hard', label: 'Hard', name: 'Vibe Curator' },
];

/** Seat colors: button, text and border, in seat order. */
const SEATS = [
  { fill: 'bg-rose-400', text: 'text-rose-300', ring: 'border-rose-400' },
  { fill: 'bg-sky-400', text: 'text-sky-300', ring: 'border-sky-400' },
  { fill: 'bg-amber-300', text: 'text-amber-200', ring: 'border-amber-300' },
  { fill: 'bg-emerald-400', text: 'text-emerald-300', ring: 'border-emerald-400' },
];

/** Time to answer a bid before the song is gone. */
export const BID_CLOCK_MS = 4000;
const SOLD_MS = 1300;
const REVEAL_MS = 1500;

const CPU = 1;
const cpuName = (level: BidLevel) => LEVELS.find((entry) => entry.id === level)!.name;
const newSeed = () => `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
const thousands = (value: number) => `${Math.round(value / 1000).toLocaleString('en-US')}K`;
const slotName = (id: BidSlotId) => BID_SLOTS.find((slot) => slot.id === id)!.name;
const from = (lines: string[], key: number) => lines[key % lines.length];

/** False while the page is in the background, so a call or a locked phone never loses a song. */
function useVisible(): boolean {
  const [visible, setVisible] = useState(true);
  useEffect(() => {
    const change = () => setVisible(document.visibilityState !== 'hidden');
    document.addEventListener('visibilitychange', change);
    return () => document.removeEventListener('visibilitychange', change);
  }, []);
  return visible;
}

export interface BiddingWarProps {
  catalogs: ArtistCatalog[];
  sound: { enabled: boolean; toggle: () => void };
  /** The way out, on the first screen. */
  home?: ReactNode;
  /** The site's address for challenge links, or null where links can't open the game. */
  siteUrl: () => string | null;
}

/** Bidding war: one song at a time, everyone wants it, the last bid takes it. */
export function BiddingWar({ catalogs, sound, home, siteUrl }: BiddingWarProps) {
  const [artistId, setArtistId] = useState(catalogs[0].id);
  const [mode, setMode] = useState<Mode>('computer');
  const [level, setLevel] = useState<BidLevel>('normal');
  const [names, setNames] = useState<string[]>(['', '']);
  const [play, setPlay] = useState<Play | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [challenge, setChallenge] = useState<BidChallenge | null>(null);
  const snippet = useSnippet();

  // A friend's result comes in the link.
  useEffect(() => {
    const found = readBidChallenge(window.location.search, catalogs);
    if (!found) return;
    countPlay('challenge-opened');
    queueMicrotask(() => setChallenge(found));
  }, [catalogs]);

  const accept = (from: BidChallenge) => {
    countPlay('game-started');
    setLeaving(false);
    setPlay({
      match: startBidMatch(from.catalog, ['You', cpuName(from.level)], from.seed, from.first),
      mode: 'computer',
      level: from.level,
      phase: 'board',
      sold: null,
      first: from.first,
      toBeat: from,
    });
    window.scrollTo({ top: 0 });
  };

  const start = (first: number) => {
    const catalog = catalogs.find((entry) => entry.id === artistId) ?? catalogs[0];
    const seats = mode === 'table' ? partyNames(names) : ['You', cpuName(level)];
    snippet.stop();
    setLeaving(false);
    countPlay('game-started');
    setPlay({ match: startBidMatch(catalog, seats, newSeed(), first), mode, level, phase: 'board', sold: null, first, toBeat: null });
    window.scrollTo({ top: 0 });
  };

  useEffect(() => {
    if (!leaving) return;
    const timer = setTimeout(() => setLeaving(false), 3000);
    return () => clearTimeout(timer);
  }, [leaving]);

  const leave = () => {
    if (!leaving && play && play.phase !== 'reveal') {
      setLeaving(true);
      return;
    }
    snippet.stop();
    setLeaving(false);
    setPlay(null);
  };

  return (
    <main className="min-h-dvh touch-manipulation select-none bg-[#08080c] text-zinc-200 [&_button]:touch-manipulation">
      <div className="mx-auto flex min-h-dvh w-full max-w-lg flex-col gap-3 px-3 pb-4 pt-3">
        <nav className="flex min-h-11 items-center justify-between">
          {play ? (
            <button type="button" onClick={leave} className="min-h-11 rounded-full border border-white/10 px-4 text-sm font-bold text-zinc-200">
              {leaving ? 'Tap again to leave' : '🏠 Home'}
            </button>
          ) : (
            home ?? <span />
          )}
          <span className="flex items-center gap-1">
            {play && <span className="text-sm font-black text-white">{play.match.catalog.name}</span>}
            <button
              type="button"
              onClick={sound.toggle}
              aria-pressed={sound.enabled}
              aria-label={sound.enabled ? 'Turn sound off' : 'Turn sound on'}
              className="flex h-11 w-11 items-center justify-center text-zinc-300"
            >
              {sound.enabled ? <Volume2 className="h-5 w-5" aria-hidden="true" /> : <VolumeX className="h-5 w-5" aria-hidden="true" />}
            </button>
          </span>
        </nav>
        {!play && challenge && <Challenged challenge={challenge} onStart={() => accept(challenge)} onSkip={() => setChallenge(null)} />}
        {!play && !challenge && (
          <Setup
            catalogs={catalogs}
            artistId={artistId}
            setArtistId={setArtistId}
            mode={mode}
            setMode={setMode}
            level={level}
            setLevel={setLevel}
            names={names}
            setNames={setNames}
            onStart={() => start(0)}
          />
        )}
        {play && play.phase !== 'reveal' && <Auction play={play} setPlay={setPlay} snippet={snippet} soundOn={sound.enabled} />}
        {play && play.phase === 'reveal' && (
          <Reveal
            play={play}
            soundOn={sound.enabled}
            siteUrl={siteUrl}
            onAgain={() => (play.toBeat ? accept(play.toBeat) : start((play.first + 1) % play.match.seats.length))}
            onChange={() => { setChallenge(null); leave(); }}
          />
        )}
      </div>
    </main>
  );
}

/* ---------- First screen ---------- */

const choice = (on: boolean) => `rounded-2xl border transition ${on ? 'border-white bg-white text-black' : 'border-white/10 bg-white/[0.04] text-zinc-200'}`;

function Setup({
  catalogs,
  artistId,
  setArtistId,
  mode,
  setMode,
  level,
  setLevel,
  names,
  setNames,
  onStart,
}: {
  catalogs: ArtistCatalog[];
  artistId: string;
  setArtistId: (id: string) => void;
  mode: Mode;
  setMode: (mode: Mode) => void;
  level: BidLevel;
  setLevel: (level: BidLevel) => void;
  names: string[];
  setNames: (names: string[]) => void;
  onStart: () => void;
}) {
  return (
    <section aria-labelledby="bid-title" className="flex flex-1 flex-col gap-4">
      <header>
        <h1 id="bid-title" className="text-4xl font-black leading-none tracking-tight text-white">Bidding war</h1>
        <ul className="mt-3 grid grid-cols-3 gap-2 text-center text-[13px] font-bold leading-tight text-zinc-200">
          {[
            ['💿', 'Put a song up'],
            ['💸', `Outbid them. You have $${BID_BUDGET}`],
            ['🏆', 'Fill 5 slots, sell the most'],
          ].map(([icon, text]) => (
            <li key={text} className="rounded-2xl bg-white/[0.05] px-2 py-3">
              <span className="mb-1 block text-2xl" aria-hidden="true">{icon}</span>
              {text}
            </li>
          ))}
        </ul>
      </header>

      <div className="grid grid-cols-3 gap-2" role="group" aria-label="Pick an artist">
        {catalogs.map((catalog, index) => {
          const [ground, shape, ink] = INKS[index % INKS.length];
          const on = catalog.id === artistId;
          return (
            <button
              key={catalog.id}
              type="button"
              aria-pressed={on}
              onClick={() => setArtistId(catalog.id)}
              className={`relative flex min-h-16 items-end overflow-hidden rounded-2xl border-2 p-2 text-left text-sm font-black leading-tight ${on ? 'border-white ring-2 ring-rose-400' : 'border-transparent'}`}
              style={{ background: ground, color: ink }}
            >
              <span aria-hidden="true" className="absolute -right-4 -top-4 h-12 w-12 rounded-full" style={{ background: shape }} />
              <span className="relative">{catalog.name}</span>
            </button>
          );
        })}
      </div>

      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Who's playing">
        <button type="button" aria-pressed={mode === 'computer'} onClick={() => setMode('computer')} className={`min-h-12 text-sm font-black ${choice(mode === 'computer')}`}>
          🤖 Computer
        </button>
        <button type="button" aria-pressed={mode === 'table'} onClick={() => setMode('table')} className={`min-h-12 text-sm font-black ${choice(mode === 'table')}`}>
          📱 Friends, one phone
        </button>
      </div>

      {mode === 'computer' ? (
        <div className="grid grid-cols-3 gap-2" role="group" aria-label="Level">
          {LEVELS.map((entry) => (
            <button key={entry.id} type="button" aria-pressed={level === entry.id} onClick={() => setLevel(entry.id)} className={`min-h-12 text-sm font-black ${choice(level === entry.id)}`}>
              {entry.label}
            </button>
          ))}
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {names.map((name, index) => (
            <label key={index} className={`flex items-center gap-2 rounded-2xl border-2 bg-white/[0.04] px-3 ${SEATS[index].ring}`}>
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
          {names.length < BID_MAX_PLAYERS && (
            <button type="button" onClick={() => setNames([...names, ''])} className={`min-h-12 text-sm font-black ${choice(false)}`}>+ Player</button>
          )}
          {names.length > BID_MIN_PLAYERS && (
            <button type="button" onClick={() => setNames(names.slice(0, -1))} className={`min-h-12 text-sm font-black ${choice(false)}`}>− Player</button>
          )}
        </div>
      )}

      <button type="button" onClick={onStart} className="sticky bottom-4 mt-auto min-h-14 rounded-full bg-rose-400 text-lg font-black text-black active:scale-[0.98]">
        Start the bidding
      </button>
    </section>
  );
}

/** Opened from a friend's link. */
function Challenged({ challenge, onStart, onSkip }: { challenge: BidChallenge; onStart: () => void; onSkip: () => void }) {
  return (
    <section aria-labelledby="beat-title" className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
      <p className="text-6xl" aria-hidden="true">💸</p>
      <h1 id="beat-title" className="text-4xl font-black leading-none text-white">Beat {challenge.name}</h1>
      <p className="text-6xl font-black leading-none tabular-nums text-amber-200">{thousands(challenge.units)}</p>
      <p className="text-base font-bold text-zinc-200">{challenge.catalog.name}. Same songs, same rival.</p>
      <button type="button" onClick={onStart} className="mt-4 min-h-14 w-full rounded-full bg-rose-400 text-lg font-black text-black active:scale-[0.98]">Start the bidding</button>
      <button type="button" onClick={onSkip} className="min-h-12 w-full rounded-full border border-white/15 text-base font-bold text-zinc-200">Pick another artist</button>
    </section>
  );
}

/* ---------- The auction ---------- */

const lookOf = (match: BidMatch, song: ArtistSong) => match.board.findIndex((entry) => entry.id === song.id);

function Seats({ match, active }: { match: BidMatch; active: number | null }) {
  return (
    <ul className="grid grid-cols-2 gap-2" aria-label="Money and albums">
      {match.seats.map((seat, index) => (
        <li key={index} className={`rounded-2xl border-2 bg-white/[0.05] px-2 pb-2 pt-1 ${active === index ? SEATS[index].ring : 'border-transparent'}`}>
          <p className="flex items-baseline justify-between gap-1">
            <span className="truncate text-sm font-bold text-zinc-200">{seat.name}</span>
            <span className={`text-2xl font-black tabular-nums ${SEATS[index].text}`}>${seat.cash}</span>
          </p>
          <span className="grid grid-cols-5 gap-1">
            {BID_SLOTS.map((slot) => {
              const win = seat.album[slot.id];
              return (
                <span key={slot.id} className="relative block aspect-square">
                  {win ? (
                    <Sleeve song={win.song} look={lookOf(match, win.song)} className="h-full w-full rounded-md" />
                  ) : (
                    <span className="flex h-full w-full items-center justify-center rounded-md border border-dashed border-white/25 text-sm" aria-hidden="true">{ROLE_ICON[slot.id]}</span>
                  )}
                  <span className="sr-only">{slot.name}: {win ? `${win.song.title}, $${win.price}` : 'open'}</span>
                </span>
              );
            })}
          </span>
        </li>
      ))}
    </ul>
  );
}

function SlotIcons({ song, className = '' }: { song: ArtistSong; className?: string }) {
  const good = slotsFor(song);
  return (
    <span className={className}>
      <span aria-hidden="true">{good.map((slot) => ROLE_ICON[slot]).join('')}</span>
      <span className="sr-only">Suits {good.map(slotName).join(', ')}</span>
    </span>
  );
}

function Auction({ play, setPlay, snippet, soundOn }: { play: Play; setPlay: (next: (play: Play | null) => Play | null) => void; snippet: ReturnType<typeof useSnippet>; soundOn: boolean }) {
  const { match, mode, level, phase } = play;
  const vsCpu = mode === 'computer';
  const visible = useVisible();
  /** You are done, so the computer finishes its album quickly. */
  const hurry = vsCpu && isFull(match.seats[0]);
  const change = useCallback((next: (play: Play) => Play) => setPlay((current) => (current ? next(current) : current)), [setPlay]);

  // With clips on, one plays when a song goes up. Phones allow it because the player has already tapped.
  const { toggle, stop } = snippet;
  const hear = (song: ArtistSong) => {
    if (SONG_CLIPS && soundOn) void toggle(song.id, song.title, song.artist, [albumQuery(song).owner, ...song.features]);
  };
  const hearRef = useRef(hear);
  useEffect(() => {
    hearRef.current = hear;
  });

  const putUp = (song: ArtistSong) => {
    if (phase !== 'board' || match.lot || (vsCpu && match.turn === CPU)) return;
    hear(song);
    change((now) => ({ ...now, match: nominate(now.match, song.id), phase: 'lot' }));
  };

  // The computer's turn to put a song up.
  useEffect(() => {
    if (phase !== 'board' || !vsCpu || match.turn !== CPU || !visible) return;
    const timer = setTimeout(() => {
      const id = chooseNomination(match, CPU, level);
      if (!hurry) hearRef.current(songOf(match, id));
      change((now) => ({ ...now, match: nominate(now.match, id), phase: 'lot' }));
    }, hurry ? 350 : 1100);
    return () => clearTimeout(timer);
  }, [phase, vsCpu, match, level, visible, hurry, change]);

  // After the hammer: pick a slot, put the next song up, or drop the albums.
  useEffect(() => {
    if (phase !== 'sold') return;
    const timer = setTimeout(() => {
      stop();
      change((now) => ({ ...now, phase: now.match.placing ? 'place' : isOver(now.match) ? 'reveal' : 'board', sold: null }));
    }, hurry ? 700 : SOLD_MS);
    return () => clearTimeout(timer);
  }, [phase, hurry, change, stop]);

  const sell = useCallback(() => {
    playDraftLockSound(soundOn);
    change((now) => {
      const lot = now.match.lot;
      if (!lot) return now;
      let next = hammer(now.match);
      if (next.placing && now.mode === 'computer' && lot.holder === CPU) next = place(next, chooseSlot(next, CPU, songOf(next, lot.songId)));
      return { ...now, match: next, phase: 'sold', sold: lot };
    });
  }, [change, soundOn]);

  if (phase === 'lot' && match.lot) {
    return <Lot key={match.lot.songId} match={match} lot={match.lot} vsCpu={vsCpu} level={level} visible={visible} soundOn={soundOn} hurry={hurry} change={change} sell={sell} />;
  }

  if (phase === 'sold' && play.sold) {
    const song = songOf(match, play.sold.songId);
    const seat = play.sold.holder;
    const slot = match.placing ? null : match.sales[match.sales.length - 1]?.slot;
    return (
      <>
        <Seats match={match} active={seat} />
        <section className="flex flex-1 flex-col items-center justify-center gap-4 text-center" role="status">
          <span className="relative block w-[min(72vw,40dvh,20rem)]">
            <Sleeve song={song} look={lookOf(match, song)} titled className="aspect-square w-full rounded-3xl" />
            <span className={`bid-stamp absolute inset-x-0 top-1/3 mx-auto w-fit rounded-xl px-5 py-1 text-5xl font-black text-black ${SEATS[seat].fill}`}>SOLD</span>
          </span>
          {sleeveTitle(song.title) !== song.title && <p className="text-lg font-bold leading-tight text-zinc-100">{song.title}</p>}
          <p className={`text-4xl font-black ${SEATS[seat].text}`}>
            {match.seats[seat].name} · ${play.sold.price}
          </p>
          <p className="min-h-6 text-base font-bold text-zinc-200">{slot && `${ROLE_ICON[slot]} ${slotName(slot)}`}</p>
        </section>
      </>
    );
  }

  if (phase === 'place' && match.placing) {
    const song = songOf(match, match.placing.songId);
    const seat = match.placing.holder;
    return (
      <>
        <Seats match={match} active={seat} />
        <section className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <Sleeve song={song} look={lookOf(match, song)} titled className="aspect-square w-[min(56vw,30dvh)] rounded-3xl" />
          <h2 className="text-2xl font-black leading-tight text-white">
            {vsCpu ? 'Where does it go?' : `${match.seats[seat].name}, where does it go?`}
          </h2>
          <div className="grid w-full grid-cols-2 gap-2">
            {slotChoices(match).map((slot) => (
              <button
                key={slot}
                type="button"
                onClick={() => change((now) => {
                  const next = place(now.match, slot);
                  return { ...now, match: next, phase: isOver(next) ? 'reveal' : 'board' };
                })}
                className="min-h-20 rounded-2xl bg-white text-lg font-black text-black active:scale-[0.97]"
              >
                <span className="block text-2xl" aria-hidden="true">{ROLE_ICON[slot]}</span>
                {slotName(slot)}
              </button>
            ))}
          </div>
        </section>
      </>
    );
  }

  const cpuTurn = vsCpu && match.turn === CPU;
  const left = new Set(songsLeft(match).map((song) => song.id));
  return (
    <>
      <Seats match={match} active={match.turn} />
      <section className="flex flex-1 flex-col gap-2" aria-labelledby="board-title">
        <h2 id="board-title" className="text-xl font-black leading-tight text-white" role="status">
          {cpuTurn ? `${match.seats[CPU].name} is choosing…` : vsCpu ? 'Put a song up' : <><span className={SEATS[match.turn].text}>{match.seats[match.turn].name}</span>, put a song up</>}
        </h2>
        <ul className="grid grid-cols-4 gap-1.5">
          {match.board.map((song, look) => {
            const hidden = song.id === match.mysteryId && left.has(song.id);
            const sale = match.sales.find((entry) => entry.songId === song.id);
            const name = hidden ? 'Mystery song' : song.title;
            return (
              <li key={song.id}>
                <button
                  type="button"
                  disabled={Boolean(sale) || cpuTurn}
                  onClick={() => putUp(song)}
                  aria-label={sale ? `${name}, sold to ${match.seats[sale.holder].name} for $${sale.price}` : `Put up ${name}, opens at $${openingFor(match, match.turn, song)}`}
                  className="block w-full text-left active:scale-[0.96]"
                >
                  <span className={`relative block rounded-xl border-2 ${sale ? SEATS[sale.holder].ring : 'border-transparent'}`}>
                    <Sleeve song={song} look={look} hidden={hidden} titled className={`aspect-square w-full rounded-[10px] ${sale ? 'opacity-25' : ''}`} />
                    {sale ? (
                      <span className={`absolute inset-0 flex items-center justify-center text-3xl font-black ${SEATS[sale.holder].text}`}>${sale.price}</span>
                    ) : (
                      <SlotIcons song={song} className="absolute left-0.5 top-0.5 rounded-full bg-black/75 px-1 py-0.5 text-xs leading-none" />
                    )}
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
        {match.sales.length < match.seats.length && (
          <p className="mt-auto rounded-2xl bg-white/[0.06] px-3 py-3 text-center text-sm font-bold text-zinc-100">
            Hits sell anywhere. Deep cuts need the right slot.
          </p>
        )}
      </section>
    </>
  );
}

const RAISE_LINES = ['Mine.', "I'll go higher.", 'Not so fast.', 'Try me.', 'Keep going.'];
const FOLD_LINES = ['Too rich for me.', "It's yours.", 'Enjoy it.', 'You overpaid.'];

/** One song on the block. The clock restarts with every bid. */
function Lot({
  match,
  lot,
  vsCpu,
  level,
  visible,
  soundOn,
  hurry,
  change,
  sell,
}: {
  match: BidMatch;
  lot: BidLot;
  vsCpu: boolean;
  level: BidLevel;
  visible: boolean;
  soundOn: boolean;
  hurry: boolean;
  change: (next: (play: Play) => Play) => void;
  sell: () => void;
}) {
  const song = songOf(match, lot.songId);
  const hidden = song.id === match.mysteryId;
  const table = !vsCpu;
  const bidKey = lot.price * 10 + lot.holder;
  const [call, setCall] = useState({ key: -1, step: 0 });
  const [line, setLine] = useState<{ key: number; text: string }>({ key: -1, text: '' });
  const [passed, setPassed] = useState(false);
  const alone = useMemo(() => isUncontested(match), [match]);
  const limit = useMemo(() => (vsCpu ? bidLimit(match, CPU, level) : 0), [match, vsCpu, level]);
  const cpuAnswers = vsCpu && lot.holder !== CPU && canRaise(match, CPU) && limit > lot.price;
  /** Nobody is going to answer this bid, so don't make them wait out the clock. */
  const settled = vsCpu && ((lot.holder === CPU && passed) || (lot.holder !== CPU && !cpuAnswers));
  const clock = hurry ? 400 : alone ? 1000 : lot.holder === CPU && passed ? 900 : settled ? 2600 : BID_CLOCK_MS;
  const step = call.key === bidKey ? call.step : 0;

  const bid = useCallback(
    (seat: number, price: number) => {
      // A bid is for the price that was on the button. If someone got in first, tap again.
      change((now) => (now.match.lot?.price === price - 1 ? { ...now, match: raise(now.match, seat) } : now));
    },
    [change],
  );

  useEffect(() => {
    if (!visible) return;
    const timers = [
      setTimeout(() => { playHoverSound(soundOn); setCall({ key: bidKey, step: 1 }); }, clock * 0.5),
      setTimeout(() => { playHoverSound(soundOn); setCall({ key: bidKey, step: 2 }); }, clock * 0.75),
      setTimeout(sell, clock),
    ];
    return () => timers.forEach(clearTimeout);
  }, [bidKey, clock, visible, sell, soundOn]);

  // The computer answers a bid, or lets it go. The closer to its limit, the longer it takes.
  useEffect(() => {
    if (!visible || !vsCpu || lot.holder === CPU || alone) return;
    const wait = cpuAnswers ? thinkingTime(lot.price, limit, Math.random) : 700;
    const timers = [
      setTimeout(() => {
        if (cpuAnswers) {
          playHoverSound(soundOn);
          bid(CPU, lot.price + 1);
          setLine({ key: (lot.price + 1) * 10 + CPU, text: from(RAISE_LINES, lot.price + lot.raises) });
        } else setLine({ key: bidKey, text: from(FOLD_LINES, lot.price) });
      }, wait),
    ];
    if (cpuAnswers && wait > 1300) timers.push(setTimeout(() => setLine({ key: bidKey, text: 'Hmm…' }), 500));
    return () => timers.forEach(clearTimeout);
  }, [visible, vsCpu, lot, alone, cpuAnswers, limit, bidKey, bid, soundOn]);

  const wants = vsCpu && lot.raises === 0 && !alone && crushes(match, CPU).includes(song.id);
  const said = line.key === bidKey ? line.text : wants ? 'Ooh, I need this one.' : '';
  const holder = match.seats[lot.holder];

  return (
    <>
      {!table && <Seats match={match} active={lot.holder} />}
      <section className={`flex flex-1 flex-col items-center gap-2 rounded-3xl text-center ${GLOW[lot.holder]}`} aria-label={hidden ? 'Mystery song up for bids' : `${song.title} up for bids`}>
        {!table && <p className={`mt-2 min-h-9 rounded-full px-4 py-1.5 text-base font-black ${said ? 'bg-sky-400 text-black' : 'invisible'}`} role="status">{said || '.'}</p>}
        <span className={`relative block ${table ? 'mt-3 w-[min(72vw,30dvh,20rem)]' : 'w-[min(66vw,28dvh,19rem)] [@media(min-height:760px)]:w-[min(66vw,31dvh,19rem)]'}`}>
          <Sleeve song={song} look={lookOf(match, song)} hidden={hidden} titled={!hidden} className="bid-drop aspect-square w-full rounded-3xl shadow-2xl shadow-rose-500/20" />
          <SlotIcons song={song} className="absolute -right-2 -top-2 rounded-full bg-black px-3 py-1.5 text-2xl leading-none" />
        </span>
        <p className={`line-clamp-2 font-black leading-tight text-white ${hidden ? 'text-2xl tracking-widest' : 'text-base'}`} aria-label={hidden ? 'Name that song' : undefined}>
          {hidden ? maskedTitle(song.title, lot.raises) : sleeveTitle(song.title) === song.title ? song.year : `${song.title} · ${song.year}`}
        </p>
        <div className="flex flex-col items-center" role="status">
          <p key={lot.price} className={`bid-pop text-7xl font-black leading-none tabular-nums ${SEATS[lot.holder].text}`}>${lot.price}</p>
          <p className="mt-1 text-base font-bold text-zinc-100">
            {step === 2 ? 'Going twice…' : step === 1 ? 'Going once…' : vsCpu && lot.holder !== CPU ? 'Your bid' : holder.name}
          </p>
        </div>
        <span className="mt-auto block h-3 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <span
            key={`${bidKey}-${clock}-${visible}`}
            className={`bid-clock block h-full rounded-full ${SEATS[lot.holder].fill}`}
            style={{ animationDuration: `${clock}ms`, animationPlayState: visible ? 'running' : 'paused' }}
          />
        </span>
        {vsCpu ? (
          <div className="grid w-full grid-cols-[2fr_1fr] gap-2">
            <button
              type="button"
              disabled={passed || !canRaise(match, 0)}
              onClick={() => { playHoverSound(soundOn); bid(0, lot.price + 1); }}
              className="min-h-20 rounded-3xl bg-rose-400 text-3xl font-black text-black active:scale-[0.97] disabled:bg-white/10 disabled:text-xl disabled:text-zinc-300"
            >
              {lot.holder === 0 ? "You're winning" : passed ? 'You passed' : canRaise(match, 0) ? `Bid $${lot.price + 1}` : isFull(match.seats[0]) ? 'Album full' : "Can't go higher"}
            </button>
            <button
              type="button"
              disabled={passed || lot.holder === 0 || !canRaise(match, 0)}
              onClick={() => setPassed(true)}
              className="min-h-20 rounded-3xl border border-white/20 text-lg font-black text-white active:scale-[0.97] disabled:opacity-40"
            >
              Pass
            </button>
          </div>
        ) : (
          <div className="grid w-full grid-cols-2 gap-2">
            {match.seats.map((seat, index) => {
              const can = canRaise(match, index);
              const holding = lot.holder === index;
              return (
                <button
                  key={index}
                  type="button"
                  disabled={!can}
                  aria-label={can ? `${seat.name}: bid $${lot.price + 1}` : `${seat.name}: ${holding ? 'winning' : 'out'}`}
                  onClick={() => { playHoverSound(soundOn); bid(index, lot.price + 1); }}
                  className={`min-h-24 rounded-3xl border-4 px-3 py-1 font-black active:scale-[0.97] ${can ? `${SEATS[index].fill} border-transparent text-black` : holding ? `${SEATS[index].ring} ${SEATS[index].text}` : 'border-white/10 text-zinc-400'}`}
                >
                  <span className="flex items-baseline justify-between gap-1 text-sm">
                    <span className="truncate">{seat.name}</span>
                    <span className="tabular-nums">${seat.cash} left</span>
                  </span>
                  <span className="block text-3xl leading-tight">{can ? `$${lot.price + 1}` : holding ? 'Winning' : 'Out'}</span>
                  <span className="block min-h-5 text-sm leading-5" aria-hidden="true">{openSlots(seat).map((slot) => ROLE_ICON[slot]).join('')}</span>
                </button>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}

/* ---------- The albums drop ---------- */

/**
 * Track by track, so every song you fought over gets its moment. The seven-day
 * sales week from the plan would take this screen's place: it needs only the
 * finished match, and songSales already says what each song brings.
 */
function Reveal({ play, soundOn, siteUrl, onAgain, onChange }: { play: Play; soundOn: boolean; siteUrl: () => string | null; onAgain: () => void; onChange: () => void }) {
  const { match } = play;
  const vsCpu = play.mode === 'computer';
  const [shown, setShown] = useState(0);
  const done = shown > BID_SLOTS.length;
  const visible = useVisible();
  const cheered = useRef(false);
  const result = useMemo(() => standings(match), [match]);
  const points = useMemo(() => talkingPoints(match), [match]);
  const totals = match.seats.map((seat) =>
    BID_SLOTS.slice(0, shown).reduce((sum, slot) => sum + (seat.album[slot.id] ? songSales(seat.album[slot.id]!.song, slot.id) : 0), 0),
  );
  const top = Math.max(1, ...totals);
  const best = Math.max(1, ...result.map((entry) => entry.units));
  const winners = result.filter((entry) => entry.place === 1);
  const margin = winners.length === 1 ? result[0].units - result[1].units : 0;

  useEffect(() => {
    if (done || !visible) return;
    const timer = setTimeout(() => setShown((count) => count + 1), shown === 0 ? 900 : shown === BID_SLOTS.length ? 700 : REVEAL_MS);
    return () => clearTimeout(timer);
  }, [shown, done, visible]);

  useEffect(() => {
    if (!done || cheered.current) return;
    cheered.current = true;
    countPlay('game-finished');
    if (vsCpu && winners[0].seat === CPU) playCrowdGaspSound(soundOn);
    else {
      playCrowdCheerSound(soundOn);
      playAirhornSound(soundOn);
    }
  }, [done, vsCpu, winners, soundOn]);

  const { toBeat } = play;
  const mine = albumSales(match.seats[0]);
  const [name, setName] = useState('');
  const [sent, setSent] = useState<string | null>(null);
  const challenge = async () => {
    const base = siteUrl();
    const link = base ? bidChallengeUrl(base, match, play.level, play.first, name) : null;
    if (!link) {
      setSent('Challenge links work once this is on the site.');
      return;
    }
    const outcome = await shareArtistResult(`I sold ${thousands(mine)} in a ${match.catalog.name} bidding war. Same songs, same rival. Beat it: ${link}`, null, '');
    if (outcome === 'shared' || outcome === 'copied') countPlay('challenge-sent');
    setSent(outcome === 'copied' ? 'Copied. Paste it in your group chat.' : outcome === 'failed' ? link : null);
  };

  const headline = winners.length > 1 ? 'Dead heat' : vsCpu ? (winners[0].seat === 0 ? 'You win' : `${winners[0].name} wins`) : `${winners[0].name} wins`;
  const columns = { gridTemplateColumns: `1.75rem repeat(${match.seats.length}, minmax(0, 1fr))` };

  return (
    <section aria-labelledby="drop-title" className="flex flex-1 flex-col gap-3">
      <header className="min-h-20 text-center" role="status">
        <h1 id="drop-title" className={`text-4xl font-black leading-none ${done && winners.length === 1 ? SEATS[winners[0].seat].text : 'text-white'}`}>{done ? headline : 'Track by track'}</h1>
        <p className="mt-1 text-base font-bold text-zinc-200">{done ? (margin > 0 ? `by ${thousands(margin)} sales` : 'Same sales') : shown > 0 ? slotName(BID_SLOTS[shown - 1].id) : 'The albums are out'}</p>
      </header>

      <div className="flex flex-col gap-2">
        {match.seats.map((seat, index) => (
          <div key={index}>
            <p className="flex items-baseline justify-between">
              <span className="truncate text-sm font-bold text-zinc-200">{seat.name}</span>
              <span className={`text-3xl font-black leading-none tabular-nums ${shown > 0 && totals[index] === top ? SEATS[index].text : 'text-white'}`}>{thousands(totals[index])}</span>
            </p>
            <span className="mt-1 block h-3 overflow-hidden rounded-full bg-white/10" aria-hidden="true">
              <span className={`block h-full rounded-full transition-[width] duration-700 ease-out ${SEATS[index].fill}`} style={{ width: `${(totals[index] / best) * 100}%` }} />
            </span>
          </div>
        ))}
      </div>

      <ol className="flex flex-col gap-1.5">
        {BID_SLOTS.map((slot, row) => {
          const on = row < shown;
          const values = match.seats.map((seat) => (seat.album[slot.id] ? songSales(seat.album[slot.id]!.song, slot.id) : 0));
          return (
            <li key={slot.id} className="grid items-center gap-1.5" style={columns}>
              <span className="text-xl" aria-hidden="true">{ROLE_ICON[slot.id]}</span>
              {match.seats.map((seat, index) => {
                const win = seat.album[slot.id];
                const wonRow = on && values[index] === Math.max(...values);
                return (
                  <span key={index} className={`flex gap-2 self-start rounded-xl border-2 p-1 ${on ? 'bid-pop' : 'opacity-25'} ${wonRow ? SEATS[index].ring : 'border-transparent'} ${match.seats.length > 2 ? 'flex-col items-center text-center' : 'items-center'}`}>
                    {win && <Sleeve song={win.song} look={lookOf(match, win.song)} className="aspect-square w-12 flex-shrink-0 rounded-lg" />}
                    <span className="w-full min-w-0">
                      <span className="block truncate text-[13px] font-bold text-zinc-200">{win?.song.title}</span>
                      <span className="block text-lg font-black leading-tight tabular-nums text-white">
                        {on ? thousands(values[index]) : '?'}
                        {on && win && !suits(win.song, slot.id) && <span className={`text-[13px] font-bold text-zinc-300 ${match.seats.length > 2 ? 'block' : 'ml-1'}`}>off slot</span>}
                      </span>
                    </span>
                  </span>
                );
              })}
            </li>
          );
        })}
      </ol>

      {done ? (
        <>
          {toBeat && (
            <p className="rounded-2xl bg-amber-300 p-3 text-center text-lg font-black text-black" role="status">
              {mine > toBeat.units ? `You beat ${toBeat.name} by ${thousands(mine - toBeat.units)}` : mine === toBeat.units ? `You tied ${toBeat.name}` : `${toBeat.name} still leads by ${thousands(toBeat.units - mine)}`}
            </p>
          )}
          {points && (
            <ul className="grid grid-cols-2 gap-2 text-center text-sm font-bold text-zinc-100">
              <li className={`rounded-2xl bg-white/[0.06] p-3 ${points.overpay ? '' : 'col-span-2'}`}>
                <span className="block text-2xl" aria-hidden="true">🥷</span>Steal: {songOf(match, points.steal.songId).title}, ${points.steal.price}
              </li>
              {points.overpay && (
                <li className="rounded-2xl bg-white/[0.06] p-3">
                  <span className="block text-2xl" aria-hidden="true">🤡</span>Overpaid: {songOf(match, points.overpay.songId).title}, ${points.overpay.price}
                </li>
              )}
            </ul>
          )}
          {vsCpu && (
            <div className="flex gap-2">
              <label className="min-w-0 flex-1">
                <span className="sr-only">Your name, for the challenge</span>
                <input
                  value={name}
                  maxLength={16}
                  placeholder="Your name"
                  autoComplete="off"
                  onChange={(event) => setName(event.target.value)}
                  className="min-h-14 w-full rounded-full border border-white/15 bg-white/[0.05] px-5 text-base font-bold text-white placeholder:text-zinc-400"
                />
              </label>
              <button type="button" onClick={() => void challenge()} className="min-h-14 flex-shrink-0 rounded-full bg-white px-5 text-base font-black text-black active:scale-[0.98]">Challenge a friend</button>
            </div>
          )}
          {sent && <p role="status" className="break-all text-center text-sm font-bold text-zinc-200">{sent}</p>}
          <button type="button" onClick={onAgain} className="mt-auto min-h-14 rounded-full bg-rose-400 text-lg font-black text-black active:scale-[0.98]">Run it back</button>
          <button type="button" onClick={onChange} className="min-h-12 rounded-full border border-white/15 text-base font-bold text-zinc-200">Change artist</button>
        </>
      ) : (
        <button type="button" onClick={() => setShown(BID_SLOTS.length + 1)} className="mt-auto min-h-12 rounded-full text-base font-bold text-zinc-300">Skip</button>
      )}
    </section>
  );
}
