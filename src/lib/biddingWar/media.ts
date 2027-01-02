import { SONG_CLIPS } from '../realMedia.ts';

/** Seconds into a song when the first letters of its name show, and between the ones after it. */
export const FIRST_LETTERS = 2.2;
const NEXT_LETTER = 0.7;

/**
 * When the clock runs out after a bid. With no clip to hear, a bid before the
 * first letters is a gamble, so everyone still gets the full time to answer
 * once there is something to read. Tapping first can't close the sale early.
 */
export const closesAt = (now: number, answer: number, clips = SONG_CLIPS) => (clips ? now : Math.max(now, FIRST_LETTERS)) + answer;

/** The part of a title that fits on a sleeve: no "(Remix)" and no second half after a slash. */
export function sleeveTitle(title: string): string {
  const short = title.split(' / ')[0].replace(/\s*[([].*$/, '').trim();
  return short || title;
}

/** How many steps of the name are showing: 0 is none, 1 is the first letters. */
export const nameSteps = (seconds: number) => (seconds < FIRST_LETTERS ? 0 : 1 + Math.floor((seconds - FIRST_LETTERS) / NEXT_LETTER));

/**
 * The song's name with letters missing. Nothing shows at step 0, then the
 * first letter of every word, then one more letter each step.
 */
export function maskedTitle(title: string, steps: number): string {
  const letters = [...sleeveTitle(title)];
  const isLetter = (char: string | undefined) => char !== undefined && /[\p{L}\p{N}]/u.test(char);
  const first = letters.map((char, at) => isLetter(char) && !(at > 0 && /[\p{L}\p{N}'’.]/u.test(letters[at - 1])));
  const later = letters.flatMap((char, at) => (isLetter(char) && !first[at] ? [at] : []));
  // Every third letter first, so the ones that turn over are spread out.
  const order = [0, 1, 2].flatMap((start) => later.filter((_, at) => at % 3 === start));
  // At least one letter stays hidden until the song is sold.
  const open = new Set(order.slice(0, Math.max(0, Math.min(steps - 1, later.length - 1))));
  return letters.map((char, at) => (!isLetter(char) || (first[at] && steps > 0) || open.has(at) ? char : '_')).join('');
}
