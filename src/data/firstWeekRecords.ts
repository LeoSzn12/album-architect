/**
 * The number to beat: each artist's biggest real first week in the United
 * States. Unlike everything else in the game, these are real figures, as
 * Wikipedia gave them on December 23, 2026. Older albums count copies sold;
 * newer ones count streams as well. Taylor Swift's is given as "over 4 million".
 */
export interface FirstWeekRecord {
  album: string;
  year: number;
  units: number;
}

export const FIRST_WEEK_RECORDS: Record<string, FirstWeekRecord> = {
  'kanye-west': { album: 'Graduation', year: 2007, units: 957_000 },
  drake: { album: 'Views', year: 2016, units: 1_040_000 },
  'kendrick-lamar': { album: 'DAMN.', year: 2017, units: 603_000 },
  'travis-scott': { album: 'Astroworld', year: 2018, units: 537_000 },
  'j-cole': { album: 'KOD', year: 2018, units: 397_000 },
  eminem: { album: 'The Marshall Mathers LP', year: 2000, units: 1_760_000 },
  'jay-z': { album: 'Kingdom Come', year: 2006, units: 680_000 },
  'the-weeknd': { album: 'Hurry Up Tomorrow', year: 2025, units: 490_500 },
  sza: { album: 'SOS', year: 2022, units: 318_000 },
  beyonce: { album: 'Lemonade', year: 2016, units: 653_000 },
  'taylor-swift': { album: 'The Life of a Showgirl', year: 2025, units: 4_000_000 },
  'morgan-wallen': { album: 'One Thing at a Time', year: 2023, units: 501_000 },
};
