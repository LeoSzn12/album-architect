/**
 * Real covers, song clips and full-song players, each behind its own switch, for
 * every game.
 *
 * REAL_COVERS: covers from Apple, or Deezer when Apple has none. Off, every song
 * gets a sleeve the game draws itself.
 * SONG_CLIPS: 30-second clips from the same two, the Snippet Round, and the
 * rounds by ear in artist mode and Outsell. Off, the game makes its own sounds
 * and links out to hear a song.
 * FULL_PLAYERS: the Spotify and YouTube players in the album draft's song window.
 *
 * With all three off, nothing is asked of Apple, Deezer, Spotify or YouTube.
 * Saved albums and challenge links open either way.
 */
export const REAL_COVERS: boolean = true;
export const SONG_CLIPS: boolean = true;
export const FULL_PLAYERS: boolean = false;
