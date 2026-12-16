import { useCallback, useEffect, useMemo, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import { confirmAndDeleteVideo, ensureMediaPermission, scanDeviceVideos } from "../services/deviceLibrary";
import {
  clearVideoProgress,
  getVideoFavoriteIds,
  getVideoProgressMap,
  getVideoSortPref,
  setVideoSortPref,
  toggleVideoFavorite,
} from "../services/appState";
import { sortVideos } from "../services/sort";
import { SortPref, VideoItem, VideoProgress } from "../types";

// The scan is live, but screens that open back-to-back (list -> folder)
// reuse a result younger than a minute instead of rescanning.
let cache: { at: number; videos: VideoItem[] } | null = null;
const CACHE_MS = 60_000;

export function useVideoLibrary() {
  const [videos, setVideos] = useState<VideoItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [denied, setDenied] = useState(false);
  const [progress, setProgress] = useState<Record<string, VideoProgress>>({});
  const [favoriteIds, setFavoriteIds] = useState<string[]>([]);
  const [sortPref, setSortPrefState] = useState<SortPref>({ field: "date", direction: "newOld" });

  const load = useCallback(async (force = false) => {
    setLoading(true);
    const granted = await ensureMediaPermission("video");
    if (!granted) {
      setDenied(true);
      setLoading(false);
      return;
    }
    setDenied(false);
    if (!force && cache && Date.now() - cache.at < CACHE_MS) {
      setVideos(cache.videos);
    } else {
      const scanned = await scanDeviceVideos();
      cache = { at: Date.now(), videos: scanned };
      setVideos(scanned);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // Watch progress / favorites change inside the player, so re-read on focus.
  useFocusEffect(
    useCallback(() => {
      getVideoProgressMap().then(setProgress);
      getVideoFavoriteIds().then(setFavoriteIds);
      getVideoSortPref().then(setSortPrefState);
    }, [])
  );

  const sorted = useMemo(() => sortVideos(videos, sortPref), [videos, sortPref]);

  const toggleFavorite = useCallback(async (id: string) => {
    setFavoriteIds(await toggleVideoFavorite(id));
  }, []);

  const forgetProgress = useCallback(async (id: string) => {
    await clearVideoProgress(id);
    setProgress(await getVideoProgressMap());
  }, []);

  const clearHistory = useCallback(async () => {
    await clearVideoProgress();
    setProgress({});
  }, []);

  const remove = useCallback(async (video: VideoItem) => {
    const deleted = await confirmAndDeleteVideo(video);
    if (!deleted) return;
    setVideos((prev) => prev.filter((v) => v.id !== video.id));
    if (cache) cache.videos = cache.videos.filter((v) => v.id !== video.id);
    await forgetProgress(video.id);
  }, [forgetProgress]);

  const changeSort = useCallback(async (pref: SortPref) => {
    setSortPrefState(pref);
    await setVideoSortPref(pref);
  }, []);

  return {
    videos: sorted,
    loading,
    denied,
    progress,
    favoriteIds,
    sortPref,
    reload: load,
    toggleFavorite,
    forgetProgress,
    clearHistory,
    remove,
    changeSort,
  };
}

export type VideoLibrary = ReturnType<typeof useVideoLibrary>;
