import { formatUnits } from './ladder.ts';

export interface HeadlineInput {
  units: number;
  milestoneLabel: string;
  rival?: { name: string; units: number } | null;
  friend?: { units: number; from?: string } | null;
}

export interface ResultsHeadline {
  /** The one line that says how the week went. */
  title: string;
  /** Small print under it: the tier and the numbers behind the title. */
  detail: string;
  tone: 'win' | 'loss' | 'neutral';
}

/**
 * One headline for the results. A friend's challenge comes first (it's why
 * they played), then the rival, then the sales tier on its own.
 */
export function resultsHeadline({ units, milestoneLabel, rival, friend }: HeadlineInput): ResultsHeadline {
  const parts = [milestoneLabel];
  if (friend) {
    const name = friend.from ?? 'Your friend';
    const gap = formatUnits(Math.abs(units - friend.units));
    if (rival) parts.push(`${rival.name} ${formatUnits(rival.units)}`);
    if (units > friend.units) {
      return { title: `You beat ${friend.from ? `${friend.from}'s` : 'your friend\'s'} ${formatUnits(friend.units)}`, detail: [`Won by ${gap}`, ...parts].join(' · '), tone: 'win' };
    }
    if (units === friend.units) {
      return { title: `Dead even with ${friend.from ?? 'your friend'}`, detail: parts.join(' · '), tone: 'neutral' };
    }
    return { title: `${name} still leads by ${gap}`, detail: [`${name} ${formatUnits(friend.units)}`, ...parts].join(' · '), tone: 'loss' };
  }
  if (rival) {
    const gap = formatUnits(Math.abs(units - rival.units));
    if (units > rival.units) return { title: `You outsold ${rival.name} by ${gap}`, detail: [...parts, `${rival.name} ${formatUnits(rival.units)}`].join(' · '), tone: 'win' };
    if (units === rival.units) return { title: `Dead heat with ${rival.name}`, detail: parts.join(' · '), tone: 'neutral' };
    return { title: `${rival.name} outsold you by ${gap}`, detail: [...parts, `${rival.name} ${formatUnits(rival.units)}`].join(' · '), tone: 'loss' };
  }
  return { title: milestoneLabel, detail: '', tone: 'neutral' };
}
