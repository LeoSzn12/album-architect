import { findSongCover } from '@/components/artistMode/useCover';
import { loadCover, storyCoverSrc } from '@/lib/firstWeek/shareImage';
import { units } from '@/lib/biddingWar/challenge';
import { dailyNumber } from '@/lib/biddingWar/daily';
import { sleeveTitle } from '@/lib/biddingWar/media';
import { albumSales, revealOrder, songSales, tierOf, type Match } from '@/lib/biddingWar/rules';
import { REAL_COVERS } from '@/lib/realMedia';
import { INKS, lookAt, sleeveDataUrl } from '@/lib/sleeveArt';
import { TIERS, lookOf } from './parts';

const FONT = 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif';

/**
 * A picture of the result for a group chat: the number, the line it had to
 * cross, the five songs, and where to play. A daily shows how big each song
 * was instead of its name, so it spoils nothing.
 */
export async function resultCard(match: Match, { address = null, day = null }: { address?: string | null; day?: string | null } = {}): Promise<Blob | null> {
  if (typeof document === 'undefined') return null;
  const canvas = document.createElement('canvas');
  canvas.width = 1080;
  canvas.height = 1350;
  const pen = canvas.getContext('2d');
  if (!pen) return null;
  const total = albumSales(match, match.seats[0]);
  const beat = total >= match.record.units;
  const write = (text: string, x: number, y: number, size: number, color: string, maxWidth = 960) => {
    let fit = size;
    do {
      pen.font = `900 ${fit}px ${FONT}`;
      fit -= 4;
    } while (fit > 24 && pen.measureText(text).width > maxWidth);
    pen.fillStyle = color;
    pen.fillText(text, x, y);
  };
  pen.fillStyle = '#08080c';
  pen.fillRect(0, 0, 1080, 1350);
  pen.textAlign = 'left';
  write(beat ? `I outsold ${match.artist.name}` : `${units(match.record.units - total)} short of ${match.artist.name}`, 60, 150, 104, beat ? '#fcd34d' : '#ffffff');
  write(units(total), 60, 400, 250, '#fb7185');

  // My bar, and the line it had to cross.
  const wide = 960;
  const most = Math.max(match.record.units * 1.15, total * 1.04);
  pen.fillStyle = '#26262f';
  pen.fillRect(60, 480, wide, 64);
  pen.fillStyle = '#fb7185';
  pen.fillRect(60, 480, (total / most) * wide, 64);
  const line = 60 + (match.record.units / most) * wide;
  pen.fillStyle = '#fcd34d';
  pen.fillRect(line - 5, 455, 10, 114);
  pen.textAlign = line > 700 ? 'right' : 'left';
  write(`${match.artist.name} ${units(match.record.units)}, ${match.record.album} ${match.record.year}`, line > 700 ? 1020 : line, 625, 40, '#fcd34d', 900);
  pen.textAlign = 'left';

  const album = revealOrder(match, match.seats[0]).reverse();
  const covers = await Promise.all(
    album.map(async (win) => {
      const url = REAL_COVERS ? await Promise.race([findSongCover(win.song), new Promise<null>((resolve) => setTimeout(() => resolve(null), 3000))]) : null;
      return loadCover(url ? storyCoverSrc(url) : sleeveDataUrl(lookAt(lookOf(match, win.song))));
    }),
  );
  album.forEach((win, row) => {
    const y = 665 + row * 112;
    const [ground, shape] = INKS[lookOf(match, win.song) % INKS.length];
    pen.fillStyle = ground;
    pen.fillRect(60, y, 92, 92);
    pen.fillStyle = shape;
    pen.beginPath();
    pen.arc(106, y + 46, 26, 0, Math.PI * 2);
    pen.fill();
    const cover = covers[row];
    if (cover) pen.drawImage(cover, 60, y, 92, 92);
    write(day ? TIERS[tierOf(match, win.song)].label : sleeveTitle(win.song.title), 180, y + 62, 48, '#ffffff', 540);
    pen.textAlign = 'right';
    write(`$${win.price}`, 850, y + 62, 44, '#a1a1aa', 100);
    write(units(songSales(match, win.song)), 1020, y + 62, 48, '#ffffff', 160);
    pen.textAlign = 'left';
  });
  // The daily's sleeves are the same for everyone too, but a drawing names no song.
  const site = address?.replace(/^https?:\/\//, '').replace(/\/$/, '');
  write(site ? `${day ? `Daily #${dailyNumber(day)}. ` : ''}Beat it: ${site}` : 'First Week', 60, 1284, 44, '#ffffff');
  write('Fan-made game. Not affiliated with any artist or label.', 60, 1326, 26, '#a1a1aa');
  return new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
}
