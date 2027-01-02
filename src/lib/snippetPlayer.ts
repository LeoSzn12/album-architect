import type { Song } from '@/types/draft';
import { SONG_CLIPS } from './realMedia';
import { findSongMedia, shippedMedia } from './songMedia';

export interface SnippetPlayerState {
  song: Song | null;
  isPlaying: boolean;
  isLoading: boolean;
  currentTime: number;
  duration: number;
  progressPercent: number;
  volume: number;
  isMuted: boolean;
  error: string | null;
}

type StateListener = (state: SnippetPlayerState) => void;

const NO_CLIP = 'No preview';

/** Plays one 30-second clip at a time for the whole game. */
class SnippetAudioController {
  private audio: HTMLAudioElement | null = null;
  private currentSong: Song | null = null;
  private listeners: Set<StateListener> = new Set();
  private volume = 0.85;
  private isMuted = false;
  private isLoading = false;
  private error: string | null = null;
  /** Goes up with every play or stop, so a slow answer for an earlier song is ignored. */
  private request = 0;

  constructor() {
    if (typeof window === 'undefined') return;
    const audio = new Audio();
    audio.preload = 'auto';
    audio.volume = this.volume;
    const settle = (loading: boolean) => () => { this.isLoading = loading; this.notify(); };
    audio.addEventListener('timeupdate', () => this.notify());
    audio.addEventListener('pause', () => this.notify());
    audio.addEventListener('ended', () => this.notify());
    audio.addEventListener('waiting', settle(true));
    audio.addEventListener('playing', settle(false));
    this.audio = audio;
  }

  public subscribe(listener: StateListener): () => void {
    this.listeners.add(listener);
    listener(this.getState());
    return () => { this.listeners.delete(listener); };
  }

  private notify() {
    const state = this.getState();
    this.listeners.forEach((listener) => listener(state));
  }

  public getState(): SnippetPlayerState {
    const audio = this.audio;
    const currentTime = audio?.currentTime ?? 0;
    const duration = audio && Number.isFinite(audio.duration) && audio.duration > 0 ? audio.duration : 30;
    return {
      song: this.currentSong,
      isPlaying: Boolean(audio && !this.error && !audio.paused && !audio.ended && currentTime > 0),
      isLoading: this.isLoading,
      currentTime,
      duration,
      progressPercent: Math.min(100, (currentTime / duration) * 100),
      volume: this.volume,
      isMuted: this.isMuted,
      error: this.error,
    };
  }

  /** True when the clip started; false when it can't play or something else took over. */
  private async start(url: string, request: number): Promise<'playing' | 'failed' | 'replaced'> {
    if (!this.audio) return 'failed';
    try {
      this.audio.src = url;
      this.audio.currentTime = 0;
      await this.audio.play();
      return request === this.request ? 'playing' : 'replaced';
    } catch {
      return request === this.request ? 'failed' : 'replaced';
    }
  }

  public async playSong(song: Song) {
    if (!SONG_CLIPS) return;
    if (this.currentSong?.id === song.id && !this.error) {
      this.togglePlayPause();
      return;
    }

    const request = ++this.request;
    this.audio?.pause();
    this.currentSong = song;
    this.error = null;
    this.isLoading = true;
    this.notify();

    // The clip that ships with the song first, then whatever the stores have now.
    const own = shippedMedia(song).appleMusicPreviewUrl;
    let result: 'playing' | 'failed' | 'replaced' = own ? await this.start(own, request) : 'failed';
    if (result === 'failed') {
      const { previewUrl } = await findSongMedia(song, true);
      if (request !== this.request) return;
      if (previewUrl && previewUrl !== own) result = await this.start(previewUrl, request);
    }
    if (result === 'replaced') return;
    this.isLoading = false;
    if (result === 'failed') this.error = NO_CLIP;
    this.notify();
  }

  public pause() {
    this.audio?.pause();
    this.notify();
  }

  public resume() {
    if (!this.audio || !this.currentSong || this.error) return;
    this.audio.play().catch(() => { this.error = NO_CLIP; this.notify(); });
  }

  public togglePlayPause() {
    if (!this.currentSong || !this.audio) return;
    if (this.error) { void this.playSong(this.currentSong); return; }
    // A second tap while the clip is still on its way means "never mind".
    if (this.isLoading) { this.stop(); return; }
    if (this.audio.paused) this.resume();
    else this.pause();
  }

  public stop() {
    this.request += 1;
    if (this.audio) {
      this.audio.pause();
      this.audio.currentTime = 0;
    }
    this.currentSong = null;
    this.isLoading = false;
    this.error = null;
    this.notify();
  }

  public seek(seconds: number) {
    if (!this.audio) return;
    this.audio.currentTime = Math.max(0, Math.min(seconds, this.audio.duration || 30));
    this.notify();
  }

  public setVolume(volume: number) {
    this.volume = Math.max(0, Math.min(1, volume));
    if (this.audio) {
      this.audio.volume = this.volume;
      if (this.volume > 0) this.audio.muted = this.isMuted = false;
    }
    this.notify();
  }

  public toggleMute() {
    this.isMuted = !this.isMuted;
    if (this.audio) this.audio.muted = this.isMuted;
    this.notify();
  }
}

export const snippetPlayer = new SnippetAudioController();
