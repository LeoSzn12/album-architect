/**
 * Record sleeves the game draws itself, as SVG, so the screen and the share
 * pictures use the same ones. Nothing here comes from a real cover.
 */

/** Sleeve colors: ground, shape, text. */
export const INKS: [string, string, string][] = [
  ['#ff5a3c', '#ffd166', '#2b0a05'],
  ['#1f4fe0', '#9fd0ff', '#ffffff'],
  ['#f7b7d2', '#d92f6e', '#3a0620'],
  ['#0b6f62', '#bff3dd', '#ffffff'],
  ['#ffb62e', '#8a2f10', '#2a1002'],
  ['#5a2a91', '#e5c4ff', '#ffffff'],
  ['#ece4d6', '#d63a2f', '#21140f'],
  ['#14223f', '#ff9f66', '#ffffff'],
  ['#b7e04a', '#1c5c3a', '#10240f'],
  ['#a80f2a', '#ffc6bd', '#ffffff'],
  ['#3ec6e8', '#0b3c5d', '#041c2c'],
  ['#2f2f3a', '#f2f25a', '#ffffff'],
];

const each = (count: number, draw: (index: number) => string) => Array.from({ length: count }, (_, index) => draw(index)).join('');
const rays = each(14, (i) => `M50 32L${(50 + 90 * Math.cos((i * Math.PI) / 7)).toFixed(1)} ${(32 + 90 * Math.sin((i * Math.PI) / 7)).toFixed(1)}`);

/** Drawings, each about 100 wide and 66 tall. a is the ground color, b the shape color. */
const ART: ((a: string, b: string) => string)[] = [
  (a, b) => `<path d="${rays}" stroke="${b}" stroke-width="4"/><circle cx="50" cy="32" r="17" fill="${b}"/><circle cx="50" cy="32" r="8" fill="${a}"/>`,
  (a, b) => each(4, (i) => `<circle cx="50" cy="38" r="${[46, 35, 24, 13][i]}" fill="${i % 2 ? a : b}"/>`),
  (_, b) => each(5, (i) => `<rect x="${9 + i * 17}" y="${[34, 16, 26, 8, 22][i]}" width="12" height="60" fill="${b}"/>`),
  (a, b) => `<path d="M50 4 92 62H8Z" fill="${b}"/><path d="M50 26 74 62H26Z" fill="${a}"/>`,
  (_, b) => each(4, (i) => `<path d="M-6 ${12 + i * 15}q14-15 28 0t28 0 28 0 28 0" stroke="${b}" stroke-width="7" fill="none"/>`),
  (a, b) => each(3, (i) => `<path d="M${2 + i * 32} 58a16 16 0 0 1 32 0z M${2 + i * 32} 28a16 16 0 0 1 32 0z" fill="${i % 2 ? a : b}" stroke="${b}" stroke-width="3"/>`),
  (a, b) => each(3, (i) => `<rect x="${14 + i * 12}" y="${6 + i * 9}" width="${72 - i * 24}" height="${54 - i * 18}" fill="${i % 2 ? a : b}"/>`),
  (_, b) => each(6, (i) => `<path d="M${-20 + i * 24} 64L${10 + i * 24} -4h11L${-9 + i * 24} 64z" fill="${b}"/>`),
  (_, b) => each(15, (i) => `<circle cx="${14 + (i % 5) * 18}" cy="${12 + Math.floor(i / 5) * 18}" r="${(3 + ((i * 5) % 4) * 1.6).toFixed(1)}" fill="${b}"/>`),
  (_, b) => `<path d="M0 66V44h14V28h12v14h12V14l7-10 7 10v28h12V24h12v20h12V34h12v32z" fill="${b}"/>`,
  (_, b) => each(4, (i) => `<path d="M${4 + i * 23} 8l18 25-18 25h13l18-25L${17 + i * 23} 8z" fill="${b}"/>`),
  (a, b) => `<path d="M50 60C22 44 12 30 20 16c8-13 24-9 30 3 6-12 22-16 30-3 8 14-2 28-30 44z" fill="${b}"/><path d="M54 18l-9 14h10l-8 15" stroke="${a}" stroke-width="4" fill="none"/>`,
];

/** Ways a drawing sits on its sleeve. The first is the plain one. */
const LAYOUTS: ((art: string, a: string, b: string) => string)[] = [
  (art) => `<g transform="translate(0 17)">${art}</g>`,
  (art) => `<g transform="translate(-32 -4) scale(1.64)">${art}</g>`,
  (art, a, b) => `<g transform="translate(0 6)">${art}</g><path d="M0 76h100v24H0z" fill="${b}"/><path d="M8 85h38M8 92h22" stroke="${a}" stroke-width="3"/>`,
  (art) => `<g transform="rotate(-16 50 50) translate(-9 11) scale(1.18)">${art}</g>`,
];

export interface SleeveLook {
  ink: number;
  art: number;
  layout: number;
}

/** The look of the song at one place in an Outsell match. Neighbors get different colors and drawings. */
export const lookAt = (place: number): SleeveLook => ({ ink: place % INKS.length, art: (place * 5 + Math.floor(place / INKS.length)) % ART.length, layout: 0 });

/** The same words always get the same sleeve, so songs from one album share theirs. */
export function lookFor(words: string): SleeveLook {
  // FNV-1a, then stirred, so names that differ by one letter don't look alike.
  let hash = 0x811c9dc5;
  for (const char of words.trim().toLowerCase()) hash = Math.imul(hash ^ char.codePointAt(0)!, 0x01000193);
  hash = Math.imul(hash ^ (hash >>> 15), 0x2c1b3c6d);
  hash = (hash ^ (hash >>> 13)) >>> 0;
  const pick = hash % (INKS.length * ART.length * LAYOUTS.length);
  return { ink: pick % INKS.length, art: Math.floor(pick / INKS.length) % ART.length, layout: Math.floor(pick / (INKS.length * ART.length)) };
}

/** The main game's sleeve for a song: its album's, or its own when the album isn't known. */
export const songSleeve = (song: { title: string; artist: string; album?: string }) => lookFor(`${song.album || song.title}|${song.artist}`);

/** What goes inside a 100 by 100 svg. Built only from the numbers and colors above, never from a song's words. */
export function sleeveMarkup({ ink, art, layout }: SleeveLook): string {
  const [ground, shape] = INKS[ink];
  return `<path d="M0 0h100v100H0z" fill="${ground}"/>${LAYOUTS[layout](ART[art](ground, shape), ground, shape)}<path d="M0 0h2.5v100H0z" fill="#000" opacity=".16"/>`;
}

/** The sleeve as a picture address, for drawing on a canvas. */
export const sleeveDataUrl = (look: SleeveLook, size = 600) =>
  `data:image/svg+xml,${encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 100 100">${sleeveMarkup(look)}</svg>`)}`;
