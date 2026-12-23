'use client';

import { useEffect, useRef, useState } from 'react';
import { NameTiles, Vinyl, useVisible } from '@/components/biddingWar/parts';
import type { SongDeck } from '@/components/biddingWar/useSongDeck';
import { playCrowdCheerSound } from '@/lib/audioEngine';
import { EAR_PRICE, roleFit, songPrice } from '@/lib/artistMode/rules';
import type { ArtistRoleId, ArtistSong } from '@/lib/artistMode/types';
import { SongCover } from './SongCover';

/** Seconds to name the song in your head and grab it. */
const EAR_SECONDS = 7;
const TICK_MS = 100;
const REVEAL_MS = 2600;

/**
 * Opens a round: one song from your hand plays with its name hidden. Grab it
 * for EAR_PRICE, or let it go and see the whole hand at the usual prices. A
 * song with no clip is skipped, since nobody can know it by ear.
 */
export function EarRound({ song, role, deck, soundOn, disabled, onGrab, onPass }: {
  song: ArtistSong;
  role: ArtistRoleId;
  deck: SongDeck;
  soundOn: boolean;
  disabled: boolean;
  onGrab: () => void;
  onPass: () => void;
}) {
  const [left, setLeft] = useState(EAR_SECONDS);
  const [playing, setPlaying] = useState(false);
  const [taken, setTaken] = useState(false);
  const visible = useVisible();
  const { play, stop, hold } = deck;
  // The newest way out, so the clock and the song don't start again when the screen redraws.
  const leave = useRef({ onGrab, onPass });
  useEffect(() => {
    leave.current = { onGrab, onPass };
  }, [onGrab, onPass]);

  useEffect(() => {
    let gone = false;
    void play(song).then((sound) => {
      if (gone) return;
      if (sound) setPlaying(true);
      else leave.current.onPass();
    });
    return () => {
      gone = true;
      stop();
    };
  }, [play, stop, song]);
  // Only once it plays: before that, the player still holds the last song.
  useEffect(() => {
    if (playing) hold(!visible);
  }, [hold, playing, visible]);

  useEffect(() => {
    if (!playing || taken || !visible) return;
    const timer = setInterval(() => setLeft((seconds) => Math.max(0, seconds - TICK_MS / 1000)), TICK_MS);
    return () => clearInterval(timer);
  }, [playing, taken, visible]);
  useEffect(() => {
    if (left <= 0 && !taken) leave.current.onPass();
  }, [left, taken]);
  useEffect(() => {
    if (!taken || !visible) return;
    const timer = setTimeout(() => leave.current.onGrab(), REVEAL_MS);
    return () => clearTimeout(timer);
  }, [taken, visible]);

  const price = songPrice(song);
  const saved = price - EAR_PRICE;
  const suits = roleFit(song, role);

  if (taken) {
    return (
      <button type="button" onClick={onGrab} aria-label="Next slot" className="flex min-h-[50vh] flex-col items-center justify-center gap-3 text-center">
        <SongCover song={song} className="bid-flip aspect-square w-[min(56vw,14rem)] rounded-2xl shadow-2xl" />
        <span className="mt-2 text-balance text-3xl font-black leading-tight text-white" role="status">{song.title}</span>
        <span className="text-4xl font-black leading-none text-rose-300">Yours for ${EAR_PRICE}</span>
        <span className="rounded-full bg-white/10 px-4 py-1.5 text-base font-black text-white">
          {suits >= 4 ? (saved > 0 ? `👂 Worth $${price}` : '👂 By ear') : '⚠️ A stretch here'}
        </span>
      </button>
    );
  }

  return (
    <section aria-label="Mystery song" className="flex min-h-[44vh] flex-col items-center justify-center gap-4 pb-14">
        <span className="block aspect-square w-[min(48vw,12rem,21vh)]">
          <Vinyl color="#fda4af" spinning={visible && playing} />
        </span>
        <NameTiles title={song.title} steps={0} />
        <p className="text-4xl font-black leading-none text-white">Know it?</p>
      {/* Always in reach of a thumb, on any size of phone. */}
      <div className="pb-safe fixed inset-x-0 bottom-0 z-20 bg-[#08080c]/95 px-4 pt-2 backdrop-blur">
        <div className="mx-auto flex w-full max-w-xl flex-col gap-3">
        <span className="block h-3 w-full overflow-hidden rounded-full bg-white/10" aria-hidden="true">
          <span className="block h-full rounded-full bg-rose-400 transition-[width] duration-100 ease-linear" style={{ width: `${(left / EAR_SECONDS) * 100}%` }} />
        </span>
        <div className="grid w-full grid-cols-[1fr_6.5rem] gap-2">
          <button
            type="button"
            disabled={!playing || disabled}
            onClick={() => {
              setTaken(true);
              if (saved >= 2 && suits >= 4) playCrowdCheerSound(soundOn);
            }}
            className="min-h-24 rounded-3xl bg-rose-400 text-4xl font-black text-black active:scale-[0.97] disabled:bg-white/10 disabled:text-zinc-400"
          >
            Grab it ${EAR_PRICE}
          </button>
          <button type="button" disabled={disabled} onClick={onPass} className="min-h-24 rounded-3xl border border-white/20 text-lg font-black leading-tight text-white active:scale-[0.97] disabled:opacity-40">
            See all songs
          </button>
        </div>
        </div>
      </div>
    </section>
  );
}
