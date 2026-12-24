import { useMemo } from 'react';
import { sleeveMarkup, type SleeveLook } from '@/lib/sleeveArt';

/** A sleeve the game draws itself. Fills its parent. */
export function DrawnSleeve({ look: { ink, art, layout } }: { look: SleeveLook }) {
  const markup = useMemo(() => sleeveMarkup({ ink, art, layout }), [ink, art, layout]);
  return <svg viewBox="0 0 100 100" aria-hidden="true" className="block h-full w-full" dangerouslySetInnerHTML={{ __html: markup }} />;
}
