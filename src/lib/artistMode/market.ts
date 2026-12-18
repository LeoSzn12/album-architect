import { createSeededRandom } from '../seededRandom.ts';
import type { ArtistCatalog, ArtistPick, ArtistSong } from './types.ts';

/** One public condition per match that changes which album sells best. Shown before the draft. */
export interface ArtistMarket {
  id: 'throwback' | 'late-night' | 'viral-deep-cut' | 'features' | 'club';
  name: string;
  description: string;
  /** For viral-deep-cut: the song that blew up this week. */
  viralSongId?: string;
}

/** The market can move an album's sales by up to 15%, enough to change a close race. */
export const MARKET_CAP = 0.15;
const capped = (count: number, each: number) => Math.min(MARKET_CAP, count * each);

/** A match seed gives every match its own market; leave it out for one market per artist per week. */
export function dealMarket(catalog: ArtistCatalog, weekKey: string, matchSeed = ''): ArtistMarket {
  const random = createSeededRandom(`${catalog.id}::${weekKey}::${matchSeed}::market`);
  const ids: ArtistMarket['id'][] = ['throwback', 'late-night', 'viral-deep-cut', 'features', 'club'];
  const id = ids[Math.floor(random() * ids.length)] ?? 'club';
  switch (id) {
    case 'throwback':
      return { id, name: 'Throwback week', description: `Older ${catalog.name} songs are having a moment.` };
    case 'late-night':
      return { id, name: 'Late-night wave', description: 'Slow songs are streaming big this week.' };
    case 'features':
      return { id, name: 'Features are hot', description: 'Listeners want collaborations this week.' };
    case 'club':
      return { id, name: 'Club season', description: 'High-energy songs are everywhere this week.' };
    default: {
      const pool = catalog.songs.filter((song) => song.fame <= 60).sort((a, b) => a.id.localeCompare(b.id));
      const song = pool[Math.floor(random() * pool.length)] ?? catalog.songs[0];
      return {
        id: 'viral-deep-cut',
        name: 'A deep cut went viral',
        description: `"${song.title}" blew up online this week.`,
        viralSongId: song.id,
      };
    }
  }
}

export function marketEffect(market: ArtistMarket, catalog: ArtistCatalog, picks: ArtistPick[]): { share: number; note: string } {
  const songs = picks.map((pick) => pick.song);
  switch (market.id) {
    case 'throwback': {
      const years = [...catalog.songs.map((song) => song.year)].sort((a, b) => a - b);
      const median = years[Math.floor(years.length / 2)] ?? 2010;
      const count = songs.filter((song) => song.year < median).length;
      return { share: capped(count, 0.04), note: `${count} older song${count === 1 ? '' : 's'} got a lift.` };
    }
    case 'late-night': {
      const count = songs.filter((song) => song.energy <= 55).length;
      return { share: capped(count, 0.05), note: `${count} slow song${count === 1 ? '' : 's'} got a lift.` };
    }
    case 'features': {
      const count = songs.filter((song) => song.features.length > 0).length;
      return { share: capped(count, 0.04), note: `${count} song${count === 1 ? '' : 's'} with features got a lift.` };
    }
    case 'club': {
      const count = songs.filter((song) => song.energy >= 85).length;
      return { share: capped(count, 0.05), note: `${count} high-energy song${count === 1 ? '' : 's'} got a lift.` };
    }
    default: {
      const hit = songs.some((song) => song.id === market.viralSongId);
      return { share: hit ? 0.12 : 0, note: hit ? 'Had the song that went viral.' : 'Missed the song that went viral.' };
    }
  }
}

/** True when a song gets a lift from this market, so the screens can mark it. */
export function ridesMarket(market: ArtistMarket, catalog: ArtistCatalog, song: ArtistSong): boolean {
  switch (market.id) {
    case 'throwback': {
      const years = [...catalog.songs.map((entry) => entry.year)].sort((a, b) => a - b);
      return song.year < (years[Math.floor(years.length / 2)] ?? 2010);
    }
    case 'late-night':
      return song.energy <= 55;
    case 'features':
      return song.features.length > 0;
    case 'club':
      return song.energy >= 85;
    default:
      return song.id === market.viralSongId;
  }
}
