/** Artist mode: build an album from one artist's songs, then see its first week. */
export type ArtistRoleId = 'intro' | 'lead' | 'banger' | 'feature' | 'slow' | 'deep' | 'outro';

export interface ArtistSong {
  id: string;
  artistId: string;
  artist: string;
  title: string;
  album: string;
  year: number;
  /** Game rating 0-100: how well known the song is, compared with this artist's other songs. */
  fame: number;
  /** Game rating 0-100: how much fans and critics respect it. */
  acclaim: number;
  /** Game rating 0-100. */
  energy: number;
  roles: ArtistRoleId[];
  isAlbumOpener: boolean;
  isAlbumCloser: boolean;
  isSingle: boolean;
  /** Was unsure once, so older challenge links may name it as left out. */
  unsure?: boolean;
  /** Never dealt: we couldn't confirm the song exists. */
  withheld?: boolean;
  features: string[];
}

export interface ArtistCatalog {
  id: string;
  name: string;
  /** Game number: base first-week units before album quality. */
  demand: number;
  songs: ArtistSong[];
  /** Positions in the full song list of songs left out of play. */
  hidden?: number[];
}

export interface ArtistPick {
  role: ArtistRoleId;
  song: ArtistSong;
  /** Times the hand was redealt (paid) before this pick. */
  reshuffles?: number;
  /** Picked with the once-per-draft Wildcard, from the whole board. */
  wildcard?: boolean;
  /** Grabbed while it played, before its name showed, for EAR_PRICE instead of its own price. */
  byEar?: boolean;
}

export interface ArtistReason {
  label: string;
  units: number;
}
