/**
 * Song is a live view of a device MediaLibrary audio asset — nothing is
 * persisted about it. It's re-derived from expo-media-library every time
 * the app scans (app open, pull-to-refresh, permission grant).
 */
export type Song = {
  id: string; // MediaLibrary asset id
  title: string; // display title (cleaned/identified); starts as the file name
  fileName: string; // file name without extension — the stable source for lookups
  artist: string; // display artist; "Unknown artist" until detected
  album: string | null; // from MediaLibrary album grouping, Android only
  albumId: string | null;
  uri: string; // original on-device location, played directly from here
  duration: number; // seconds
  modificationTime: number;
};

export type Album = {
  id: string;
  title: string;
  assetCount: number;
};

/** User-created or system playlist. Stores only song ids — resolved
 * against the live scan at render time, never its own copy of song data. */
export type Playlist = {
  id: string;
  name: string;
  songIds: string[];
  isSystem?: boolean; // "All" / "Favorites"
  createdAt: number;
};

export type SortField = "date" | "name" | "size" | "length";
export type SortDirection = "newOld" | "oldNew";
export type SortPref = { field: SortField; direction: SortDirection };

export type SkinId = "default" | "floral" | "romantic" | "smokePaint" | "nature";

/** The Now Playing repeat/shuffle control cycles through these in order. */
export type RepeatCycleMode = "off" | "random" | "single" | "repeat";

/** The mandatory profile set up on first launch. photoUri doubles as the
 * music thumbnail everywhere art would otherwise show, since the device
 * scan has no embedded album art to read. */
export type Profile = {
  name: string;
  photoUri: string | null;
};

export type MusicStackParamList = {
  Home: undefined;
  NowPlaying: undefined;
  Queue: undefined;
  Skins: undefined;
  Search: undefined;
  PlaylistDetail: { playlistId: string };
  AlbumSongs: { albumId: string; albumTitle: string };
  ArtistSongs: { artist: string };
};

export type RootTabParamList = {
  MusicStack: undefined;
  VideoStack: undefined;
  Me: undefined;
};

/** Top-level stack: the tabs, plus the full-screen video player that
 * sits above them so it can hide the tab bar and rotate to landscape. */
export type RootStackParamList = {
  Tabs: undefined;
  VideoPlayer: undefined;
};

export type VideoStackParamList = {
  VideoHome: undefined;
  VideoFolder: { albumId: string; title: string };
};

/** Live view of a device video asset — nothing about it is persisted. */
export type VideoItem = {
  id: string;
  title: string;
  uri: string;
  duration: number; // seconds
  width: number;
  height: number;
  modificationTime: number;
  albumId: string | null;
};

export type VideoFolder = {
  id: string;
  title: string;
  count: number;
};

/** Where the user stopped watching, keyed by video id. */
export type VideoProgress = {
  position: number; // seconds
  duration: number; // seconds
  updatedAt: number;
};

export type SubtitleStyle = {
  size: number; // px
  color: "white" | "yellow" | "cyan";
};

export type AppSettings = {
  hideVoiceNotes: boolean; // hide WhatsApp voice notes from Music
  minSongSeconds: 0 | 10 | 30 | 60; // hide audio shorter than this (0 = off)
  autoIdentifyArtists: boolean;
  resumeVideos: boolean;
  autoplayNextVideo: boolean;
  seekStepSeconds: 5 | 10 | 15 | 30;
  subtitle: SubtitleStyle;
};
