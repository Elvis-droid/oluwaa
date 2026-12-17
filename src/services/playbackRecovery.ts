import TrackPlayer from "react-native-track-player";
import { clearUnplayable, getSettings, markUnplayable } from "./appState";
import { contentUriForAsset } from "./audioFiles";
import { identifySong, needsIdentification } from "./identify";
import { applyMeta, getSongMeta, loadSongMeta } from "./songMeta";
import { Song } from "../types";

/**
 * When a track fails to open we don't give up straight away:
 *   1. retry it through its MediaStore address (content://…), which works
 *      even when the file *path* confuses the player;
 *   2. only if that also fails, mark the song as unplayable and move on so
 *      the queue keeps going instead of stalling.
 */
const retriedViaContent = new Set<string>();
let busy = false;

export async function handlePlaybackError(): Promise<void> {
  if (busy) return;
  busy = true;
  try {
    const index = await TrackPlayer.getActiveTrackIndex();
    if (index === undefined) return;
    const queue = await TrackPlayer.getQueue();
    const track = queue[index];
    if (!track) return;

    const id = String(track.id ?? "");
    const canRetry =
      /^\d+$/.test(id) && !retriedViaContent.has(id) && !String(track.url).startsWith("content://");

    if (canRetry) {
      retriedViaContent.add(id);
      await TrackPlayer.load({ ...track, url: contentUriForAsset(id) });
      await TrackPlayer.play();
      return;
    }

    if (id) await markUnplayable(id);
    if (index < queue.length - 1) {
      await TrackPlayer.skipToNext();
      await TrackPlayer.play();
    } else {
      await TrackPlayer.pause();
    }
  } catch {
    /* recovery is best-effort */
  } finally {
    busy = false;
  }
}

export async function handleTrackStartedPlaying(trackId: string | number | undefined) {
  if (trackId !== undefined) await clearUnplayable(String(trackId));
}

/**
 * When a song starts that has no confirmed artist yet, look it up online
 * and refresh what the lock screen / notification shows.
 */
export async function enrichActiveTrack(index: number | undefined): Promise<void> {
  try {
    if (index === undefined) return;
    const track = await TrackPlayer.getTrack(index);
    if (!track?.id) return;
    const id = String(track.id);

    await loadSongMeta();
    const settings = await getSettings();
    const song = {
      id,
      fileName: String(track.fileName ?? track.title ?? ""),
      duration: track.duration ?? 0,
    } as Song;

    if (settings.autoIdentifyArtists && song.fileName && needsIdentification(id)) {
      await identifySong(song);
    }
    if (!getSongMeta(id)) return;

    const [shown] = applyMeta([
      { ...song, title: "", artist: "", album: null, albumId: null, uri: "", modificationTime: 0 },
    ]);
    await TrackPlayer.updateMetadataForTrack(index, {
      title: shown.title,
      artist: shown.artist,
      ...(shown.album ? { album: shown.album } : {}),
    });
  } catch {
    /* metadata refresh is cosmetic */
  }
}
