import AsyncStorage from "@react-native-async-storage/async-storage";
import { Song } from "../types";
import { guessQuery } from "./lyrics";

/**
 * What Oluwaa knows about each song beyond its file name: an artist/title
 * found online, and a real duration learned the first time it played
 * (MediaStore reports 0:00 for some files). Persisted as one small JSON map.
 */
export type SongMeta = {
  artist?: string;
  title?: string;
  album?: string;
  duration?: number; // seconds, learned from the player
  online?: boolean; // true once an online lookup confirmed artist/title
  triedAt?: number; // last online attempt, so misses aren't retried every launch
};

const KEY = "oluwaa:songMeta";
let store: Record<string, SongMeta> = {};
let loading: Promise<void> | null = null;
const listeners = new Set<() => void>();
let persistTimer: ReturnType<typeof setTimeout> | null = null;
let notifyTimer: ReturnType<typeof setTimeout> | null = null;

export function loadSongMeta(): Promise<void> {
  if (!loading) {
    loading = AsyncStorage.getItem(KEY)
      .then((raw) => {
        if (raw) store = { ...JSON.parse(raw), ...store };
      })
      .catch(() => {});
  }
  return loading;
}

export function getSongMeta(id: string): SongMeta | undefined {
  return store[id];
}

export function allSongMeta(): Record<string, SongMeta> {
  return store;
}

function persistSoon() {
  if (persistTimer) return;
  persistTimer = setTimeout(() => {
    persistTimer = null;
    AsyncStorage.setItem(KEY, JSON.stringify(store)).catch(() => {});
  }, 1500);
}

function notifySoon() {
  if (notifyTimer) return;
  notifyTimer = setTimeout(() => {
    notifyTimer = null;
    listeners.forEach((l) => l());
  }, 400); // batch bursts from the background identifier into one refresh
}

export function patchSongMeta(id: string, patch: Partial<SongMeta>) {
  store[id] = { ...store[id], ...patch };
  persistSoon();
  notifySoon();
}

/** Forget every online result so artists get looked up again. */
export function resetOnlineMeta() {
  for (const id of Object.keys(store)) {
    const { duration } = store[id];
    store[id] = duration ? { duration } : {};
  }
  persistSoon();
  notifySoon();
}

export function subscribeSongMeta(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

// ---------- display ----------

const UNKNOWN_ARTIST = "Unknown artist";

/** "01", "Track", "Audio" etc. are file-name leftovers, not artists. */
function plausibleArtist(name: string): boolean {
  if (!/[A-Za-z\u00c0-\u024f\u0400-\u04ff]{2}/.test(name)) return false;
  return !/^(track|audio|video|unknown|various|untitled|new recording)\b/i.test(name);
}

/**
 * Display title/artist/duration for a song. Always derived from the
 * immutable file name + stored meta, so applying it twice is harmless.
 * Before any online lookup the artist comes from "Artist - Title" file names.
 */
export function applyMeta(songs: Song[]): Song[] {
  return songs.map((song) => {
    const meta = store[song.id];
    const guess = guessQuery(song.fileName);
    const guessedArtist = plausibleArtist(guess.artist) ? guess.artist : "";
    return {
      ...song,
      title: meta?.title ?? (guess.title || song.fileName),
      artist: meta?.artist ?? (guessedArtist || UNKNOWN_ARTIST),
      album: meta?.album ?? song.album,
      duration: song.duration > 0 ? song.duration : meta?.duration ?? 0,
    };
  });
}

export function isUnknownArtist(artist: string): boolean {
  return artist === UNKNOWN_ARTIST;
}

/** The lead artist: "WSTRN ft. BackRoad Gee" -> "WSTRN". */
export function leadArtist(artist: string): string {
  return artist.split(/\s+(?:ft\.?|feat\.?|featuring|x|&|,)\s+|\s*,\s*/i)[0].trim();
}

// ---------- artists ----------

export function artistKey(artist: string): string {
  return leadArtist(artist).toLowerCase();
}

export type ArtistGroup = { key: string; name: string; count: number };

/** One entry per lead artist, alphabetical, with "Unknown artist" last. */
export function groupByArtist(songs: Song[]): ArtistGroup[] {
  const groups = new Map<string, ArtistGroup>();
  for (const s of songs) {
    const key = artistKey(s.artist);
    const existing = groups.get(key);
    if (existing) existing.count++;
    else groups.set(key, { key, name: leadArtist(s.artist), count: 1 });
  }
  return [...groups.values()].sort((a, b) => {
    const au = isUnknownArtist(a.name);
    const bu = isUnknownArtist(b.name);
    if (au !== bu) return au ? 1 : -1;
    return a.name.localeCompare(b.name);
  });
}
