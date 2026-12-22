'use client';

import React from 'react';
import { ExternalLink, Loader2, Pause, Play, X } from 'lucide-react';
import { useShallow } from 'zustand/react/shallow';
import { useDraftStore } from '@/store/useDraftStore';
import { useSnippetAudio } from '@/hooks/useSnippetAudio';
import { getAppleMusicUrl, getSpotifyUrl, getYouTubeMusicUrl } from '@/lib/musicBridge';
import { SongCover } from './SongCover';

/**
 * A slim bar for the song that's playing. On phones it stays away while the
 * song's own card is on screen (the card already has the controls) and sits
 * above the bottom menu.
 */
export const DockedMusicPlayer: React.FC = () => {
  const { selectedRealSong, isPlayerModalOpen, closeMusicPlayer, openRealSongPlayer, currentOptions, mysteryRoundIndex, currentRoundIndex } = useDraftStore(useShallow((s) => ({ selectedRealSong: s.selectedRealSong, isPlayerModalOpen: s.isPlayerModalOpen, closeMusicPlayer: s.closeMusicPlayer, openRealSongPlayer: s.openRealSongPlayer, currentOptions: s.currentOptions, mysteryRoundIndex: s.mysteryRoundIndex, currentRoundIndex: s.currentRoundIndex })));
  const { song: snippetSong, isPlaying, isLoading, error, currentTime, duration, toggleSong, seek, stop } = useSnippetAudio();

  const song = snippetSong ?? selectedRealSong;
  if (!song || isPlayerModalOpen) return null;
  const isOnTable = currentOptions.some((option) => option.id === song.id);
  // Snippet Round: this bar would give away the title, so the card's own controls are used.
  if (mysteryRoundIndex === currentRoundIndex && isOnTable) return null;

  const links = [
    { name: 'Apple Music', href: getAppleMusicUrl(song) },
    { name: 'Spotify', href: getSpotifyUrl(song) },
    { name: 'YouTube', href: getYouTubeMusicUrl(song) },
  ];

  return (
    <div className={`${isOnTable ? 'hidden md:flex' : 'flex'} fixed inset-x-0 bottom-[calc(60px+env(safe-area-inset-bottom,0px))] md:bottom-0 z-40 justify-center p-2 md:p-4 pointer-events-none animate-slide-up`}>
      <section aria-label="Now playing" className="pointer-events-auto w-full max-w-3xl overflow-hidden rounded-2xl border border-white/[0.1] bg-[#0e0e12] shadow-2xl shadow-black/80">
        <div className="flex items-center gap-3 p-2.5">
          <button type="button" onClick={() => { stop(); openRealSongPlayer(song); }} aria-label={`Open the full player for ${song.title}`} className="h-11 w-11 flex-shrink-0 overflow-hidden rounded-xl cursor-pointer">
            <SongCover song={song} />
          </button>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-black text-white">{song.title}</p>
            <p className="truncate text-xs text-zinc-300">{error ?? song.rawArtistString}</p>
          </div>
          <div className="hidden md:flex items-center gap-3 text-xs font-bold">
            {links.map((link) => (
              <a key={link.name} href={link.href} target="_blank" rel="noopener noreferrer" className="flex min-h-11 items-center gap-1 text-zinc-300 hover:text-white">
                {link.name} <ExternalLink className="h-3 w-3" aria-hidden="true" />
              </a>
            ))}
          </div>
          <button type="button" onClick={() => toggleSong(song)} aria-label={isPlaying ? 'Pause' : 'Play'} className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full bg-white text-black cursor-pointer active:scale-95">
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" /> : isPlaying ? <Pause className="h-4 w-4 fill-current" aria-hidden="true" /> : <Play className="ml-0.5 h-4 w-4 fill-current" aria-hidden="true" />}
          </button>
          <button type="button" onClick={() => { stop(); closeMusicPlayer(); }} aria-label="Close player" className="flex h-11 w-11 flex-shrink-0 items-center justify-center rounded-full border border-white/[0.08] bg-white/[0.06] text-zinc-300 hover:text-white cursor-pointer active:scale-95">
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
        <input
          type="range"
          aria-label="Position in the clip"
          min={0}
          max={duration || 30}
          step={0.1}
          value={currentTime}
          onChange={(event) => seek(parseFloat(event.target.value))}
          className="block h-1.5 w-full cursor-pointer appearance-none bg-white/10 accent-rose-500"
        />
      </section>
    </div>
  );
};
