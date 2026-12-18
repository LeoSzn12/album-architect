/**
 * Share text and a story-size image for an Artist mode result.
 *
 * Wording rules: it's the player's own fan-made album in a game ("My Kanye
 * West album"), never a release, an announcement or anything that sounds
 * official. No artist photos and no album covers: the image is type and
 * color only. Every share carries the not-affiliated line.
 */
import { formatUnits } from '../firstWeek/ladder.ts';
import { STORY_HEIGHT, STORY_WIDTH } from '../firstWeek/shareImage.ts';
import { cleanChallengerName } from '../firstWeek/weekOneChallenge.ts';
import { roleById, roleFit } from './rules.ts';
import type { ArtistPick } from './types.ts';

export { STORY_HEIGHT, STORY_WIDTH };

export interface ArtistShareInput {
  artistName: string;
  /** The player's album in round order. */
  picks: ArtistPick[];
  leadSingleId: string | null;
  units: number;
  /** Who they played: the computer ("Hitmaker") or a friend from a challenge link. */
  versus?: { name: string; units: number; isFriend?: boolean } | null;
  /** The sharer's own name, for "Beat Leo's 412K". */
  from?: string | null;
  /** A challenge link for this album; without one the text invites a fresh game. */
  url?: string | null;
  /** "Daily artist · Dec 18" when the album came from the daily artist. */
  label?: string | null;
}

export function notAffiliatedLine(artistName: string): string {
  return `Fan-made game. Not affiliated with ${artistName} or any label. Sales are game numbers.`;
}

export function artistShareFileName(artistName: string): string {
  const slug = artistName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'artist';
  return `first-week-${slug}-album.png`;
}

/** One square per slot, shown only after the game: green suits the slot, yellow is a stretch, red doesn't fit. */
export function artistSquares(picks: ArtistPick[]): string {
  return picks
    .map((pick) => {
      const fit = roleFit(pick.song, pick.role);
      return fit >= 6.5 ? '🟩' : fit >= 4 ? '🟨' : '🟥';
    })
    .join('');
}

/** "You outsold Hitmaker by 27K", "Leo still leads by 12K", or null with no rival. */
export function versusLine(units: number, versus: ArtistShareInput['versus']): string | null {
  if (!versus) return null;
  const gap = formatUnits(Math.abs(units - versus.units));
  if (units === versus.units) return `Dead even with ${versus.name}`;
  if (versus.isFriend) {
    return units > versus.units ? `Beat ${versus.name}'s album by ${gap}` : `${versus.name}'s album won by ${gap}`;
  }
  return units > versus.units ? `Outsold ${versus.name} by ${gap}` : `${versus.name} outsold me by ${gap}`;
}

export function formatArtistShareText(input: ArtistShareInput): string {
  const units = formatUnits(input.units);
  const lines = [
    `📀 First Week · ${input.label ?? 'Artist mode'}`,
    `My ${input.artistName} album: ${units} first week`,
    artistSquares(input.picks),
  ];
  const versus = versusLine(input.units, input.versus);
  if (versus) {
    const won = input.versus && input.units > input.versus.units;
    const tied = input.versus && input.units === input.versus.units;
    lines.push(`${tied ? '🤝' : won ? '🏆' : '😤'} ${versus}`);
  }
  lines.push('');
  input.picks.forEach((pick, index) => {
    const lead = pick.song.id === input.leadSingleId ? ' ★' : '';
    lines.push(`${index + 1}. ${pick.song.title}${lead}`);
  });
  lines.push('');
  lines.push(input.url ? `Draft against my album and beat my ${units}:` : `Think you can outsell my ${input.artistName} album?`);
  if (input.url) lines.push(input.url);
  lines.push(notAffiliatedLine(input.artistName));
  return lines.join('\n');
}

export interface ArtistStoryText {
  brand: string;
  title: string;
  units: string;
  unitsCaption: string;
  headline: string;
  squares: string;
  tracks: { slot: string; title: string; lead: boolean }[];
  beat: string;
  footer: string;
  disclaimer: string;
  /** Text on the home-made cover tile. */
  tile: string[];
}

/** Everything the story card says, apart from the drawing so it can be checked. */
export function artistStoryText(input: ArtistShareInput): ArtistStoryText {
  const units = formatUnits(input.units);
  const from = cleanChallengerName(input.from);
  return {
    brand: 'FIRST WEEK · ARTIST MODE',
    title: `My ${input.artistName} album`,
    units,
    unitsCaption: 'units in week one',
    headline: versusLine(input.units, input.versus) ?? 'Seven songs on a $22 budget',
    squares: artistSquares(input.picks),
    tracks: input.picks.map((pick) => ({
      slot: roleById(pick.role).name,
      title: pick.song.title,
      lead: pick.song.id === input.leadSingleId,
    })),
    beat: `Beat ${from ? `${from}'s` : 'my'} ${units}`,
    footer: `Same artist. Same week. Can you outsell me?`,
    disclaimer: notAffiliatedLine(input.artistName),
    tile: ['MY', input.artistName.toUpperCase(), 'ALBUM'],
  };
}

const FONT = 'system-ui, -apple-system, sans-serif';
const TILE_COLORS: [string, string][] = [
  ['#fa233b', '#7c3aed'],
  ['#f59e0b', '#db2777'],
  ['#0ea5e9', '#6366f1'],
  ['#10b981', '#0f766e'],
];

/** The same artist always gets the same tile colors. */
export function tileColorsFor(artistName: string): [string, string] {
  let hash = 0;
  for (const char of artistName) hash = (hash * 31 + char.charCodeAt(0)) | 0;
  return TILE_COLORS[Math.abs(hash) % TILE_COLORS.length];
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) trimmed = trimmed.slice(0, -1);
  return `${trimmed}…`;
}

function roundedRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

/** A home-made cover: two colors and type, no photos or real artwork. */
function drawTile(ctx: CanvasRenderingContext2D, text: ArtistStoryText, artistName: string, x: number, y: number, size: number) {
  const [from, to] = tileColorsFor(artistName);
  ctx.save();
  roundedRect(ctx, x, y, size, size, 40);
  ctx.clip();
  const gradient = ctx.createLinearGradient(x, y, x + size, y + size);
  gradient.addColorStop(0, from);
  gradient.addColorStop(1, to);
  ctx.fillStyle = gradient;
  ctx.fillRect(x, y, size, size);
  ctx.fillStyle = 'rgba(0,0,0,0.18)';
  for (let line = 0; line < 7; line++) ctx.fillRect(x, y + size - 40 - line * 22, size * (0.35 + ((line * 37) % 60) / 100), 10);
  ctx.textAlign = 'left';
  ctx.fillStyle = 'rgba(255,255,255,0.92)';
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText(text.tile[0], x + 44, y + 90);
  ctx.font = `900 76px ${FONT}`;
  ctx.fillText(fitText(ctx, text.tile[1], size - 88), x + 44, y + 180);
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText(text.tile[2], x + 44, y + 236);
  ctx.restore();
}

/** Draws the 1080 x 1920 story card and returns it as a PNG. Browser only; null elsewhere. */
export async function renderArtistShareImage(input: ArtistShareInput): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = STORY_WIDTH;
  canvas.height = STORY_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const text = artistStoryText(input);
  const W = STORY_WIDTH;

  const background = ctx.createLinearGradient(0, 0, W, STORY_HEIGHT);
  background.addColorStop(0, '#1a0b14');
  background.addColorStop(0.55, '#0c0c14');
  background.addColorStop(1, '#0a1020');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, W, STORY_HEIGHT);
  const glow = ctx.createRadialGradient(W / 2, 420, 60, W / 2, 420, 640);
  glow.addColorStop(0, 'rgba(250, 35, 59, 0.24)');
  glow.addColorStop(1, 'rgba(250, 35, 59, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, STORY_HEIGHT);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fa233b';
  ctx.font = `800 40px ${FONT}`;
  ctx.fillText(text.brand, W / 2, 120);

  drawTile(ctx, text, input.artistName, (W - 440) / 2, 170, 440);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#e4e4e7';
  ctx.font = `800 52px ${FONT}`;
  ctx.fillText(fitText(ctx, text.title, W - 140), W / 2, 700);
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 170px ${FONT}`;
  ctx.fillText(text.units, W / 2, 870);
  ctx.fillStyle = '#d4d4d8';
  ctx.font = `700 36px ${FONT}`;
  ctx.fillText(text.unitsCaption, W / 2, 922);
  ctx.fillStyle = '#fbbf24';
  ctx.font = `800 46px ${FONT}`;
  ctx.fillText(fitText(ctx, text.headline, W - 140), W / 2, 1004);
  ctx.font = `48px ${FONT}`;
  ctx.fillText(text.squares, W / 2, 1076);

  // Tracklist panel.
  const panelX = 90;
  const panelY = 1120;
  const rowHeight = 62;
  ctx.fillStyle = 'rgba(255,255,255,0.05)';
  roundedRect(ctx, panelX, panelY, W - panelX * 2, rowHeight * text.tracks.length + 40, 32);
  ctx.fill();
  let y = panelY + 62;
  for (const [index, track] of text.tracks.entries()) {
    ctx.textAlign = 'left';
    ctx.fillStyle = '#71717a';
    ctx.font = `700 26px ${FONT}`;
    ctx.fillText(`${index + 1}  ${track.slot.toUpperCase()}`, panelX + 36, y);
    ctx.textAlign = 'right';
    ctx.fillStyle = track.lead ? '#fbbf24' : '#f4f4f5';
    ctx.font = `700 34px ${FONT}`;
    ctx.fillText(fitText(ctx, `${track.title}${track.lead ? ' ★' : ''}`, W - panelX * 2 - 330), W - panelX - 36, y);
    y += rowHeight;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = `900 72px ${FONT}`;
  ctx.fillText(fitText(ctx, text.beat, W - 120), W / 2, 1712);
  ctx.fillStyle = '#a1a1aa';
  ctx.font = `700 34px ${FONT}`;
  ctx.fillText(text.footer, W / 2, 1770);
  ctx.fillStyle = '#71717a';
  ctx.font = `500 24px ${FONT}`;
  ctx.fillText(fitText(ctx, text.disclaimer, W - 100), W / 2, 1860);

  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } catch {
      resolve(null);
    }
  });
}

/**
 * One share action: image plus text where the phone allows it, text alone
 * where it doesn't, then a copy. Returns what happened so the button can say so.
 */
export async function shareArtistResult(
  message: string,
  image: Blob | null,
  fileName: string,
): Promise<'shared' | 'copied' | 'cancelled' | 'failed'> {
  if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    const file = image && typeof File !== 'undefined' ? new File([image], fileName, { type: 'image/png' }) : null;
    const withImage = file && typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })
      ? { files: [file], text: message }
      : null;
    try {
      await navigator.share(withImage ?? { text: message });
      return 'shared';
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return 'cancelled';
    }
  }
  try {
    await navigator.clipboard.writeText(message);
    return 'copied';
  } catch {
    return 'failed';
  }
}
