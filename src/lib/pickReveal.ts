/**
 * Fit scores stay hidden while a player chooses (showing them made the game
 * play itself). Right after the pick, this says how the pick ranked.
 */
export interface FitOption {
  id: string;
  title: string;
  fit?: number | null;
}

export interface PickReveal {
  fit: number;
  rank: number;
  of: number;
  text: string;
}

function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${({ 1: 'st', 2: 'nd', 3: 'rd' } as Record<number, string>)[n % 10] ?? 'th'}`;
}

export function describePickFit(pickedId: string, options: FitOption[]): PickReveal | null {
  const scored = options.filter((option): option is FitOption & { fit: number } => typeof option.fit === 'number' && Number.isFinite(option.fit));
  const picked = scored.find((option) => option.id === pickedId);
  if (!picked || scored.length < 2) return null;
  const rank = 1 + scored.filter((option) => option.fit > picked.fit).length;
  const best = scored.reduce((top, option) => (option.fit > top.fit ? option : top), scored[0]);
  const of = scored.length;
  const text = rank === 1
    ? `${picked.fit}% fit, the best of the ${of} here`
    : `${picked.fit}% fit, the ${ordinal(rank)} best of ${of}. Best was ${best.title} at ${best.fit}%`;
  return { fit: picked.fit, rank, of, text };
}
