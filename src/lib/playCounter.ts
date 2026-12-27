/**
 * A free, cookie-free play counter (GoatCounter), off unless the site is
 * built with NEXT_PUBLIC_GOATCOUNTER_CODE set to the GoatCounter site code.
 *
 * What it sends: which event happened and, for visits, the site the player
 * came from (its address only, never the full link). No name, songs, scores,
 * challenge links or anything saved on the device. No cookies, no script from
 * GoatCounter: just a one-pixel image request, which also means GoatCounter
 * sees the IP address and browser type like any web request.
 */

export type PlayEvent =
  | 'visit'
  | 'game-started'
  | 'game-finished'
  | 'challenge-opened'
  | 'challenge-sent'
  | 'dare-started'
  | 'dare-finished'
  | 'reply-sent'
  | 'daily-finished'
  | 'streak-2'
  | 'streak-7';

const EVENT_TITLES: Record<PlayEvent, string> = {
  visit: 'Visit',
  'game-started': 'Game started',
  'game-finished': 'Game finished',
  'challenge-opened': 'Challenge link opened',
  'challenge-sent': 'Challenge sent',
  'dare-started': 'Dare started',
  'dare-finished': 'Dare finished',
  'reply-sent': 'Dare sent back',
  'daily-finished': 'Daily finished',
  'streak-2': 'Second daily in a row',
  'streak-7': 'Seventh daily in a row',
};

/** GoatCounter site codes are short lowercase names; anything else turns the counter off. */
export function cleanCounterCode(value: string | null | undefined): string | null {
  const code = (value ?? '').trim().toLowerCase();
  return /^[a-z0-9][a-z0-9-]{1,48}[a-z0-9]$/.test(code) ? code : null;
}

/** The counter is on only when the build set a valid site code. */
export function counterCode(): string | null {
  return cleanCounterCode(process.env.NEXT_PUBLIC_GOATCOUNTER_CODE);
}

/** Only the referring site's address (https://x.com), never its full link. */
export function referrerSite(referrer: string | null | undefined, ownOrigin?: string): string | null {
  if (!referrer) return null;
  try {
    const { origin, protocol } = new URL(referrer);
    if (protocol !== 'https:' && protocol !== 'http:') return null;
    if (ownOrigin && origin === ownOrigin) return null;
    return origin;
  } catch {
    return null;
  }
}

/** The pixel address for one count, or null when the counter is off. */
export function counterUrl(
  code: string | null,
  event: PlayEvent,
  options: { referrer?: string | null; nonce?: string } = {},
): string | null {
  if (!code) return null;
  const params = new URLSearchParams();
  params.set('p', event === 'visit' ? '/' : event);
  params.set('t', EVENT_TITLES[event]);
  if (event !== 'visit') params.set('e', 'true');
  if (event === 'visit' && options.referrer) params.set('r', options.referrer);
  params.set('rnd', options.nonce ?? Math.random().toString(36).slice(2, 10));
  return `https://${code}.goatcounter.com/count?${params.toString()}`;
}

function wantsNoTracking(): boolean {
  if (typeof navigator === 'undefined') return true;
  const nav = navigator as Navigator & { globalPrivacyControl?: boolean };
  return nav.doNotTrack === '1' || nav.globalPrivacyControl === true;
}

let countedVisit = false;

/** Count one event. Does nothing when the counter is off or the browser asks not to be tracked. */
export function countPlay(event: PlayEvent): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') return;
  const code = counterCode();
  if (!code || wantsNoTracking()) return;
  if (event === 'visit') {
    if (countedVisit) return;
    countedVisit = true;
  }
  const url = counterUrl(code, event, {
    referrer: event === 'visit' ? referrerSite(document.referrer, window.location.origin) : null,
  });
  if (!url) return;
  const pixel = new Image(1, 1);
  // The page's own address can hold a challenge link (name and score), so
  // the request carries no referrer at all.
  pixel.referrerPolicy = 'no-referrer';
  pixel.src = url;
}
