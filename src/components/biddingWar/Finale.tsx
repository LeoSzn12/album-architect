'use client';

import { useEffect, useMemo, useRef, useState, type CSSProperties } from 'react';
import { shareArtistResult } from '@/lib/artistMode/artistShare';
import { playAirhornSound, playCrowdCheerSound, playCrowdGaspSound } from '@/lib/audioEngine';
import { challengeUrl, dare, entryOf, groupOf, ranked, reply, units, type Entry } from '@/lib/biddingWar/challenge';
import { countsToday, dailyNumber, dailyText, dayOf, loadLog, logDaily, marksOf, resultOf, saveLog, streakOf, todayKey } from '@/lib/biddingWar/daily';
import { loadName, saveName } from '@/lib/biddingWar/player';
import { GOLD_TIMES, SPOTS, albumSales, gotAway, isGold, revealOrder, songSales, standings, tierOf } from '@/lib/biddingWar/rules';
import { getAppleMusicUrl } from '@/lib/musicBridge';
import { countPlay } from '@/lib/playCounter';
import { SONG_CLIPS } from '@/lib/realMedia';
import { CPU, SEATS, TIERS, lookOf, useVisible, type Play } from './parts';
import { resultCard } from './shareCard';
import { Sleeve } from './Sleeve';
import { heardClip, type SongDeck } from './useSongDeck';

/** The race was on the screen all match, so the drop is a quick victory lap. */
const ROUND_MS = 1700;
const LAST_ROUND_MS = 2600;

/** Counts up to a number instead of jumping to it. */
function useCountUp(target: number, ms: number): number {
  const [value, setValue] = useState(target);
  const from = useRef(target);
  useEffect(() => {
    const start = from.current;
    const began = performance.now();
    let frame = 0;
    const step = (at: number) => {
      const part = Math.min(1, Math.max(0, (at - began) / ms));
      const next = Math.round(start + (target - start) * (1 - (1 - part) ** 3));
      from.current = next;
      setValue(next);
      if (part < 1) frame = requestAnimationFrame(step);
    };
    frame = requestAnimationFrame(step);
    return () => cancelAnimationFrame(frame);
  }, [target, ms]);
  return value;
}

const CONFETTI = Array.from({ length: 28 }, (_, index) => ({
  left: `${(index * 37) % 100}%`,
  background: ['#fcd34d', '#fb7185', '#38bdf8', '#a78bfa', '#34d399'][index % 5],
  animationDelay: `${(index % 9) * 0.12}s`,
  '--drift': `${((index * 53) % 80) - 40}px`,
}) as CSSProperties);

function SalesBar({ name, seat, value, most, line, big }: { name: string; seat: number; value: number; most: number; line: number; big: boolean }) {
  const shown = useCountUp(value, 900);
  return (
    <div>
      <p className="flex items-baseline gap-2.5">
        <span className={`font-black leading-none tabular-nums ${big ? 'text-5xl' : 'text-3xl'} ${shown >= line ? 'text-amber-300' : SEATS[seat].text}`}>{units(shown)}</span>
        <span className="truncate text-base font-bold text-zinc-200">{name}</span>
      </p>
      <span className={`mt-1.5 block overflow-hidden rounded-full bg-white/10 ${big ? 'h-8' : 'h-4'}`} aria-hidden="true">
        <span className={`block h-full rounded-full ${shown >= line ? 'bg-amber-300' : SEATS[seat].fill}`} style={{ width: `${(shown / most) * 100}%` }} />
      </span>
    </div>
  );
}

/** The albums drop: song by song, smallest first, toward the artist's real best week. */
export function Finale({ play, deck, soundOn, siteUrl, onDone, onAgain, onChange }: { play: Play; deck: SongDeck; soundOn: boolean; siteUrl: () => string | null; onDone: () => void; onAgain: () => void; onChange: () => void }) {
  const { match, toBeat } = play;
  const { artist, record } = match;
  const vsCpu = play.mode === 'computer';
  const visible = useVisible();
  const [round, setRound] = useState(0);
  const done = round > SPOTS;
  const result = useMemo(() => standings(match), [match]);
  const day = vsCpu ? dayOf(match.seed) : null;
  // Counts this one, which is written down when the result shows.
  const streak = useMemo(() => (day && countsToday(day, todayKey()) ? streakOf(logDaily(loadLog(), day, resultOf(match)), todayKey()) : 0), [day, match]);
  const winner = result[0];
  const tie = result[1].place === 1;
  // Your own album in a match against the computer, and the winner's at a table.
  const star = vsCpu ? 0 : winner.seat;
  const albums = useMemo(() => match.seats.map((seat) => [...Array.from({ length: SPOTS - seat.album.length }, () => null), ...revealOrder(match, seat)]), [match]);
  const totals = albums.map((album) => album.slice(0, round).reduce((sum, win) => sum + (win ? songSales(match, win.song) : 0), 0));
  const most = Math.max(record.units * 1.15, winner.units * 1.04);
  const spotlight = round >= 1 && round <= SPOTS ? albums[star][round - 1] : null;

  // Each song plays as its sales come in.
  const { play: playSong } = deck;
  const lead = vsCpu ? (spotlight?.song ?? null) : null;
  const tableSong = useMemo(() => {
    if (vsCpu || round < 1 || round > SPOTS) return null;
    const songs = albums.flatMap((album) => (album[round - 1] ? [album[round - 1]!.song] : []));
    return songs.length ? songs.reduce((best, song) => (songSales(match, song) > songSales(match, best) ? song : best)) : null;
  }, [vsCpu, round, albums, match]);
  const now = lead ?? tableSong;
  useEffect(() => {
    if (now) void playSong(now);
  }, [now, playSong]);

  useEffect(() => {
    if (done || !visible) return;
    const timer = setTimeout(() => setRound((count) => count + 1), round === 0 ? 900 : round === SPOTS ? LAST_ROUND_MS : ROUND_MS);
    return () => clearTimeout(timer);
  }, [round, done, visible]);

  const mine = albumSales(match, match.seats[0]);
  const starUnits = albumSales(match, match.seats[star]);
  const outsold = starUnits >= record.units;
  const cheered = useRef(false);
  useEffect(() => {
    if (!done || cheered.current) return;
    cheered.current = true;
    countPlay('game-finished');
    if (toBeat) countPlay('dare-finished');
    if (day && countsToday(day, todayKey())) {
      const log = loadLog();
      const next = logDaily(log, day, resultOf(match));
      const days = streakOf(next, todayKey());
      if (next !== log) {
        saveLog(next);
        countPlay('daily-finished');
        if (days === 2) countPlay('streak-2');
        if (days === 7) countPlay('streak-7');
      }
    }
    onDone();
    if (outsold) {
      playAirhornSound(soundOn);
      playCrowdCheerSound(soundOn);
    } else if (vsCpu && winner.seat === CPU) playCrowdGaspSound(soundOn);
    else playCrowdCheerSound(soundOn);
  }, [done, outsold, vsCpu, winner, soundOn, onDone, toBeat, day, match]);

  // The picture for the group chat is drawn ahead, because a phone only opens its share sheet right after a tap.
  const picture = useRef<Promise<Blob | null> | null>(null);
  useEffect(() => {
    if (done && vsCpu) picture.current ??= resultCard(match, { address: siteUrl(), day }).catch(() => null);
  }, [done, vsCpu, match, siteUrl, day]);

  const [tab, setTab] = useState(star);
  const [name, setName] = useState(() => loadName().slice(0, 16));
  const [sent, setSent] = useState<string | null>(null);
  const challenge = async () => {
    const base = siteUrl();
    const words = toBeat ? reply(match, toBeat) : day ? dailyText(match, day, play.tries, units) : dare(match);
    const link = base ? challengeUrl(base, match, play.level, name, play.tries, toBeat ? groupOf(toBeat) : []) : null;
    if (!link) {
      setSent(`"${words}" The link works once this is on the site.`);
      return;
    }
    const outcome = await shareArtistResult(`${words}${day && !toBeat ? '\n' : ' '}${link}`, await (picture.current ?? null), 'first-week.png');
    if (outcome === 'shared' || outcome === 'copied') countPlay(toBeat ? 'reply-sent' : 'challenge-sent');
    setSent(outcome === 'copied' ? 'Copied. Paste it in your group chat.' : outcome === 'failed' ? link : null);
  };

  // Everyone who has played these songs, from the friend's link, and you.
  const me: Entry = { ...entryOf(match, name, play.tries), name: 'You' };
  const table = toBeat ? ranked([...groupOf(toBeat).filter((entry) => !name.trim() || entry.name.toLowerCase() !== name.trim().toLowerCase()), me]) : [];
  const ahead = toBeat !== null && mine >= toBeat.units;
  const shareLabel = toBeat ? (ahead ? `Send it back to ${toBeat.name}` : `Send ${toBeat.name} your score`) : day ? `Share daily #${dailyNumber(day)}` : outsold ? 'Dare a friend to beat it' : 'Dare a friend';

  const missed = vsCpu ? gotAway(match, 0) : null;
  const starName = vsCpu ? 'You' : match.seats[star].name;
  const gap = Math.abs(starUnits - record.units);
  const headline = tie && !vsCpu ? 'Dead heat' : outsold ? `${starName} outsold ${artist.name}` : gap < record.units * 0.1 ? 'So close' : vsCpu ? `${artist.name} survives` : `${starName} wins`;
  const versus = vsCpu ? (tie ? `Tied with ${match.seats[CPU].name}` : winner.seat === 0 ? `You beat ${match.seats[CPU].name}` : `${match.seats[CPU].name} beat you`) : null;

  return (
    <section aria-labelledby="drop-title" className="flex flex-1 flex-col gap-4">
      {done && outsold && (
        <span aria-hidden="true" className="pointer-events-none fixed inset-0 z-10 overflow-hidden">
          {CONFETTI.map((style, index) => <span key={index} className="bid-fall absolute top-0 h-4 w-2.5 rounded-sm" style={style} />)}
        </span>
      )}
      <header className="flex min-h-24 flex-col justify-center text-center" role="status">
        <h1 id="drop-title" className={`text-balance text-4xl font-black leading-none ${done && outsold ? 'text-amber-300' : 'text-white'}`}>{done ? headline : 'First week sales'}</h1>
        {done && <p className="mt-2 text-lg font-bold text-zinc-200">{outsold ? `by ${units(gap)}` : `${units(gap)} short of ${artist.name}`}</p>}
      </header>

      <div className="relative flex flex-col gap-4 pt-12">
        <span className="pointer-events-none absolute bottom-0 top-0 z-[1] w-1 rounded-full bg-amber-300" style={{ left: `calc(${(record.units / most) * 100}% - 2px)` }} aria-hidden="true" />
        <p className="absolute top-0 z-[1] whitespace-nowrap pr-2 text-right text-base font-black leading-tight text-amber-300" style={{ right: `${100 - (record.units / most) * 100}%` }}>
          {artist.name} {units(record.units)}
          <span className="block text-sm font-bold">{record.album}, {record.year}</span>
        </p>
        {match.seats.map((seat, index) => <SalesBar key={index} name={seat.name} seat={index} value={totals[index]} most={most} line={record.units} big={vsCpu ? index === 0 : match.seats.length < 3} />)}
      </div>

      {!done && (
        <>
          <div className="flex flex-1 flex-col items-center justify-center gap-3 text-center">
            {round > 0 && (
              <div key={round} className="bid-flip grid w-full justify-items-center gap-2" style={{ gridTemplateColumns: `repeat(${vsCpu ? 1 : match.seats.length}, minmax(0, 1fr))` }}>
                {albums.map((album, index) => {
                  const win = album[round - 1];
                  if (!win || (vsCpu && index !== 0)) return null;
                  return (
                    <span key={index} className="flex w-full flex-col items-center gap-1.5">
                      <Sleeve song={win.song} look={lookOf(match, win.song)} className={`aspect-square rounded-2xl ${vsCpu ? 'w-[min(48vw,12rem)]' : 'w-full max-w-36'}`} />
                      <span className={`w-full truncate font-black text-white ${vsCpu ? 'text-2xl' : 'text-sm'}`}>{win.song.title}</span>
                      <span className={`font-black leading-none tabular-nums ${vsCpu ? 'text-5xl' : match.seats.length > 3 ? 'text-lg' : 'text-2xl'} ${SEATS[index].text}`}>+{units(songSales(match, win.song))}</span>
                    </span>
                  );
                })}
              </div>
            )}
          </div>
          <button type="button" onClick={() => { deck.stop(); setRound(SPOTS + 1); }} className="mt-auto min-h-12 rounded-full text-base font-bold text-zinc-300">Skip</button>
        </>
      )}

      {done && (
        <>
          {toBeat && (
            <p className="rounded-2xl bg-white p-3 text-center text-lg font-black text-black" role="status">
              {mine > toBeat.units ? `You beat ${toBeat.name} by ${units(mine - toBeat.units)}` : mine === toBeat.units ? `You tied ${toBeat.name}` : `${toBeat.name} still leads by ${units(toBeat.units - mine)}`}
              {play.tries > 1 && ` · try ${play.tries}`}
            </p>
          )}
          {table.length > 0 && (
            <ol className="flex flex-col gap-1" aria-label="Everyone who played these songs">
              {table.map((entry, at) => (
                <li key={`${at}-${entry.name}`} className={`flex items-center gap-3 rounded-xl px-3 py-2 text-base font-black ${entry.name === 'You' ? 'bg-rose-400 text-black' : 'bg-white/[0.06] text-white'}`}>
                  <span className="w-5 tabular-nums">{1 + table.filter((other) => other.units > entry.units).length}</span>
                  <span className="min-w-0 flex-1 truncate">{entry.name}</span>
                  <span className="tabular-nums">{units(entry.units)}</span>
                </li>
              ))}
            </ol>
          )}
          {day && (
            <p className="text-center text-base font-black text-white">
              <span className="text-2xl tracking-widest">{marksOf(match)}</span>
              <span className="block pt-1 text-zinc-200">Daily #{dailyNumber(day)}{play.tries > 1 ? `, try ${play.tries}. Your first counts` : streak > 1 ? ` · 🔥 ${streak} days` : '. New artist tomorrow'}</span>
            </p>
          )}

          <div className="flex flex-col gap-2">
            {vsCpu && match.seats[0].album.length > 0 && (
              <>
                <button type="button" onClick={() => void challenge()} className="min-h-16 rounded-full bg-rose-400 px-4 text-xl font-black text-black active:scale-[0.98]">{shareLabel}</button>
                <label className="flex min-h-12 items-center gap-2 rounded-full border border-white/15 bg-white/[0.05] px-5 text-base font-bold text-zinc-300">
                  From
                  <span className="sr-only">: your name, for the link</span>
                  <input value={name} maxLength={16} placeholder="Your name" autoComplete="off" onChange={(event) => { setName(event.target.value); saveName(event.target.value); }} className="min-h-12 w-full min-w-0 bg-transparent font-bold text-white placeholder:text-zinc-400 focus:outline-none" />
                </label>
              </>
            )}
            {sent && <p role="status" className="select-text break-words text-center text-sm font-bold text-zinc-200">{sent}</p>}
            <button type="button" onClick={onAgain} className={`min-h-14 rounded-full text-lg font-black active:scale-[0.98] ${vsCpu ? 'bg-white text-black' : 'bg-rose-400 text-black'}`}>Run it back</button>
          </div>

          {versus && <p className={`text-center text-lg font-black ${winner.seat === 0 && !tie ? 'text-white' : 'text-sky-300'}`}>{versus}</p>}

          <div className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${match.seats.length}, minmax(0, 1fr))` }} role="group" aria-label="Whose album">
            {match.seats.map((seat, index) => (
              <button key={index} type="button" aria-pressed={tab === index} onClick={() => setTab(index)} className={`min-h-11 truncate rounded-full px-2 text-sm font-black ${tab === index ? `${SEATS[index].fill} text-black` : 'bg-white/[0.06] text-zinc-200'}`}>
                {seat.name}
              </button>
            ))}
          </div>
          <ol className="flex flex-col gap-1.5" aria-label={SONG_CLIPS ? 'Songs, tap to listen' : 'Songs, tap to hear one on Apple Music'}>
            {revealOrder(match, match.seats[tab]).reverse().map((win) => {
              const on = deck.playing?.id === win.song.id;
              const row = `flex w-full items-center gap-3 rounded-2xl p-1.5 pr-3 text-left ${on ? 'bg-white/15' : 'bg-white/[0.05]'}`;
              const inside = (
                  <>
                    <span className="relative block h-12 w-12 flex-shrink-0">
                      <Sleeve song={win.song} look={lookOf(match, win.song)} className="h-full w-full rounded-lg" />
                      <span className="absolute inset-0 flex items-center justify-center text-lg text-white [text-shadow:0_0_6px_#000,0_0_2px_#000]" aria-hidden="true">{SONG_CLIPS ? (on ? '❚❚' : '▶') : ''}</span>
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-base font-black text-white">{win.song.title}</span>
                      <span className="flex items-center gap-2 text-sm font-bold text-zinc-300">
                        ${win.price}
                        <span className={`rounded px-1.5 text-xs font-black ${TIERS[tierOf(match, win.song)].className}`}>{isGold(match, win.song) ? `GOLD ×${GOLD_TIMES}` : TIERS[tierOf(match, win.song)].label}</span>
                        {win.byEar && !(vsCpu && tab === CPU) && <span title="Bought before the name showed">{heardClip(win.song.id) ? '👂' : '🎲'}</span>}
                      </span>
                    </span>
                    <span className="text-xl font-black tabular-nums text-white">{units(songSales(match, win.song))}</span>
                  </>
              );
              return (
                <li key={win.song.id}>
                  {SONG_CLIPS ? (
                    <button type="button" aria-label={`${on ? 'Stop' : 'Play'} ${win.song.title}`} onClick={() => (on ? deck.stop() : void deck.play(win.song))} className={row}>{inside}</button>
                  ) : (
                    <a href={getAppleMusicUrl(win.song)} target="_blank" rel="noopener noreferrer" aria-label={`Hear ${win.song.title} on Apple Music`} className={row}>{inside}<span className="text-sm text-zinc-400" aria-hidden="true">↗</span></a>
                  )}
                </li>
              );
            })}
          </ol>
          {missed && (
            <p className="rounded-2xl bg-white/[0.06] p-3 text-center text-base font-bold text-zinc-100">
              😭 Got away: {missed.song.title}, {units(songSales(match, missed.song))}{missed.sale.holder === null ? '' : `, sold for $${missed.sale.price}`}
            </p>
          )}

          <button type="button" onClick={onChange} className="min-h-12 rounded-full border border-white/15 text-base font-bold text-zinc-200">Change artist</button>
          <p className="text-center text-xs text-zinc-400">{artist.name}&apos;s number is real: first week in the U.S. Yours are game numbers. Fan-made, not affiliated with any artist or label.</p>
        </>
      )}
    </section>
  );
}
