/**
 * Plays artist-mode drafts against the computer with and without the mystery
 * song that opens each round, and prints how much grabbing it by ear is worth.
 *
 *   node --experimental-strip-types scripts/artistEarBalance.ts [drafts] [level]
 */
import { ARTIST_CATALOGS } from '../src/data/artistCatalogs.ts';
import { roleFit, songPrice, ARTIST_ROLES } from '../src/lib/artistMode/rules.ts';
import { bestLeadSingle } from '../src/lib/artistMode/scoring.ts';
import { canAfford, chooseLeadSingle, earSong, finishMatch, isDraftDone, playerPick, songsForRound, startMatch, suggestions, type ArtistMatch, type CpuLevel } from '../src/lib/artistMode/session.ts';
import { playableCatalog } from '../src/lib/artistMode/songCheck.ts';
import { createSeededRandom } from '../src/lib/seededRandom.ts';

type Grab = (match: ArtistMatch, random: () => number) => boolean;

const fits = (match: ArtistMatch) => roleFit(earSong(match)!, ARTIST_ROLES[match.round].id);
const PLAYERS: Record<string, Grab> = {
  'never grabs': () => false,
  'grabs everything': () => true,
  'grabs half, blind': (_, random) => random() < 0.5,
  // Knows the song: takes a hit that suits the slot, leaves the rest.
  'knows every song': (match) => songPrice(earSong(match)!) >= 3 && fits(match) >= 5,
  'knows half of them': (match, random) => random() < 0.5 && songPrice(earSong(match)!) >= 3 && fits(match) >= 5,
};

const COUNT = Number(process.argv[2] ?? 360);
const LEVELS = (process.argv[3] ? [process.argv[3]] : ['easy', 'normal', 'hard']) as CpuLevel[];
for (const level of LEVELS) {
  const table: Record<string, Record<string, string>> = {};
  for (const [name, grab] of Object.entries(PLAYERS)) {
    let wins = 0;
    let sold = 0;
    let grabs = 0;
    let offers = 0;
    for (let round = 0; round < COUNT; round += 1) {
      const random = createSeededRandom(`ear-balance::${round}`);
      const catalog = playableCatalog(ARTIST_CATALOGS[round % ARTIST_CATALOGS.length]);
      let match = startMatch(catalog, level, new Date('2026-12-23T12:00:00Z'), `ear-${round}`);
      while (!isDraftDone(match)) {
        const song = earSong(match);
        if (song) offers += 1;
        if (song && grab(match, random)) {
          grabs += 1;
          match = playerPick(match, song.id, { byEar: true });
          continue;
        }
        // Otherwise it takes one of the songs the game suggests, as most people do.
        const listed = suggestions(match);
        const choice = listed[Math.floor(random() * listed.length)]?.song ?? songsForRound(match).find((entry) => canAfford(match, entry))!;
        match = playerPick(match, choice.id);
      }
      const result = finishMatch(chooseLeadSingle(match, bestLeadSingle(match.player)))!;
      wins += result.playerWon ? 1 : 0;
      sold += result.player.units;
    }
    table[name] = { 'beats the computer': `${Math.round((100 * wins) / COUNT)}%`, 'average sales': Math.round(sold / COUNT).toLocaleString('en-US'), 'grabs a draft': (grabs / COUNT).toFixed(1), 'offers a draft': (offers / COUNT).toFixed(1) };
  }
  console.log(level);
  console.table(table);
}
