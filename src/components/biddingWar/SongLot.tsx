'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { ArtistSong } from '@/lib/artistMode/types';
import { findSongCover } from '@/components/artistMode/useCover';
import { playCrowdCheerSound, playDraftLockSound, playHoverSound } from '@/lib/audioEngine';
import { units } from '@/lib/biddingWar/challenge';
import { WORTH_SHOWS, closesAt, nameSteps } from '@/lib/biddingWar/media';
import { GOLD_TIMES, albumSales, bid, canBid, current, dropsLeft, hammer, isFull, isGold, maxBid, openSpots, songSales, SPOTS, tierOf, toPay, wouldAdd, type Match, type Sale } from '@/lib/biddingWar/rules';
import { hearsAt, hunch, limitFor, thinkingTime } from '@/lib/biddingWar/rival';
import { REAL_COVERS, SONG_CLIPS } from '@/lib/realMedia';
import { CPU, NameTiles, Race, SEATS, Seats, Songs, TIERS, Vinyl, lookOf, useVisible, type Play } from './parts';
import { Sleeve } from './Sleeve';
import type { SongDeck, SongSound } from './useSongDeck';

/** Seconds to make the first bid, and seconds to answer one. */
const LISTEN = 8;
const ANSWER = 3.5;
const SLOW_LISTEN = 14;
const SLOW_ANSWER = 9;
const SOLD_MS = 2200;
const TICK_MS = 100;

interface Clock {
  elapsed: number;
  deadline: number;
  span: number;
}

/** A smash for $4 or less, by a person. */
const isSteal = (match: Match, sale: Sale, song: ArtistSong, vsCpu: boolean) =>
  sale.holder !== null && !(vsCpu && sale.holder === CPU) && sale.price <= 4 && tierOf(match, song) === 'smash';

/** One song: it plays, its name turns over letter by letter, and the last bid takes it. */
export function SongLot({ play, deck, soundOn, onSold, onNext }: { play: Play; deck: SongDeck; soundOn: boolean; onSold: (match: Match) => void; onNext: (match: Match) => void }) {
  const { level, slow } = play;
  const vsCpu = play.mode === 'computer';
  const start = play.match;
  const song = current(start)!;
  const gold = isGold(start, song);
  const answer = slow ? SLOW_ANSWER : ANSWER;
  const listen = slow ? SLOW_LISTEN : LISTEN;

  const [match, setMatch] = useState(start);
  const [clock, setClock] = useState<Clock>({ elapsed: 0, deadline: listen, span: listen });
  const [sound, setSound] = useState<SongSound | null>(null);
  const [passed, setPassed] = useState(false);
  const [sale, setSale] = useState<(Sale & { back: number }) | null>(null);
  const visible = useVisible();
  const rival = useMemo(
    () => (vsCpu ? { hears: hearsAt(start, song, level), limit: limitFor(start, CPU, song, level), opens: hunch(start, CPU, song, level, false), follows: hunch(start, CPU, song, level, true) } : null),
    [vsCpu, start, song, level],
  );

  /** The running state. The screen shows a copy of it, ten times a second. */
  const live = useRef({ match: start, elapsed: 0, deadline: listen, span: listen, cpuAt: null as number | null, last: 0, started: false, heard: false, passed: false, over: false });

  /** When the computer will bid next, if it will. */
  const planRival = useCallback(() => {
    const now = live.current;
    now.cpuAt = null;
    if (!rival || !canBid(now.match, CPU)) return;
    const { price, holder } = now.match.lot;
    const ready = now.elapsed + thinkingTime(price, Math.max(1, rival.limit), Math.random);
    if ((holder === null ? rival.opens : rival.follows) > price && ready + 0.8 < rival.hears) now.cpuAt = ready + 0.8;
    else if (rival.limit > price) now.cpuAt = Math.max(ready, rival.hears + 0.3);
  }, [rival]);

  const place = useCallback(
    (seat: number) => {
      const now = live.current;
      if (now.over || !now.started || !canBid(now.match, seat)) return;
      now.match = bid(now.match, seat, nameSteps(now.elapsed) === 0);
      const contested = now.match.seats.some((_, index) => canBid(now.match, index) && !(vsCpu && index === 0 && now.passed));
      now.deadline = contested ? closesAt(now.elapsed, answer) : now.elapsed + 1;
      now.span = now.deadline - now.elapsed;
      planRival();
      playHoverSound(soundOn);
      setMatch(now.match);
      setClock({ elapsed: now.elapsed, deadline: now.deadline, span: now.span });
    },
    [answer, planRival, soundOn, vsCpu],
  );

  const letGo = () => {
    const now = live.current;
    if (now.over || !now.started || !rival) return;
    now.passed = true;
    setPassed(true);
    if (now.match.lot.holder === CPU || rival.limit < 1 || !canBid(now.match, CPU)) now.deadline = now.elapsed + 0.5;
    else now.cpuAt = now.elapsed + 0.5;
  };

  const finish = useCallback(() => {
    const now = live.current;
    now.over = true;
    const back = now.match.lot.price - toPay(now.match.lot, now.heard);
    const next = hammer(now.match, now.heard);
    const last = { ...next.sales[next.sales.length - 1], back };
    now.match = next;
    setMatch(next);
    setSale(last);
    onSold(next);
    playDraftLockSound(soundOn);
    if (isSteal(next, last, song, vsCpu)) playCrowdCheerSound(soundOn);
  }, [onSold, soundOn, song, vsCpu]);

  // The song starts, then the clock does.
  const { play: playSong, hold } = deck;
  useEffect(() => {
    let gone = false;
    void playSong(song).then((kind) => {
      if (gone || !kind) return;
      live.current.last = performance.now();
      live.current.started = true;
      live.current.heard = kind === 'clip';
      planRival();
      setSound(kind);
      // Fetched out of sight, so the cover is there the moment the name is, and never before.
      if (REAL_COVERS) void findSongCover(song).then((url) => { if (url) new Image().src = url; });
    });
    return () => {
      gone = true;
    };
  }, [playSong, song, planRival]);

  useEffect(() => hold(!visible), [hold, visible]);

  useEffect(() => {
    if (!visible || sale) return;
    live.current.last = performance.now();
    const timer = setInterval(() => {
      const now = live.current;
      if (!now.started || now.over) return;
      const at = performance.now();
      now.elapsed += Math.min(0.4, (at - now.last) / 1000);
      now.last = at;
      if (now.elapsed >= now.deadline) {
        finish();
        return;
      }
      if (now.cpuAt !== null && now.elapsed >= now.cpuAt) place(CPU);
      setClock({ elapsed: now.elapsed, deadline: now.deadline, span: now.span });
    }, TICK_MS);
    return () => clearInterval(timer);
  }, [visible, sale, finish, place]);

  useEffect(() => {
    if (!sale || !visible) return;
    const timer = setTimeout(() => onNext(match), SOLD_MS);
    return () => clearTimeout(timer);
  }, [sale, visible, match, onNext]);

  const { lot } = match;
  const me = match.seats[0];
  const left = Math.max(0, clock.deadline - clock.elapsed);
  const steps = nameSteps(clock.elapsed);

  if (sale) {
    const buyer = sale.holder === null ? null : SEATS[sale.holder];
    const tier = TIERS[tierOf(match, song)];
    const steal = isSteal(match, sale, song, vsCpu);
    // A full album keeps its best five, so someone's song may have just gone.
    const before = sale.holder === null || !isFull(start.seats[sale.holder]) ? null : start.seats[sale.holder].album;
    const out = before && sale.holder !== null ? (before.find((win) => !match.seats[sale.holder!].album.includes(win))?.song ?? song) : null;
    return (
      <>
        {vsCpu && <Seats match={match} holder={sale.holder} />}
        <Race match={match} seats={[]} />
        <button type="button" onClick={() => onNext(match)} aria-label="Next song" className="flex flex-1 flex-col items-center justify-center gap-4 text-center">
          <span className="relative block w-[min(58vw,15rem)]">
            <Sleeve song={song} look={lookOf(match, song)} className="bid-flip aspect-square w-full rounded-2xl shadow-2xl" />
            <span className={`bid-stamp absolute -bottom-3 -right-4 rounded-lg px-3 py-1 text-2xl font-black ${tier.className}`}>{gold ? `GOLD ×${GOLD_TIMES}` : tier.label}</span>
          </span>
          <span className="mt-2 block text-balance text-3xl font-black leading-tight text-white" role="status">{song.title}</span>
          <span className={`block text-4xl font-black leading-none ${buyer?.text ?? 'text-zinc-400'}`}>
            {sale.holder === null ? 'No takers' : vsCpu && sale.holder === 0 ? `${steal ? 'Stolen' : 'Yours'} for $${sale.price}` : `${match.seats[sale.holder].name}, $${sale.price}`}
          </span>
          <span className="block text-2xl font-black leading-none tabular-nums text-white">{units(songSales(match, song))} sales</span>
          {out && (
            <span className="flex items-center gap-2 text-base font-bold text-zinc-300">
              <Sleeve song={out} look={lookOf(match, out)} className="h-9 w-9 rounded-md opacity-50 grayscale" />
              {out === song ? 'Not in the best 5' : `${out.title} is out`}
            </span>
          )}
          {sale.byEar && !(vsCpu && sale.holder === CPU) && (
            <span className="block rounded-full bg-white/10 px-4 py-1.5 text-base font-black text-white">{sound === 'clip' ? `👂 By ear${sale.back > 0 ? `, $${sale.back} back` : ''}` : '🎲 Blind buy'}</span>
          )}
        </button>
      </>
    );
  }

  const mustBuy = vsCpu && dropsLeft(match) <= openSpots(me);
  const holding = lot.holder === null ? null : match.seats[lot.holder];
  // Before this, only someone who knows the song knows what it's worth.
  const worthOut = clock.elapsed >= WORTH_SHOWS;
  const adds = vsCpu ? wouldAdd(match, 0, song) : songSales(match, song);
  const total = albumSales(match, me);
  const crosses = vsCpu && worthOut && total < match.record.units && total + adds >= match.record.units;
  const wanting = worthOut ? match.seats.flatMap((seat, index) => ((vsCpu ? index === 0 && !passed : true) && maxBid(seat) > 0 ? [index] : [])) : [];
  return (
    <>
      {vsCpu && <Seats match={match} holder={lot.holder} note={(seat) => (seat === CPU && rival && maxBid(match.seats[CPU]) > 0 ? (clock.elapsed >= rival.hears ? '💡' : SONG_CLIPS ? '🎧' : '🤔') : null)} />}
      <Race match={match} song={song} seats={wanting} />
      <Songs match={start} at={start.sales.length} />
      <section aria-label="The song playing" className={`flex flex-1 flex-col items-center gap-3 ${gold ? 'bid-gold' : ''}`}>
        <div className="flex w-full flex-1 flex-col items-center justify-center gap-3">
          <span className={`relative block ${vsCpu ? 'w-[min(46vw,12rem,23vh)]' : 'w-[min(36vw,9rem,17vh)]'} aspect-square`}>
            <Vinyl color={lot.holder === null ? '#ffffff' : SEATS[lot.holder].hex} spinning={visible && sound !== null} gold={gold} />
            {worthOut && (
              <span className="absolute inset-x-0 -bottom-2 flex justify-center">
              <span className={`bid-stamp whitespace-nowrap rounded-lg px-2.5 py-1 text-2xl font-black tabular-nums shadow-lg ${crosses || gold ? 'bg-amber-300 text-black' : adds > 0 ? 'bg-white text-black' : 'bg-zinc-700 text-white'}`}>
                {adds > 0 ? `${crosses ? '🏆 ' : ''}+${units(adds)}` : 'Too small'}
              </span>
              </span>
            )}
          </span>
          <NameTiles title={song.title} steps={steps} />
          <p key={lot.price} className={`bid-pop text-center font-black leading-none ${lot.holder !== null ? `text-4xl ${SEATS[lot.holder].text}` : gold && !crosses ? 'text-[1.7rem] text-amber-300' : 'text-4xl text-white'}`} role="status">
            {holding ? `${holding.name} $${lot.price}` : mustBuy && !gold ? 'You need this one' : crosses ? 'This one does it' : gold ? 'Gold record. Sells double' : worthOut && adds > 0 ? 'Want it?' : 'Know it?'}
          </p>
        </div>
        {/* On a short screen the buttons stay in reach, over the record if they have to be. */}
        <div className="sticky bottom-0 z-10 -mb-2 flex w-full flex-col gap-3 bg-[#08080c] pb-2 pt-1">
        <span className="block h-3 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <span className={`block h-full rounded-full transition-[width] duration-100 ease-linear ${lot.holder === null ? 'bg-white' : SEATS[lot.holder].fill}`} style={{ width: `${Math.min(100, (left / clock.span) * 100)}%` }} />
        </span>
        {vsCpu ? (
          <div className="grid w-full grid-cols-[1fr_5.5rem] gap-2">
            <button
              type="button"
              disabled={passed || !canBid(match, 0) || sound === null}
              onClick={() => place(0)}
              className="min-h-20 rounded-3xl bg-rose-400 text-4xl font-black text-black active:scale-[0.97] disabled:bg-white/10 disabled:text-2xl disabled:text-zinc-200"
            >
              {lot.holder === 0 ? `Yours in ${Math.max(1, Math.ceil(left))}` : passed ? 'Let it go' : canBid(match, 0) ? `Bid $${lot.price + 1}` : 'Out of money'}
            </button>
            <button type="button" disabled={passed || lot.holder === 0 || sound === null} onClick={letGo} className="min-h-20 rounded-3xl border border-white/20 text-lg font-black text-white active:scale-[0.97] disabled:opacity-40">
              Skip
            </button>
          </div>
        ) : (
          <div className="grid w-full grid-cols-2 gap-2">
            {match.seats.map((seat, index) => {
              const can = canBid(match, index) && sound !== null;
              const winning = lot.holder === index;
              return (
                <button
                  key={index}
                  type="button"
                  disabled={!can}
                  aria-label={can ? `${seat.name}: bid $${lot.price + 1}` : `${seat.name}: ${winning ? 'winning' : 'out'}`}
                  onClick={() => place(index)}
                  className={`min-h-[5.5rem] rounded-3xl border-4 px-3 py-1.5 text-left font-black active:scale-[0.97] ${winning ? `${SEATS[index].ring} ${SEATS[index].text} bg-white/10` : can ? `${SEATS[index].fill} border-transparent text-black` : 'border-white/10 text-zinc-400'}`}
                >
                  <span className="flex justify-between gap-1 text-base"><span className="truncate">{seat.name}</span><span className="tabular-nums">${seat.cash}</span></span>
                  <span className="block text-3xl leading-tight">{maxBid(seat) < 1 ? 'Done' : winning ? `In ${Math.max(1, Math.ceil(left))}` : can ? `$${lot.price + 1}` : 'Out'}</span>
                  <span className="flex gap-1.5" aria-hidden="true">
                    {Array.from({ length: SPOTS }, (_, spot) => <span key={spot} className={`h-2.5 w-2.5 rounded-full border-2 border-current ${spot < seat.album.length ? 'bg-current' : ''}`} />)}
                  </span>
                </button>
              );
            })}
          </div>
        )}
        </div>
      </section>
    </>
  );
}
