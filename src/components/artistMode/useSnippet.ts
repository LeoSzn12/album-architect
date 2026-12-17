'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { lookupPreview } from '@/lib/previewLookup';

export type SnippetStatus = 'idle' | 'loading' | 'playing' | 'none';

/**
 * Plays one 30-second preview at a time (Apple first, Deezer if Apple has none).
 * Tapping the playing song again stops it.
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

  const toggle = useCallback(
    async (id: string, title: string, artist: string) => {
      if (current.id === id && (current.status === 'playing' || current.status === 'loading')) {
        stop();
        return;
      }
      const request = (requestRef.current += 1);
      audioRef.current?.pause();
      setCurrent({ id, status: 'loading' });
      const { previewUrl } = await lookupPreview(title, artist);
      if (request !== requestRef.current) return;
      if (!previewUrl) {
        setCurrent({ id, status: 'none' });
        return;
      }
      if (!audioRef.current) {
        audioRef.current = new Audio();
        audioRef.current.addEventListener('ended', () => setCurrent({ id: null, status: 'idle' }));
      }
      audioRef.current.src = previewUrl;
      try {
        await audioRef.current.play();
        if (request === requestRef.current) setCurrent({ id, status: 'playing' });
      } catch {
        if (request === requestRef.current) setCurrent({ id, status: 'none' });
      }
    },
    [current.id, current.status, stop],
  );

  useEffect(() => {
    const audio = audioRef;
    return () => audio.current?.pause();
  }, []);

  return { current, toggle, stop };
}
