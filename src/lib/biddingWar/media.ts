/**
 * Real covers and song clips, each behind its own switch. Both are off: the
 * bidding war looks and plays complete with sleeves it draws itself, and
 * nothing in the rules depends on either one.
 */
export const REAL_COVERS: boolean = false;
export const SONG_CLIPS: boolean = false;

/** The part of a title that fits on a sleeve: no "(Remix)" and no second half after a slash. */
export function sleeveTitle(title: string): string {
  const short = title.split(' / ')[0].replace(/\s*[([].*$/, '').trim();
  return short || title;
}

/**
 * The mystery song's name with letters missing: the first letter of every
 * word shows, and each bid turns over one more.
 */
export function maskedTitle(title: string, revealed: number): string {
  const letters = [...sleeveTitle(title)];
  const hidden = letters.flatMap((char, at) => (/[\p{L}\p{N}]/u.test(char) && at > 0 && /[\p{L}\p{N}'’.]/u.test(letters[at - 1]) ? [at] : []));
  // Every third hidden letter first, so the ones that turn over are spread out.
  const order = [0, 1, 2].flatMap((start) => hidden.filter((_, at) => at % 3 === start));
  // At least one letter stays hidden until the hammer.
  const open = new Set(order.slice(0, Math.max(0, Math.min(revealed, hidden.length - 1))));
  const blank = new Set(hidden.filter((at) => !open.has(at)));
  return letters.map((char, at) => (blank.has(at) ? '_' : char)).join('');
}
