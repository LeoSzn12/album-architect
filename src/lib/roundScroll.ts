/**
 * After a pick, phone players are left looking at the bottom of the last
 * round. The new round's heading should come back into view, but only when it
 * is hidden: under the sticky header, above the screen, or far down it.
 */
export interface RoundScrollInput {
  /** Top of the round heading block, relative to the viewport (getBoundingClientRect().top). */
  sectionTop: number;
  viewportHeight: number;
  /** Height kept clear for the sticky header. */
  headerOffset: number;
}

export function shouldScrollToRound({ sectionTop, viewportHeight, headerOffset }: RoundScrollInput): boolean {
  if (!Number.isFinite(sectionTop) || viewportHeight <= 0) return false;
  const hiddenAbove = sectionTop < headerOffset;
  const farBelow = sectionTop > viewportHeight * 0.4;
  return hiddenAbove || farBelow;
}

/** Room kept above the round heading for the sticky header (px). */
export const ROUND_SCROLL_HEADER_OFFSET = 88;
