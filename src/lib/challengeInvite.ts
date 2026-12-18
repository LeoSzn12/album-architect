import { getDailyTheme } from './dailyDrop.ts';
import type { ChallengeTheme, DifficultyTier, EraFilter, GameMode } from '../types/draft.ts';
import { cleanChallengerName, parseUnitsToBeat } from './firstWeek/weekOneChallenge.ts';

export interface ChallengeInvite {
  seed: string;
  mode: GameMode;
  difficulty: DifficultyTier;
  era: EraFilter;
  theme: ChallengeTheme;
  /** Sender's week-one units, for a "beat my week one" challenge. */
  toBeat?: number;
  /** Sender's name, shown to the friend next to the number to beat. */
  from?: string;
}

const themes: ChallengeTheme[] = ['standard', 'era-90s', 'era-2000s', 'era-2010s', 'era-2020s', 'year-2016', 'genre-hiphop', 'genre-rnb', 'genre-country', 'genre-edm', 'genre-bollywood', 'year-2025'];

export function parseChallengeInvite(value: string): ChallengeInvite | null {
  const trimmed = value.trim();
  let params: URLSearchParams;
  try {
    params = trimmed.startsWith('?') ? new URLSearchParams(trimmed) : new URL(trimmed).searchParams;
  } catch {
    params = new URLSearchParams({ seed: trimmed });
  }
  const seed = params.get('seed')?.trim().toUpperCase();
  if (!seed || !/^[A-Z0-9_-]{1,40}$/.test(seed)) return null;
  const mode = params.get('mode');
  const difficulty = params.get('diff');
  const era = params.get('era');
  const theme = params.get('theme') as ChallengeTheme | null;
  const toBeat = parseUnitsToBeat(params.get('beat'));
  const from = toBeat ? cleanChallengerName(params.get('by')) : undefined;
  return {
    ...(toBeat ? { toBeat } : {}),
    ...(from ? { from } : {}),
    seed,
    mode: mode === 'ep' || mode === 'album' || mode === 'budget' ? mode : 'draft',
    difficulty: difficulty === 'veteran' || difficulty === 'hardcore' ? difficulty : 'standard',
    era: era === '2020s' || era === '2010s' || era === '2000s' ? era : 'all',
    theme: theme && themes.includes(theme) ? theme
      : /^DAILY-\d{4}-\d{2}-\d{2}$/.test(seed) && !Number.isNaN(Date.parse(seed.slice(6)))
        ? getDailyTheme(new Date(seed.slice(6))).theme : 'standard',
  };
}

export function buildChallengeInvite(origin: string, invite: ChallengeInvite): string {
  // origin may include a base path (e.g. https://host/album-architect); keep it.
  const url = new URL('./', origin.endsWith('/') ? origin : `${origin}/`);
  const params = new URLSearchParams({ seed: invite.seed, mode: invite.mode, diff: invite.difficulty, era: invite.era, theme: invite.theme });
  if (invite.toBeat) {
    params.set('beat', String(Math.round(invite.toBeat)));
    const from = cleanChallengerName(invite.from);
    if (from) params.set('by', from);
  }
  url.search = params.toString();
  return url.toString();
}

export interface FriendChallengeLink {
  url: string;
  seed: string;
  /** 'beat' carries the finished draft's seed and score; 'fresh' is a new song pool with no score. */
  kind: 'beat' | 'fresh';
}

/**
 * The link the "Challenge a friend" screen shares. After a finished draft it
 * is always that draft's seed plus the score to beat, so the friend drafts
 * from the same song pool and sees the number to chase. Only before a draft is
 * finished does it fall back to a fresh seed.
 */
export function friendChallengeLink(
  origin: string,
  settings: Omit<ChallengeInvite, 'seed' | 'toBeat' | 'from'>,
  options: { finishedSeed?: string | null; unitsToBeat?: number | null; freshSeed: string; from?: string | null },
): FriendChallengeLink {
  const units = options.unitsToBeat ? Math.round(options.unitsToBeat) : 0;
  if (options.finishedSeed && units > 0) {
    return {
      kind: 'beat',
      seed: options.finishedSeed,
      url: buildChallengeInvite(origin, { ...settings, seed: options.finishedSeed, toBeat: units, ...(options.from ? { from: options.from } : {}) }),
    };
  }
  return { kind: 'fresh', seed: options.freshSeed, url: buildChallengeInvite(origin, { ...settings, seed: options.freshSeed }) };
}

const CHALLENGE_PARAMS = ['seed', 'mode', 'diff', 'era', 'theme', 'beat', 'by'];

/**
 * The page address with the challenge taken out, or null when there was none.
 * Once a challenge link has started its game, the address is cleaned so a
 * reload or a later visit doesn't drop the player back into the friend's songs.
 */
export function stripChallengeParams(href: string): string | null {
  let url: URL;
  try {
    url = new URL(href);
  } catch {
    return null;
  }
  if (!CHALLENGE_PARAMS.some((key) => url.searchParams.has(key))) return null;
  for (const key of CHALLENGE_PARAMS) url.searchParams.delete(key);
  return url.toString();
}
