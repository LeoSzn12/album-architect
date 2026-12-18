import { createSeededRandom } from '../seededRandom.ts';
import type { ArtistCatalog, ArtistPick } from './types.ts';

/** One public condition per week that changes which album sells best. */
export interface ArtistMarket {
  id: 'throwback' | 'late-night' | 'viral-deep-cut' | 'features' | 'club';
  name: string;
  description: string;
  /** For viral-deep-cut: the song that blew up this week. */
  viralSongId?: string;
}

const capped = (count: number, each: number) => Math.min(0.1, count * each);

export function dealMarket(catalog: ArtistCatalog, weekKey: string): ArtistMarket {
  const random = createSeededRandom(`${catalog.id}::${weekKey}::market`);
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
      return { share: capped(count, 0.025), note: `${count} older song${count === 1 ? '' : 's'} rode throwback week.` };
    }
    case 'late-night': {
      const count = songs.filter((song) => song.energy <= 55).length;
      return { share: capped(count, 0.03), note: `${count} slow song${count === 1 ? '' : 's'} caught the late-night wave.` };
    }
    case 'features': {
      const count = songs.filter((song) => song.features.length > 0).length;
      return { share: capped(count, 0.025), note: `${count} song${count === 1 ? '' : 's'} with features rode the trend.` };
    }
    case 'club': {
      const count = songs.filter((song) => song.energy >= 85).length;
      return { share: capped(count, 0.03), note: `${count} high-energy song${count === 1 ? '' : 's'} hit in club season.` };
    }
    default: {
      const hit = songs.some((song) => song.id === market.viralSongId);
      return { share: hit ? 0.1 : 0, note: hit ? 'You had the song that went viral.' : 'You missed the song that went viral.' };
    }
  }
}
