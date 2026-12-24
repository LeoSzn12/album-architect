/**
 * Sound on or off, shared by all three games. It has its own small place on the
 * device, so the front page doesn't need the album draft's code just to know
 * whether to play a sound.
 */
import { useSyncExternalStore } from 'react';

const KEY = 'first-week-sound-v1';
/** The album draft's save, where the setting used to live. */
const OLD_SAVE = 'album-architect-draft-v1';

let value: boolean | null = null;
const listeners = new Set<() => void>();

export function soundOn(): boolean {
  if (value !== null) return value;
  if (typeof window === 'undefined') return true;
  try {
    const own = localStorage.getItem(KEY);
    if (own !== null) value = own === '1';
    else value = JSON.parse(localStorage.getItem(OLD_SAVE) ?? 'null')?.state?.audioEnabled !== false;
  } catch {
    value = true;
  }
  return value;
}

export function setSound(on: boolean): void {
  value = on;
  try {
    localStorage.setItem(KEY, on ? '1' : '0');
  } catch {
    // Private mode or full storage: it lasts for this visit.
  }
  for (const listener of listeners) listener();
}

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const onServer = () => true;

export function useSoundSetting(): { enabled: boolean; toggle: () => void } {
  const enabled = useSyncExternalStore(subscribe, soundOn, onServer);
  return { enabled, toggle: () => setSound(!soundOn()) };
}
