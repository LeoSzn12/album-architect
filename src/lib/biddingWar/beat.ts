/**
 * The beat that plays when a song's clip can't. It is worked out note by note
 * from the song's id, so a song always gets the same one. The song's energy
 * sets the speed and how busy the drums are. Nothing here comes from a record.
 */
import { createSeededRandom } from '../seededRandom.ts';
import type { ArtistSong } from '../artistMode/types.ts';

export const BEAT_RATE = 22_050;
const STEPS = 64;
/** Four bars of chords, as steps up a minor scale. */
const CHORDS = [[0, 5, 2, 6], [0, 3, 5, 4], [0, 0, 5, 6], [5, 6, 0, 0], [0, 2, 3, 5]];
const KICKS = ['x.....x...x.....', 'x..x......x..x..', 'x.......x.x.....', 'x...x...x...x...', 'x.x....x..x.....'];
const MINOR = [0, 2, 3, 5, 7, 8, 10];
const PENTATONIC = [0, 3, 5, 7, 10, 12, 15];

const pitch = (note: number) => 440 * 2 ** ((note - 69) / 12);
const scale = (degree: number) => MINOR[degree % 7] + 12 * Math.floor(degree / 7);

type Beat = Float32Array<ArrayBuffer>;
type BeatSong = Pick<ArtistSong, 'id' | 'energy'>;

/** One loop of four bars, as sound samples between -1 and 1. */
export function makeBeat(song: BeatSong): Beat {
  const work = beatSteps(song);
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
  }
}

/** The same beat, worked out in short turns, so taps and the clock never wait for it. */
export async function makeBeatGently(song: BeatSong, turnMs = 6): Promise<Beat> {
  const work = beatSteps(song);
  let began = performance.now();
  for (;;) {
    const { done, value } = work.next();
    if (done) return value;
    if (performance.now() - began < turnMs) continue;
    await new Promise((resolve) => setTimeout(resolve, 0));
    began = performance.now();
  }
}

function* beatSteps(song: BeatSong): Generator<undefined, Beat, undefined> {
  const random = createSeededRandom(`beat::${song.id}`);
  const pick = <T>(list: T[]) => list[Math.floor(random() * list.length)];
  const energy = Math.min(1, Math.max(0, song.energy / 100));
  const step = Math.round((BEAT_RATE * 60) / (74 + energy * 66) / 4);
  const length = step * STEPS;
  const out = new Float32Array(length);
  const root = 40 + Math.floor(random() * 9);
  const chords = pick(CHORDS);
  const kick = pick(KICKS);

  /** Adds a sound that starts at a step, wrapping round so the loop has no seam. */
  const add = (at: number, seconds: number, sound: (t: number) => number) => {
    const start = Math.round(at * step);
    const count = Math.min(length, Math.round(seconds * BEAT_RATE));
    for (let i = 0; i < count; i += 1) out[(start + i) % length] += sound(i / BEAT_RATE);
  };
  const wave = (frequency: number, t: number) => Math.sin(2 * Math.PI * frequency * t);

  // Soft chords, one a bar.
  for (const [bar, degree] of chords.entries()) {
    const seconds = (step * 16) / BEAT_RATE;
    for (const third of [0, 2, 4]) {
      const frequency = pitch(root + 12 + scale(degree + third));
      add(bar * 16, seconds, (t) => {
        const shape = Math.min(1, t / 0.08) * Math.min(1, (seconds - t) / 0.2);
        return 0.055 * shape * (wave(frequency, t) + 0.5 * wave(frequency * 2.003, t) + 0.25 * wave(frequency * 3, t));
      });
      yield;
    }
  }

  for (let at = 0; at < STEPS; at += 1) {
    const beat = at % 16;
    const degree = chords[Math.floor(at / 16)];
    if (kick[beat] === 'x') {
      add(at, 0.32, (t) => 0.6 * Math.exp(-t * 11) * Math.sin(2 * Math.PI * (48 * t + 5.5 * (1 - Math.exp(-t * 32)))));
      const bass = pitch(root - 12 + scale(degree));
      add(at, 0.42, (t) => 0.32 * Math.min(1, t / 0.01) * Math.exp(-t * 4) * Math.tanh(1.8 * wave(bass, t)));
    }
    if (beat === 4 || beat === 12) add(at, 0.2, (t) => (random() * 2 - 1) * 0.3 * Math.exp(-t * 20) + 0.12 * Math.exp(-t * 26) * wave(190, t));
    if (at % 2 === 0 || random() < energy * 0.45) add(at, 0.05, (t) => (random() * 2 - 1) * (at % 4 === 2 ? 0.11 : 0.07) * Math.exp(-t * 90));
    yield;
  }

  // A tune of two bars, played twice.
  const tune = Array.from({ length: 16 }, () => (random() < 0.42 + energy * 0.2 ? pick(PENTATONIC) : null));
  for (const start of [0, 32]) {
    for (const [index, note] of tune.entries()) {
      if (note === null) continue;
      const frequency = pitch(root + 24 + note);
      add(start + index * 2, 0.5, (t) => 0.13 * Math.min(1, t / 0.005) * Math.exp(-t * 7) * (wave(frequency, t) + 0.4 * wave(frequency * 2, t) + 0.15 * wave(frequency * 3, t)));
      yield;
    }
  }

  for (let i = 0; i < length; i += 1) out[i] = Math.tanh(out[i] * 1.1) * 0.8;
  return out;
}
