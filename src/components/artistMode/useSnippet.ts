'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { lookupPreview } from '@/lib/previewLookup';

export type SnippetStatus = 'idle' | 'loading' | 'playing' | 'none';

/** Preview addresses already looked up this visit, so a second tap plays at once and never looks up again. */
const previewCache = new Map<string, string | null>();

/** Saves a preview found some other way (a cover lookup), so tapping play starts at once. */
export function rememberPreview(id: string, previewUrl: string | null) {
  // A miss is not saved: the lookup may only have timed out.
  if (previewUrl) previewCache.set(id, previewUrl);
}

/** A tiny silent sound, played muted inside the tap so the phone lets the real preview start after the lookup. */
const SILENCE = 'data:audio/wav;base64,UklGRiwAAABXQVZFZm10IBAAAAABAAEAQB8AAEAfAAABAAgAZGF0YQgAAAAAAAAAAAAAAA==';

/**
 * Plays one 30-second preview at a time (Apple first, Deezer if Apple has none).
 * Tapping the playing song again stops it.
 *
 * iPhones only let a page start audio inside a tap. So the audio element is
 * started inside the tap itself (muted, while the preview is looked up), and
 * a preview found earlier plays straight away.
 */
export function useSnippet() {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const requestRef = useRef(0);
  const [current, setCurrent] = useState<{ id: string | null; status: SnippetStatus }>({ id: null, status: 'idle' });

  const stop = useCallback(() => {
    requestRef.current += 1;
    audioRef.current?.pause();
    setCurrent({ id: null, status: 'idle' });
  }, []);

  const audio = useCallback(() => {
    if (!audioRef.current) {
      const element = new Audio();
      element.preload = 'none';
      element.addEventListener('ended', () => {
        if (element.src !== SILENCE) setCurrent({ id: null, status: 'idle' });
      });
      element.addEventListener('error', () => {
        if (element.src && element.src !== SILENCE) setCurrent((state) => (state.status === 'playing' ? { id: state.id, status: 'none' } : state));
      });
      audioRef.current = element;
    }
    return audioRef.current;
  }, []);

  const toggle = useCallback(
    async (id: string, title: string, artist: string) => {
      if (current.id === id && (current.status === 'playing' || current.status === 'loading')) {
        stop();
        return;
      }
      const request = (requestRef.current += 1);
      const element = audio();
      element.pause();
      const cached = previewCache.get(id);
      if (cached === null) {
        setCurrent({ id, status: 'none' });
        return;
      }
      if (cached === undefined) {
        // Start the element during the tap so the phone allows it to play once the preview is found.
        element.muted = true;
        element.src = SILENCE;
        void element.play().catch(() => {});
        setCurrent({ id, status: 'loading' });
      }
      const previewUrl = cached ?? (await lookupPreview(title, artist)).previewUrl ?? null;
      previewCache.set(id, previewUrl);
      if (request !== requestRef.current) return;
      if (!previewUrl) {
        setCurrent({ id, status: 'none' });
        return;
      }
      element.src = previewUrl;
      element.muted = false;
      try {
        await element.play();
        if (request === requestRef.current) setCurrent({ id, status: 'playing' });
      } catch {
        if (request === requestRef.current) setCurrent({ id, status: 'none' });
      }
    },
    [audio, current.id, current.status, stop],
  );

  useEffect(() => {
    const ref = audioRef;
    return () => ref.current?.pause();
  }, []);

  return { current, toggle, stop };
}
