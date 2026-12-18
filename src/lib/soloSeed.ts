/**
 * Solo drafts get a hidden seed too, so a "beat my week one" link can drop a
 * friend into the same song pool. Solo seeds start with SOLO- and are never
 * shown as a 1v1 code or carried into the next draft.
 */
export const SOLO_SEED_PREFIX = 'SOLO-';

export function isSoloSeed(seed: string | null | undefined): boolean {
  return Boolean(seed && seed.startsWith(SOLO_SEED_PREFIX));
}

export function makeSoloSeed(random: () => number = Math.random): string {
  let id = '';
  for (let i = 0; i < 8; i++) id += Math.floor(random() * 36).toString(36);
  return `${SOLO_SEED_PREFIX}${id.toUpperCase()}`;
}

/**
 * The seed for the next draft. Only an explicit seed (a friend's challenge, a
 * 1v1 code, today's drop or a rematch) replays a song pool; anything else gets
 * a fresh solo pool. Carrying the last seed over by default is what kept a
 * friend's challenge stuck on a device after its link was opened.
 */
export function nextDraftSeed(requested: string | null | undefined, make: () => string = makeSoloSeed): { seed: string; isSolo: boolean } {
  if (requested) return { seed: requested, isSolo: false };
  return { seed: make(), isSolo: true };
}
