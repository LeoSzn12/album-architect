import { siteName } from '../siteUrl.ts';
import { sleeveDataUrl, songSleeve } from '../sleeveArt.ts';
import { formatUnits } from './ladder.ts';
import type { ReleaseResult } from './releaseSim.ts';

export interface ShareImageTrack {
  title: string;
  artist: string;
  album?: string;
  /** Real cover link (Apple or Deezer), when those are on. Otherwise the game's own sleeve. */
  artwork?: string | null;
}

export interface ShareImageInput {
  release: ReleaseResult;
  tracks: ShareImageTrack[];
  /** The one results headline, e.g. "You outsold Vibe Curator by 27K". */
  headline?: string | null;
  /** The player's style, e.g. "The Closer". */
  styleTitle?: string | null;
  label?: string | null;
  /** The name the friend sees ("Beat Leo's 416K"); "my" when unset. */
  from?: string | null;
}

/** Story size, so it fits Instagram, TikTok and WhatsApp stories as is. */
export const STORY_WIDTH = 1080;
export const STORY_HEIGHT = 1920;
const MAX_TRACK_LINES = 8;

export interface StoryText {
  brand: string;
  label: string | null;
  units: string;
  headline: string;
  style: string | null;
  tracks: string[];
  beat: string;
  footer: string;
}

/** Everything the story card says, worked out apart from the drawing so it can be checked. */
export function storyText({ release, tracks, headline, styleTitle, label, from }: ShareImageInput): StoryText {
  const units = formatUnits(release.finalUnits);
  const shown = tracks.slice(0, MAX_TRACK_LINES).map((track, index) => `${index + 1}. ${track.title} · ${track.artist}`);
  if (tracks.length > MAX_TRACK_LINES) shown.push(`+${tracks.length - MAX_TRACK_LINES} more`);
  return {
    brand: 'FIRST WEEK',
    label: label ?? null,
    units,
    headline: headline || release.milestone.label,
    style: styleTitle ? `Style: ${styleTitle}` : null,
    tracks: shown,
    beat: `Beat ${from ? `${from}'s` : 'my'} ${units}`,
    footer: ['Same songs', siteName()].filter(Boolean).join(' · '),
  };
}

function fitText(ctx: CanvasRenderingContext2D, text: string, maxWidth: number): string {
  if (ctx.measureText(text).width <= maxWidth) return text;
  let trimmed = text;
  while (trimmed.length > 1 && ctx.measureText(`${trimmed}…`).width > maxWidth) trimmed = trimmed.slice(0, -1);
  return `${trimmed}…`;
}

const TILE_COLORS = [['#fa233b', '#7c3aed'], ['#f59e0b', '#db2777'], ['#0ea5e9', '#6366f1'], ['#10b981', '#0f766e']];

/** Loads a cover for drawing. Covers that can't be read (network, no CORS) resolve to null. */
export function loadCover(src: string, timeoutMs = 2500): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const image = new Image();
    if (!src.startsWith('data:')) image.crossOrigin = 'anonymous';
    const timer = setTimeout(() => resolve(null), timeoutMs);
    image.onload = () => { clearTimeout(timer); resolve(image); };
    image.onerror = () => { clearTimeout(timer); resolve(null); };
    image.src = src;
  });
}

/** Asks Apple and Deezer for a ~600px cover instead of the full-size file. */
export function storyCoverSrc(url: string): string {
  return url
    .replace(/\/\d+x\d+bb\.(jpg|jpeg|png|webp)$/i, '/600x600bb.jpg')
    .replace(/\/\d+x\d+-000000-80-0-0\.jpg$/i, '/500x500-000000-80-0-0.jpg');
}

/** The album cover: the first four picks' sleeves in a 2 x 2 grid, like a playlist cover. */
async function drawCover(ctx: CanvasRenderingContext2D, tracks: ShareImageTrack[], x: number, y: number, size: number) {
  const half = size / 2;
  const picks = tracks.slice(0, 4);
  const covers = await Promise.all(picks.map((track) => loadCover(track.artwork ? storyCoverSrc(track.artwork) : sleeveDataUrl(songSleeve(track)))));
  ctx.save();
  ctx.beginPath();
  if (typeof ctx.roundRect === 'function') ctx.roundRect(x, y, size, size, 36);
  else ctx.rect(x, y, size, size);
  ctx.clip();
  for (let index = 0; index < 4; index++) {
    const tileX = x + (index % 2) * half;
    const tileY = y + Math.floor(index / 2) * half;
    const cover = covers[index];
    if (cover) {
      ctx.drawImage(cover, tileX, tileY, half, half);
    } else {
      const [from, to] = TILE_COLORS[index];
      const gradient = ctx.createLinearGradient(tileX, tileY, tileX + half, tileY + half);
      gradient.addColorStop(0, from);
      gradient.addColorStop(1, to);
      ctx.fillStyle = gradient;
      ctx.fillRect(tileX, tileY, half, half);
      ctx.fillStyle = 'rgba(255,255,255,0.85)';
      ctx.font = '900 96px system-ui, -apple-system, sans-serif';
      ctx.textAlign = 'center';
      ctx.fillText(String(index + 1), tileX + half / 2, tileY + half / 2 + 34);
    }
  }
  ctx.restore();
}

/** Draws a story-size (1080 x 1920) share card and returns it as a PNG. Browser only. */
export async function renderShareImage(input: ShareImageInput): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = STORY_WIDTH;
  canvas.height = STORY_HEIGHT;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;
  const text = storyText(input);
  const W = STORY_WIDTH;

  const background = ctx.createLinearGradient(0, 0, W, STORY_HEIGHT);
  background.addColorStop(0, '#1a0b14');
  background.addColorStop(0.55, '#0c0c14');
  background.addColorStop(1, '#0a1020');
  ctx.fillStyle = background;
  ctx.fillRect(0, 0, W, STORY_HEIGHT);

  const glow = ctx.createRadialGradient(W / 2, 520, 60, W / 2, 520, 700);
  glow.addColorStop(0, 'rgba(250, 35, 59, 0.26)');
  glow.addColorStop(1, 'rgba(250, 35, 59, 0)');
  ctx.fillStyle = glow;
  ctx.fillRect(0, 0, W, STORY_HEIGHT);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#fa233b';
  ctx.font = '800 44px system-ui, -apple-system, sans-serif';
  ctx.fillText(text.brand, W / 2, 130);
  if (text.label) {
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(fitText(ctx, text.label, W - 160), W / 2, 180);
  }

  await drawCover(ctx, input.tracks, (W - 560) / 2, 230, 560);

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 190px system-ui, -apple-system, sans-serif';
  ctx.fillText(text.units, W / 2, 1000);
  ctx.fillStyle = '#d4d4d8';
  ctx.font = '700 38px system-ui, -apple-system, sans-serif';
  ctx.fillText('units in week one', W / 2, 1056);

  ctx.fillStyle = '#fbbf24';
  ctx.font = '800 48px system-ui, -apple-system, sans-serif';
  ctx.fillText(fitText(ctx, text.headline, W - 140), W / 2, 1140);
  if (text.style) {
    ctx.fillStyle = '#a1a1aa';
    ctx.font = '600 32px system-ui, -apple-system, sans-serif';
    ctx.fillText(fitText(ctx, text.style, W - 160), W / 2, 1192);
  }

  let y = 1280;
  ctx.textAlign = 'left';
  ctx.font = '600 32px system-ui, -apple-system, sans-serif';
  for (const line of text.tracks) {
    ctx.fillStyle = '#e4e4e7';
    ctx.fillText(fitText(ctx, line, W - 240), 120, y);
    y += 48;
  }

  ctx.textAlign = 'center';
  ctx.fillStyle = '#ffffff';
  ctx.font = '900 72px system-ui, -apple-system, sans-serif';
  ctx.fillText(fitText(ctx, text.beat, W - 120), W / 2, 1760);
  ctx.fillStyle = '#a1a1aa';
  ctx.font = '700 34px system-ui, -apple-system, sans-serif';
  ctx.fillText(text.footer, W / 2, 1820);

  return new Promise((resolve) => {
    try {
      canvas.toBlob((blob) => resolve(blob), 'image/png');
    } catch {
      // A cover that slipped through without CORS would taint the canvas.
      resolve(null);
    }
  });
}
