import { Alert } from "react-native";
import * as MediaLibrary from "expo-media-library";
import { Album, Song, VideoFolder, VideoItem } from "../types";
import { getSettings } from "./appState";
import { isVoiceNote, isVoiceNoteFolder, normalizeFileUri } from "./audioFiles";

function stripExtension(filename: string): string {
  return filename.replace(/\.[^/.]+$/, "");
}

type MediaKind = "audio" | "video";

/**
 * Asks only for the permission group the screen needs (Android 13+ has
 * separate "music and audio" and "photos and videos" prompts). Older
 * Android versions simply ignore the granular list.
 */
export async function ensureMediaPermission(kind: MediaKind = "audio"): Promise<boolean> {
  const granular = [kind] as any;
  const current = await (MediaLibrary as any).getPermissionsAsync(false, granular);
  if (current.status === "granted") return true;
  const requested = await (MediaLibrary as any).requestPermissionsAsync(false, granular);
  return requested.status === "granted";
}

function assetToSong(asset: MediaLibrary.Asset): Song {
  const fileName = stripExtension(asset.filename);
  return {
    id: asset.id,
    title: fileName,
    fileName,
    artist: "Unknown artist", // replaced by applyMeta() with the detected artist
    album: null,
    albumId: (asset as any).albumId ?? null,
    // Re-encoded so names with # % ? & [ ] still open in the player.
    uri: normalizeFileUri(asset.uri),
    duration: asset.duration ?? 0,
    modificationTime: asset.modificationTime ?? 0,
  };
}

/** Removes what shouldn't appear in a music list, per the user's settings. */
async function filterMusic(songs: Song[]): Promise<Song[]> {
  const { hideVoiceNotes, minSongSeconds } = await getSettings();
  return songs.filter((s) => {
    if (hideVoiceNotes && isVoiceNote(s.uri, s.fileName)) return false;
    // duration 0 means "unknown", not "short" — never hide those
    if (minSongSeconds > 0 && s.duration > 0 && s.duration < minSongSeconds) return false;
    return true;
  });
}

/**
 * Scans the device's audio media store live. No SQLite, no copy step —
 * this is called fresh every time the Home screen needs the song list.
 * Paginates in batches of 200 until the full audio library is read.
 */
export async function scanDeviceAudio(): Promise<Song[]> {
  const granted = await ensureMediaPermission();
  if (!granted) return [];

  const songs: Song[] = [];
  let after: string | undefined;
  let hasNextPage = true;

  while (hasNextPage) {
    const page = await MediaLibrary.getAssetsAsync({
      mediaType: MediaLibrary.MediaType.audio,
      first: 200,
      after,
      sortBy: [MediaLibrary.SortBy.modificationTime],
    });
    songs.push(...page.assets.map(assetToSong));
    hasNextPage = page.hasNextPage;
    after = page.endCursor;
    // Safety cap so a huge library can't loop indefinitely.
    if (songs.length > 5000) break;
  }

  return filterMusic(songs);
}

export async function scanAlbums(): Promise<Album[]> {
  const granted = await ensureMediaPermission();
  if (!granted) return [];

  const albums = await MediaLibrary.getAlbumsAsync({
    includeSmartAlbums: false,
  });

  // Filter to albums that actually contain audio; getAlbumsAsync on
  // Android returns all media store buckets, not just audio ones.
  const audioAlbums: Album[] = [];
  const { hideVoiceNotes } = await getSettings();
  for (const album of albums) {
    if (hideVoiceNotes && isVoiceNoteFolder(album.title)) continue;
    const probe = await MediaLibrary.getAssetsAsync({
      album,
      mediaType: MediaLibrary.MediaType.audio,
      first: 1,
    });
    if (probe.totalCount > 0) {
      audioAlbums.push({ id: album.id, title: album.title, assetCount: probe.totalCount });
    }
  }
  return audioAlbums;
}

export async function scanAlbumSongs(albumId: string): Promise<Song[]> {
  const granted = await ensureMediaPermission();
  if (!granted) return [];

  const page = await MediaLibrary.getAssetsAsync({
    album: albumId,
    mediaType: MediaLibrary.MediaType.audio,
    first: 500,
  });
  return filterMusic(page.assets.map(assetToSong));
}

/**
 * Permanently deletes the file from the device's media store — not a
 * playlist removal, the actual on-disk audio file. Android raises its
 * own system confirmation for this (MediaStore.createDeleteRequest on
 * Android 11+), on top of whatever in-app confirmation the caller adds.
 * Returns true if the asset was removed.
 */
export async function deleteSongPermanently(songId: string): Promise<boolean> {
  try {
    return await MediaLibrary.deleteAssetsAsync([songId]);
  } catch {
    return false;
  }
}

/** Shared confirm-then-delete flow so every screen's "Delete from
 * device" action behaves identically. Resolves true only if the file
 * was actually removed. */
export function confirmAndDeleteSong(song: Song): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      "Delete this song?",
      `"${song.title}" will be permanently deleted from your device. This can't be undone.`,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => resolve(await deleteSongPermanently(song.id)),
        },
      ]
    );
  });
}


// ---------------------------- Video ----------------------------

function assetToVideo(asset: MediaLibrary.Asset): VideoItem {
  return {
    id: asset.id,
    title: stripExtension(asset.filename),
    uri: normalizeFileUri(asset.uri),
    duration: asset.duration ?? 0,
    width: asset.width ?? 0,
    height: asset.height ?? 0,
    modificationTime: asset.modificationTime ?? 0,
    albumId: (asset as any).albumId ?? null,
  };
}

/** Live scan of every video on the device — nothing is copied or stored. */
export async function scanDeviceVideos(): Promise<VideoItem[]> {
  const granted = await ensureMediaPermission("video");
  if (!granted) return [];

  const videos: VideoItem[] = [];
  let after: string | undefined;
  let hasNextPage = true;

  while (hasNextPage) {
    const page = await MediaLibrary.getAssetsAsync({
      mediaType: MediaLibrary.MediaType.video,
      first: 200,
      after,
      sortBy: [MediaLibrary.SortBy.modificationTime],
    });
    videos.push(...page.assets.map(assetToVideo));
    hasNextPage = page.hasNextPage;
    after = page.endCursor;
    if (videos.length > 5000) break;
  }
  return videos;
}

/** Groups already-scanned videos into device folders. Folder names come
 * from one getAlbumsAsync call, so there's no per-folder probing. */
export async function groupVideosByFolder(
  videos: VideoItem[]
): Promise<{ folders: VideoFolder[]; byFolder: Record<string, VideoItem[]> }> {
  const albums = await MediaLibrary.getAlbumsAsync({ includeSmartAlbums: false });
  const titles = new Map(albums.map((a) => [a.id, a.title]));

  const byFolder: Record<string, VideoItem[]> = {};
  for (const v of videos) {
    const key = v.albumId ?? "unknown";
    (byFolder[key] ??= []).push(v);
  }
  const folders: VideoFolder[] = Object.keys(byFolder)
    .map((id) => ({
      id,
      title: titles.get(id) ?? "Other videos",
      count: byFolder[id].length,
    }))
    .sort((a, b) => a.title.localeCompare(b.title));
  return { folders, byFolder };
}

/** Cheap totals for the Me screen (reads totalCount, not the files). */
export async function countDeviceMedia(): Promise<{ songs: number; videos: number }> {
  const [audioOk, videoOk] = await Promise.all([
    MediaLibrary.getPermissionsAsync(false, ["audio"] as any).then((p) => p.status === "granted"),
    MediaLibrary.getPermissionsAsync(false, ["video"] as any).then((p) => p.status === "granted"),
  ]);
  const count = async (ok: boolean, mediaType: MediaLibrary.MediaTypeValue) =>
    ok ? (await MediaLibrary.getAssetsAsync({ mediaType, first: 1 })).totalCount : 0;
  const [songs, videos] = await Promise.all([
    count(audioOk, MediaLibrary.MediaType.audio),
    count(videoOk, MediaLibrary.MediaType.video),
  ]);
  return { songs, videos };
}

export function confirmAndDeleteVideo(video: VideoItem): Promise<boolean> {
  return new Promise((resolve) => {
    Alert.alert(
      "Delete this video?",
      `"${video.title}" will be permanently deleted from your device. This can't be undone.`,
      [
        { text: "Cancel", style: "cancel", onPress: () => resolve(false) },
        {
          text: "Delete",
          style: "destructive",
          onPress: async () => resolve(await deleteSongPermanently(video.id)),
        },
      ]
    );
  });
}
