'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { albumQuery } from '@/lib/artistMode/albumCover';
import type { ArtistSong } from '@/lib/artistMode/types';
import { getAudioContext } from '@/lib/audioEngine';
import { BEAT_RATE, makeBeatGently } from '@/lib/biddingWar/beat';
import { lookupPreview } from '@/lib/previewLookup';
import { SONG_CLIPS } from '@/lib/realMedia';

export type SongSound = 'clip' | 'beat';

/** Clip addresses found this visit, so a song is never looked up twice. */
const found = new Map<string, Promise<string | null>>();
const beats = new Map<string, Promise<Float32Array<ArrayBuffer>>>();
function beatFor(song: ArtistSong) {
  const beat = beats.get(song.id) ?? makeBeatGently(song);
  beats.set(song.id, beat);
  return beat;
}
/** Lookups in a row that found nothing. After a few with no clip at all, clips can't be reached here. */
let misses = 0;
let anyClip = false;
const GIVE_UP = 3;

/** A tiny silent sound, played in the first tap so the phone lets later songs start by themselves. */
const SILENCE = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAAAAAAAAAAAAAA==';
/** The longest a song waits for its clip before the beat starts instead. */
const PATIENCE_MS = 1800;

/** Songs whose real clip has played this visit. */
const heard = new Set<string>();
export const heardClip = (id: string) => heard.has(id);
/** Songs that made any sound this visit: a clip, or a stand-in beat. */
const sounded = new Set<string>();
export const wasPlayed = (id: string) => sounded.has(id);

const reachable = () => SONG_CLIPS && (anyClip || misses < GIVE_UP);

function clipFor(song: ArtistSong): Promise<string | null> {
  const known = found.get(song.id);
  if (known) return known;
  if (!reachable()) return Promise.resolve(null);
  const search = lookupPreview(song.title, song.artist, [albumQuery(song).owner, ...song.features]).then(({ previewUrl }) => {
    if (previewUrl) anyClip = true;
    misses = previewUrl ? 0 : misses + 1;
    return previewUrl;
  });
  found.set(song.id, search);
  return search;
}

const within = <T,>(promise: Promise<T>, ms: number): Promise<T | null> => Promise.race([promise, new Promise<null>((resolve) => setTimeout(() => resolve(null), ms))]);

/**
 * Plays the songs of a match one at a time: the real 30-second clip where one
 * can be found, and otherwise a beat the game makes itself. Phones only let a
 * page start sound inside a tap, so unlock() goes in the tap that starts the
 * match, and the same player is used for every song after it.
 *
 * beats: false plays nothing when there is no clip. patience: how long to wait for one.
 */
export function useSongDeck(soundOn: boolean, { beats: standIns = true, patience = PATIENCE_MS }: { beats?: boolean; patience?: number } = {}) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const beatRef = useRef<{ source: AudioBufferSourceNode; gain: GainNode } | null>(null);
  const request = useRef(0);
  const loud = useRef(soundOn);
  /** What is playing: a clip, a beat, or nothing yet. */
  const [playing, setPlaying] = useState<{ id: string; sound: SongSound } | null>(null);

  const element = useCallback(() => {
    audioRef.current ??= new Audio();
    return audioRef.current;
  }, []);

  const stopBeat = useCallback(() => {
    const beat = beatRef.current;
    beatRef.current = null;
    try {
      beat?.source.stop();
    } catch {
      // It had already ended.
    }
  }, []);

  const stop = useCallback(() => {
    request.current += 1;
    audioRef.current?.pause();
    stopBeat();
    setPlaying(null);
  }, [stopBeat]);

  const unlock = useCallback(() => {
    getAudioContext();
    const audio = element();
    audio.muted = true;
    audio.src = SILENCE;
    void audio.play().catch(() => {});
  }, [element]);

  /** Looks songs up ahead of time, one after another, so they start at once when they come up. */
  const prepare = useCallback(async (songs: ArtistSong[]) => {
    for (const song of songs) await clipFor(song);
    // One ahead is enough: the rest are made as they come nearer.
    if (standIns && !reachable()) for (const song of songs.slice(0, 2)) await beatFor(song);
  }, [standIns]);

  const playBeat = useCallback(async (song: ArtistSong, mine: number) => {
    const context = getAudioContext();
    if (!context) return;
    try {
      const samples = await beatFor(song);
      // Another song may have come up while this one was being made.
      if (mine !== request.current) return;
      const buffer = context.createBuffer(1, samples.length, BEAT_RATE);
      buffer.copyToChannel(samples, 0);
      const source = context.createBufferSource();
      const gain = context.createGain();
      source.buffer = buffer;
      source.loop = true;
      gain.gain.value = loud.current ? 0.5 : 0;
      source.connect(gain).connect(context.destination);
      source.start();
      beatRef.current = { source, gain };
    } catch {
      // No sound on this device. The letters still turn over.
    }
  }, []);

  /** Starts a song and says how it sounds. Resolves to null when another song took over, or when there is nothing to play. */
  const play = useCallback(
    async (song: ArtistSong): Promise<SongSound | null> => {
      const mine = (request.current += 1);
      const audio = element();
      audio.pause();
      stopBeat();
      setPlaying(null);
      const began = Date.now();
      const url = await within(clipFor(song), patience);
      if (mine !== request.current) return null;
      let sound: SongSound = 'beat';
      if (url) {
        audio.src = url;
        audio.muted = !loud.current;
        const started = await within(audio.play().then(() => true, () => false), Math.max(600, patience - (Date.now() - began)));
        if (mine !== request.current) return null;
        if (started) {
          sound = 'clip';
          heard.add(song.id);
        } else audio.pause();
      }
      if (sound === 'beat' && !standIns) return null;
      if (sound === 'beat') void playBeat(song, mine);
      sounded.add(song.id);
      setPlaying({ id: song.id, sound });
      return sound;
    },
    [element, playBeat, stopBeat, standIns, patience],
  );

  /** Holds the music while the page is in the background. */
  const hold = useCallback((held: boolean) => {
    const beat = beatRef.current;
    if (beat) beat.gain.gain.value = held || !loud.current ? 0 : 0.5;
    const audio = audioRef.current;
    if (!audio?.src || audio.src === SILENCE) return;
    if (held) audio.pause();
    else if (!beat && !audio.ended) void audio.play().catch(() => {});
  }, []);

  useEffect(() => {
    loud.current = soundOn;
    if (audioRef.current) audioRef.current.muted = !soundOn;
    if (beatRef.current) beatRef.current.gain.gain.value = soundOn ? 0.5 : 0;
  }, [soundOn]);

  useEffect(() => stop, [stop]);

  return useMemo(() => ({ playing, unlock, prepare, play, stop, hold }), [playing, unlock, prepare, play, stop, hold]);
}

export type SongDeck = ReturnType<typeof useSongDeck>;
