import { createSeededRandom } from '../seededRandom.ts';

/**
 * Hype cards: in pass-the-phone games each player flips one before release
 * week. Some help and some hurt, but the swings stay small, so the better
 * album still wins most games. Not the same thing as the Wildcard, which is
 * the paid pick of any song during the draft.
 */
export interface HypeCard {
  id: string;
  name: string;
  /** One sentence on what happened. */
  text: string;
  /** Change to first-week sales, as a share: 0.06 is +6%. */
  share: number;
}

export const HYPE_CARDS: HypeCard[] = [
  { id: 'viral', name: 'Viral TikTok', text: 'A song from the album takes over TikTok.', share: 0.08 },
  { id: 'feature', name: 'Surprise feature', text: 'A surprise guest verse drops the night before release.', share: 0.06 },
  { id: 'playlist', name: 'Playlist cover', text: 'Editors put the album on the cover of a big playlist.', share: 0.05 },
  { id: 'late-night', name: 'Late-night TV', text: 'A live performance on late-night TV goes over big.', share: 0.04 },
  { id: 'tour', name: 'Tour announced', text: 'Fans buy the album to get first dibs on tour tickets.', share: 0.03 },
  { id: 'quiet', name: 'Quiet week', text: 'Nothing big happens. The music does the talking.', share: 0 },
  { id: 'review', name: 'Bad review', text: 'A big outlet pans the album.', share: -0.03 },
  { id: 'vinyl', name: 'Vinyl delay', text: 'The vinyl ships a week late.', share: -0.04 },
  { id: 'beef', name: 'Beef distraction', text: 'A feud steals the headlines all week.', share: -0.05 },
  { id: 'leak', name: 'Album leak', text: 'The album leaks a week early.', share: -0.07 },
];

/** One different card per player, fixed by the match seed so a reload deals the same cards. */
export function dealHypeCards(matchSeed: string, players: number): HypeCard[] {
  const random = createSeededRandom(`${matchSeed}::hype`);
  const deck = [...HYPE_CARDS];
  for (let index = deck.length - 1; index > 0; index -= 1) {
    const swap = Math.floor(random() * (index + 1));
    [deck[index], deck[swap]] = [deck[swap], deck[index]];
  }
  return Array.from({ length: players }, (_, index) => deck[index % deck.length]);
}

/** Units a card adds (or takes away) from an album's first week. */
export const hypeUnits = (units: number, card: HypeCard) => Math.round(units * card.share);

/** "+6%" or "−7%". */
export const hypeShareText = (card: HypeCard) =>
  card.share === 0 ? '±0%' : `${card.share > 0 ? '+' : '−'}${Math.round(Math.abs(card.share) * 100)}%`;
