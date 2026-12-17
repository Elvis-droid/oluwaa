import AsyncStorage from "@react-native-async-storage/async-storage";
import { AppSettings, Playlist, Profile, SkinId, SortPref, VideoProgress } from "../types";

const KEYS = {
  favorites: "oluwaa:favorites", // string[] of song ids
  playlists: "oluwaa:playlists", // Playlist[]
  sortPref: "oluwaa:sortPref",
  skin: "oluwaa:skin",
  profile: "oluwaa:profile",
  videoFavorites: "oluwaa:videoFavorites",
  videoProgress: "oluwaa:videoProgress",
  videoSort: "oluwaa:videoSort",
  settings: "oluwaa:settings",
};

async function readJson<T>(key: string, fallback: T): Promise<T> {
  const raw = await AsyncStorage.getItem(key);
  if (!raw) return fallback;
  try {
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

// ---------- Favorites ----------

export async function getFavoriteIds(): Promise<string[]> {
  return readJson<string[]>(KEYS.favorites, []);
}

export async function toggleFavorite(songId: string): Promise<string[]> {
  const current = await getFavoriteIds();
  const next = current.includes(songId)
    ? current.filter((id) => id !== songId)
    : [...current, songId];
  await AsyncStorage.setItem(KEYS.favorites, JSON.stringify(next));
  return next;
}

// ---------- Playlists ----------

export async function getPlaylists(): Promise<Playlist[]> {
  return readJson<Playlist[]>(KEYS.playlists, []);
}

export async function createPlaylist(name: string): Promise<Playlist[]> {
  const current = await getPlaylists();
  const playlist: Playlist = {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
    name,
    songIds: [],
    createdAt: Date.now(),
  };
  const next = [...current, playlist];
  await AsyncStorage.setItem(KEYS.playlists, JSON.stringify(next));
  return next;
}

export async function addSongToPlaylist(
  playlistId: string,
  songId: string
): Promise<Playlist[]> {
  const current = await getPlaylists();
  const next = current.map((p) =>
    p.id === playlistId && !p.songIds.includes(songId)
      ? { ...p, songIds: [...p.songIds, songId] }
      : p
  );
  await AsyncStorage.setItem(KEYS.playlists, JSON.stringify(next));
  return next;
}

export async function removeSongFromPlaylist(
  playlistId: string,
  songId: string
): Promise<Playlist[]> {
  const current = await getPlaylists();
  const next = current.map((p) =>
    p.id === playlistId ? { ...p, songIds: p.songIds.filter((id) => id !== songId) } : p
  );
  await AsyncStorage.setItem(KEYS.playlists, JSON.stringify(next));
  return next;
}

// ---------- Sort preference ----------

const DEFAULT_SORT: SortPref = { field: "date", direction: "newOld" };

export async function getSortPref(): Promise<SortPref> {
  return readJson<SortPref>(KEYS.sortPref, DEFAULT_SORT);
}

export async function setSortPref(pref: SortPref): Promise<void> {
  await AsyncStorage.setItem(KEYS.sortPref, JSON.stringify(pref));
}

// ---------- Skin ----------

export async function getSkin(): Promise<SkinId> {
  return readJson<SkinId>(KEYS.skin, "default");
}

export async function setSkin(skin: SkinId): Promise<void> {
  await AsyncStorage.setItem(KEYS.skin, JSON.stringify(skin));
}

// ---------- Profile ----------

const DEFAULT_PROFILE: Profile = { name: "Listener", photoUri: null };

export async function getProfile(): Promise<Profile> {
  return readJson<Profile>(KEYS.profile, DEFAULT_PROFILE);
}

export async function setProfile(profile: Profile): Promise<void> {
  await AsyncStorage.setItem(KEYS.profile, JSON.stringify(profile));
}

/** Onboarding is only complete once a photo has been set — it's a
 * required field, not optional. */
export async function hasCompletedOnboarding(): Promise<boolean> {
  const profile = await getProfile();
  return !!profile.photoUri;
}


// ---------- Video: favorites, watch progress, sort ----------

export async function getVideoFavoriteIds(): Promise<string[]> {
  return readJson<string[]>(KEYS.videoFavorites, []);
}

export async function toggleVideoFavorite(videoId: string): Promise<string[]> {
  const current = await getVideoFavoriteIds();
  const next = current.includes(videoId)
    ? current.filter((id) => id !== videoId)
    : [...current, videoId];
  await AsyncStorage.setItem(KEYS.videoFavorites, JSON.stringify(next));
  return next;
}

const MAX_PROGRESS_ENTRIES = 300;

export async function getVideoProgressMap(): Promise<Record<string, VideoProgress>> {
  return readJson<Record<string, VideoProgress>>(KEYS.videoProgress, {});
}

export async function saveVideoProgress(videoId: string, position: number, duration: number) {
  if (!Number.isFinite(position) || !Number.isFinite(duration) || duration <= 0) return;
  const map = await getVideoProgressMap();
  map[videoId] = { position, duration, updatedAt: Date.now() };
  // Keep the history bounded: drop the oldest entries beyond the cap.
  const ids = Object.keys(map);
  if (ids.length > MAX_PROGRESS_ENTRIES) {
    ids
      .sort((a, b) => map[a].updatedAt - map[b].updatedAt)
      .slice(0, ids.length - MAX_PROGRESS_ENTRIES)
      .forEach((id) => delete map[id]);
  }
  await AsyncStorage.setItem(KEYS.videoProgress, JSON.stringify(map));
}

export async function clearVideoProgress(videoId?: string): Promise<void> {
  if (!videoId) {
    await AsyncStorage.removeItem(KEYS.videoProgress);
    return;
  }
  const map = await getVideoProgressMap();
  delete map[videoId];
  await AsyncStorage.setItem(KEYS.videoProgress, JSON.stringify(map));
}

export async function getVideoSortPref(): Promise<SortPref> {
  return readJson<SortPref>(KEYS.videoSort, DEFAULT_SORT);
}

export async function setVideoSortPref(pref: SortPref): Promise<void> {
  await AsyncStorage.setItem(KEYS.videoSort, JSON.stringify(pref));
}

// ---------- Settings ----------

export const DEFAULT_SETTINGS: AppSettings = {
  hideVoiceNotes: true,
  minSongSeconds: 0,
  autoIdentifyArtists: true,
  resumeVideos: true,
  autoplayNextVideo: true,
  seekStepSeconds: 10,
  subtitle: { size: 18, color: "white" },
};

export async function getSettings(): Promise<AppSettings> {
  const stored = await readJson<Partial<AppSettings>>(KEYS.settings, {});
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    subtitle: { ...DEFAULT_SETTINGS.subtitle, ...(stored.subtitle ?? {}) },
  };
}

export async function updateSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  const next = { ...(await getSettings()), ...patch };
  await AsyncStorage.setItem(KEYS.settings, JSON.stringify(next));
  return next;
}

/** Wipes cached lyrics for every song (they're re-downloaded on demand). */
export async function clearLyricsCache(): Promise<void> {
  const keys = await AsyncStorage.getAllKeys();
  const lyricKeys = keys.filter((k) => k.startsWith("oluwaa:lyrics:"));
  if (lyricKeys.length > 0) await AsyncStorage.multiRemove(lyricKeys);
}


// ---------- Songs the phone's decoder couldn't play ----------

const UNPLAYABLE_KEY = "oluwaa:unplayable";

export async function getUnplayableIds(): Promise<string[]> {
  return readJson<string[]>(UNPLAYABLE_KEY, []);
}

export async function markUnplayable(songId: string): Promise<void> {
  const ids = await getUnplayableIds();
  if (!ids.includes(songId)) await AsyncStorage.setItem(UNPLAYABLE_KEY, JSON.stringify([...ids, songId]));
}

export async function clearUnplayable(songId?: string): Promise<void> {
  if (!songId) {
    await AsyncStorage.removeItem(UNPLAYABLE_KEY);
    return;
  }
  const ids = await getUnplayableIds();
  if (ids.includes(songId)) {
    await AsyncStorage.setItem(UNPLAYABLE_KEY, JSON.stringify(ids.filter((i) => i !== songId)));
  }
}

// ---------- Lyrics timing (per song, in seconds; + delays the lyrics) ----------

export async function getLyricsOffset(songId: string): Promise<number> {
  const raw = await AsyncStorage.getItem(`oluwaa:lyricsOffset:${songId}`);
  const n = raw === null ? 0 : parseFloat(raw);
  return Number.isFinite(n) ? n : 0;
}

export async function setLyricsOffset(songId: string, seconds: number): Promise<void> {
  const key = `oluwaa:lyricsOffset:${songId}`;
  if (Math.abs(seconds) < 0.05) await AsyncStorage.removeItem(key);
  else await AsyncStorage.setItem(key, String(Math.round(seconds * 10) / 10));
}
