import { ARTIST_BUDGET, roleFit, totalSpent } from './rules.ts';
import type { ArtistPick } from './types.ts';

/**
 * The meme-style verdict on a finished album: a big caption, an emoji and a
 * one-line roast of the picks. All original text, so the card can be shared
 * anywhere without borrowing anyone's meme or picture. Like the rest of the
 * share wording it never sounds official: no "certified", no "leak".
 */
export interface AlbumVerdict {
  emoji: string;
  caption: string;
  roast: string;
}

export interface VerdictInput {
  units: number;
  /** The other album's sales: the computer, a friend, or second place. */
  rivalUnits: number | null;
  picks: ArtistPick[];
  leadSingleId: string | null;
}

/** The caption, from how far ahead or behind the album finished. */
export function verdictCaption(units: number, rivalUnits: number | null): { emoji: string; caption: string } {
  if (rivalUnits === null || rivalUnits <= 0) return { emoji: '📀', caption: 'Dropped It' };
  const margin = (units - rivalUnits) / rivalUnits;
  if (units === rivalUnits) return { emoji: '🤝', caption: 'Dead Heat' };
  if (margin >= 0.25) return { emoji: '💎', caption: 'Went Diamond' };
  if (margin >= 0.1) return { emoji: '🔥', caption: 'Cooked Them' };
  if (margin >= 0.03) return { emoji: '💿', caption: 'Went Platinum' };
  if (margin > 0) return { emoji: '😮‍💨', caption: 'Won by a Hair' };
  if (margin > -0.03) return { emoji: '😤', caption: 'Robbed' };
  if (margin > -0.1) return { emoji: '😬', caption: 'Mixed Reviews' };
  // A big number that lost isn't a flop: it ran into a bigger one.
  if (margin > -0.25) return { emoji: '🍳', caption: 'Got Cooked' };
  return { emoji: '🪦', caption: 'Total Flop' };
}

/** One line about the picks themselves. The first thing that stands out wins. */
const NAME: Record<string, string> = { lead: 'lead single', slow: 'slow jam', banger: 'banger', feature: 'feature', deep: 'deep cut', intro: 'intro', outro: 'outro' };

export function verdictRoast(input: VerdictInput): string {
  const { picks, leadSingleId } = input;
  const won = input.rivalUnits !== null && input.units > input.rivalUnits;
  const tied = input.rivalUnits !== null && input.units === input.rivalUnits;

  const wild = picks.find((pick) => pick.wildcard);
  if (wild) return won ? `Wildcard on ${wild.song.title}. Genius move.` : `Burned the Wildcard on ${wild.song.title}.`;

  const lead = picks.find((pick) => pick.song.id === leadSingleId);
  if (lead && lead.role !== 'lead') return `Made your ${NAME[lead.role]} the lead single. ${won ? 'It worked.' : 'Bold.'}`;

  const stretches = picks.filter((pick) => roleFit(pick.song, pick.role) < 4);
  if (stretches.length >= 2) {
    const odd = stretches[0];
    return `${odd.song.title} as the ${NAME[odd.role]}? ${won ? 'Somehow it worked.' : 'Fans have questions.'}`;
  }

  const left = ARTIST_BUDGET - totalSpent(picks);
  if (left >= 4) return won ? `Saved $${left} for promo like a real label exec.` : `Left $${left} on the table. The label noticed.`;

  const reshuffles = picks.reduce((sum, pick) => sum + (pick.reshuffles ?? 0), 0);
  if (reshuffles >= 2) return won ? `${reshuffles} reshuffles well spent.` : `Reshuffled ${reshuffles} times and still went with this.`;

  if (picks.length > 0) {
    const fame = picks.reduce((sum, pick) => sum + pick.song.fame, 0) / picks.length;
    if (fame >= 80) return won ? 'All hits, no apologies.' : 'A greatest hits playlist with extra steps.';
    if (picks.filter((pick) => pick.song.fame <= 60).length >= 5 && !picks.some((pick) => pick.song.fame >= 80)) {
      return won ? 'Deep cuts only, and it still sold.' : 'Deep cuts only. The blogs loved it.';
    }
  }

  if (tied) return 'Same sales. Same energy.';
  return won ? 'Seven songs, no skips.' : 'Seven songs, a few skips.';
}

export function albumVerdict(input: VerdictInput): AlbumVerdict {
  return { ...verdictCaption(input.units, input.rivalUnits), roast: verdictRoast(input) };
}
