import type { ArtistRoleId } from './types.ts';

/**
 * Small pictures that stand in for words on the artist mode screens, so
 * players can pick by glance instead of reading.
 */

/** One emoji per slot, used everywhere the slot shows. */
export const ROLE_ICON: Record<ArtistRoleId, string> = {
  intro: '🎬',
  lead: '⭐',
  banger: '🔥',
  feature: '🤝',
  slow: '🌙',
  deep: '💎',
  outro: '🌅',
};

/** A suggestion's reason, cut to an emoji and one or two words for a song card. */
const SHORT_REASON: Record<string, string> = {
  'Opened its album': '🎬 Opener',
  'Closed its album': '🌅 Closer',
  'Was a single': '📀 Single',
  'Slowest one left': '🌙 Slowest',
  'Fan favorite, never a hit': '💎 Fan fave',
  'Best-loved collab': '🤝 Top collab',
  'Highest energy': '⚡ Most energy',
  'Big swing': '🎯 Big swing',
  'Best-known one left': '🏆 Best-known',
  'Cheap fan favorite': '💎 Cheap fave',
  'Value pick': '💰 Value',
  'Fan favorite': '❤️ Fan fave',
  'Cheapest left': '💰 Cheapest',
};

export function shortReason(label: string): string {
  return SHORT_REASON[label] ?? label;
}

/** One emoji per hype card. */
export const HYPE_ICON: Record<string, string> = {
  viral: '📱',
  feature: '🎤',
  playlist: '🎧',
  'late-night': '📺',
  tour: '🎟️',
  quiet: '😶',
  review: '📰',
  vinyl: '💿',
  beef: '🥊',
  leak: '💧',
};

export const hypeIcon = (id: string) => HYPE_ICON[id] ?? '🃏';

/** One emoji per week's market. */
export const MARKET_ICON: Record<string, string> = {
  throwback: '📼',
  'late-night': '🌙',
  'viral-deep-cut': '📈',
  features: '🤝',
  club: '🪩',
};

export const marketIcon = (id: string) => MARKET_ICON[id] ?? '🔥';

/** Up to two letters for a cover stand-in: "My Beautiful Dark Twisted Fantasy" gives "MB". */
export function initialsOf(name: string): string {
  return (
    name
      .replace(/[^A-Za-zÀ-ÿ0-9 ]/g, '')
      .split(' ')
      .filter(Boolean)
      .map((word) => word[0])
      .join('')
      .slice(0, 2)
      .toUpperCase() || '♪'
  );
}

/**
 * Bar width, 0 to 100, for one value in a row of the score breakdown.
 * Bars in a row share one scale, so the longest bar is the biggest number.
 * A negative value gets no bar.
 */
export function barWidth(value: number, rowValues: number[]): number {
  const top = Math.max(0, ...rowValues);
  if (top <= 0 || value <= 0) return 0;
  return Math.max(4, Math.round((value / top) * 100));
}
