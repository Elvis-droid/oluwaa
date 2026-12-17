import React, { useEffect, useMemo, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Linking,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { useNavigation } from "@react-navigation/native";
import Ionicons from "@expo/vector-icons/Ionicons";

import { ScreenBackground } from "../components/ScreenBackground";
import { SegmentTabs } from "../components/SegmentTabs";
import { SortDialogModal } from "../components/SortDialogModal";
import { PlaylistCard } from "../components/PlaylistCard";
import { VideoListView } from "../components/VideoListView";
import { VideoThumb } from "../components/VideoThumb";
import { useVideoLibrary } from "../hooks/useVideoLibrary";
import { groupVideosByFolder } from "../services/deviceLibrary";
import { setVideoQueue } from "../services/videoQueue";
import { VideoFolder, VideoItem } from "../types";
import { colors, radius, type, spacing } from "../theme/colors";

type TabKey = "all" | "folders" | "favorites" | "history";
const TABS: { key: TabKey; label: string }[] = [
  { key: "all", label: "All Videos" },
  { key: "folders", label: "Folders" },
  { key: "favorites", label: "Favorites" },
  { key: "history", label: "History" },
];

/** Started but not finished: past the first few seconds, not near the end. */
function isInProgress(position: number, duration: number) {
  return position > 5 && duration > 0 && position < duration - 10;
}

export function VideoHomeScreen() {
  const navigation = useNavigation<any>();
  const lib = useVideoLibrary();
  const [tab, setTab] = useState<TabKey>("all");
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState("");
  const [sortOpen, setSortOpen] = useState(false);
  const [folders, setFolders] = useState<VideoFolder[]>([]);

  useEffect(() => {
    if (lib.videos.length === 0) {
      setFolders([]);
      return;
    }
    groupVideosByFolder(lib.videos).then((g) => setFolders(g.folders));
  }, [lib.videos]);

  const q = query.trim().toLowerCase();
  const matches = (v: VideoItem) => !q || v.title.toLowerCase().includes(q);

  const allVideos = useMemo(() => lib.videos.filter(matches), [lib.videos, q]);
  const favorites = useMemo(
    () => lib.videos.filter((v) => lib.favoriteIds.includes(v.id)).filter(matches),
    [lib.videos, lib.favoriteIds, q]
  );
  const history = useMemo(
    () =>
      lib.videos
        .filter((v) => lib.progress[v.id])
        .sort((a, b) => lib.progress[b.id].updatedAt - lib.progress[a.id].updatedAt)
        .filter(matches),
    [lib.videos, lib.progress, q]
  );
  const continueItems = useMemo(
    () => history.filter((v) => isInProgress(lib.progress[v.id].position, lib.progress[v.id].duration)).slice(0, 12),
    [history, lib.progress]
  );

  const playFrom = (items: VideoItem[], index: number) => {
    setVideoQueue(items, index);
    navigation.navigate("VideoPlayer");
  };

  if (lib.denied) {
    return (
      <ScreenBackground>
        <View style={styles.centerWrap}>
          <Ionicons name="videocam-outline" size={40} color={colors.textSecondary} />
          <Text style={styles.centerTitle}>Access to your videos is off</Text>
          <Text style={styles.centerBody}>
            Oluwaa plays videos straight from your device — nothing is copied or uploaded. Allow
            access to photos and videos to see them here.
          </Text>
          <Pressable style={styles.primaryBtn} onPress={() => lib.reload(true)}>
            <Text style={styles.primaryBtnLabel}>Grant access</Text>
          </Pressable>
          <Pressable onPress={() => Linking.openSettings()} hitSlop={8}>
            <Text style={styles.linkLabel}>Open app settings</Text>
          </Pressable>
        </View>
      </ScreenBackground>
    );
  }

  const continueHeader =
    tab === "all" && !q && continueItems.length > 0 ? (
      <View style={styles.continueWrap}>
        <Text style={styles.sectionTitle}>Continue watching</Text>
        <FlatList
          horizontal
          showsHorizontalScrollIndicator={false}
          data={continueItems}
          keyExtractor={(v) => v.id}
          contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}
          renderItem={({ item, index }) => {
            const p = lib.progress[item.id];
            return (
              <Pressable onPress={() => playFrom(continueItems, index)} style={{ width: 150 }}>
                <VideoThumb video={item} width={150} height={84} progress={p.position / p.duration} showDuration={false} />
                <Text numberOfLines={1} style={styles.continueTitle}>
                  {item.title}
                </Text>
              </Pressable>
            );
          }}
        />
        <Text style={[styles.sectionTitle, { marginTop: spacing(4) }]}>All videos</Text>
      </View>
    ) : null;

  const historyHeader =
    tab === "history" && history.length > 0 ? (
      <Pressable onPress={lib.clearHistory} style={styles.clearRow}>
        <Ionicons name="trash-outline" size={15} color={colors.textMuted} />
        <Text style={styles.clearLabel}>Clear all history</Text>
      </Pressable>
    ) : null;

  return (
    <ScreenBackground>
      <View style={styles.header}>
        <View style={styles.headerTop}>
          <View>
            <Text style={styles.eyebrow}>On your device</Text>
            <Text style={styles.title}>Videos</Text>
          </View>
          <View style={styles.headerActions}>
            <Pressable onPress={() => setSortOpen(true)} hitSlop={10} style={styles.iconBtn}>
              <Ionicons name="swap-vertical" size={20} color={colors.textPrimary} />
            </Pressable>
            <Pressable
              onPress={() => {
                setSearching((s) => !s);
                setQuery("");
              }}
              hitSlop={10}
              style={styles.iconBtn}
            >
              <Ionicons name={searching ? "close" : "search"} size={21} color={colors.textPrimary} />
            </Pressable>
          </View>
        </View>

        {searching && (
          <View style={styles.searchBox}>
            <Ionicons name="search" size={16} color={colors.textMuted} />
            <TextInput
              value={query}
              onChangeText={setQuery}
              placeholder="Search videos"
              placeholderTextColor={colors.textMuted}
              style={styles.searchInput}
              autoFocus
            />
          </View>
        )}
      </View>

      <SegmentTabs tabs={TABS} active={tab} onChange={setTab} />
      <View style={{ height: spacing(2) }} />

      {lib.loading && lib.videos.length === 0 ? (
        <View style={styles.centerWrap}>
          <ActivityIndicator color={colors.brandBright} />
        </View>
      ) : (
        <>
          {tab === "all" && (
            <VideoListView
              lib={lib}
              videos={allVideos}
              header={continueHeader}
              emptyTitle={q ? "No matches" : "No videos found"}
              emptyBody={q ? "Try a different word." : "Nothing turned up in your device's video library. Pull down to rescan."}
            />
          )}

          {tab === "favorites" && (
            <VideoListView
              lib={lib}
              videos={favorites}
              emptyTitle="No favorite videos"
              emptyBody="Open a video's ⋮ menu and choose Add to Favorites."
            />
          )}

          {tab === "history" && (
            <VideoListView
              lib={lib}
              videos={history}
              header={historyHeader}
              emptyTitle="No watch history"
              emptyBody="Videos you start watching show up here so you can pick up where you left off."
            />
          )}

          {tab === "folders" && (
            <FlatList
              style={{ flex: 1 }}
              data={folders}
              keyExtractor={(f) => f.id}
              contentContainerStyle={{ paddingBottom: 40 }}
              renderItem={({ item }) => (
                <PlaylistCard
                  title={item.title}
                  count={item.count}
                  unit={item.count === 1 ? "video" : "videos"}
                  icon="folder"
                  iconColor={colors.waveAmber}
                  onPress={() => navigation.navigate("VideoFolder", { albumId: item.id, title: item.title })}
                  onPlay={() => navigation.navigate("VideoFolder", { albumId: item.id, title: item.title })}
                />
              )}
              ListEmptyComponent={
                <View style={styles.empty}>
                  <Text style={styles.centerTitle}>No folders</Text>
                </View>
              }
            />
          )}
        </>
      )}

      <SortDialogModal
        visible={sortOpen}
        value={lib.sortPref}
        onCancel={() => setSortOpen(false)}
        onConfirm={(pref) => {
          lib.changeSort(pref);
          setSortOpen(false);
        }}
      />
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  header: { paddingHorizontal: 20, paddingTop: spacing(6), paddingBottom: spacing(2) },
  headerTop: { flexDirection: "row", alignItems: "flex-start", justifyContent: "space-between" },
  headerActions: { flexDirection: "row", gap: 10, marginTop: 2 },
  iconBtn: {
    width: 40,
    height: 40,
    borderRadius: 999,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: colors.bgCard,
  },
  eyebrow: {
    fontFamily: type.bodySemiBold,
    color: colors.brandBright,
    fontSize: 12,
    letterSpacing: 1.2,
    textTransform: "uppercase",
  },
  title: { fontFamily: type.displayBold, color: colors.textPrimary, fontSize: 32 },
  searchBox: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    backgroundColor: colors.bgCard,
    borderRadius: radius.pill,
    paddingHorizontal: 14,
    paddingVertical: 9,
    marginTop: spacing(3),
  },
  searchInput: { flex: 1, fontFamily: type.body, color: colors.textPrimary, fontSize: 14 },
  continueWrap: { marginBottom: spacing(2) },
  sectionTitle: {
    fontFamily: type.bodySemiBold,
    color: colors.textSecondary,
    fontSize: 12,
    letterSpacing: 1,
    textTransform: "uppercase",
    paddingHorizontal: 20,
    marginBottom: spacing(2),
  },
  continueTitle: { fontFamily: type.bodySemiBold, color: colors.textPrimary, fontSize: 12, marginTop: 6 },
  clearRow: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 20, paddingBottom: spacing(2) },
  clearLabel: { fontFamily: type.body, color: colors.textMuted, fontSize: 12 },
  centerWrap: { flex: 1, alignItems: "center", justifyContent: "center", paddingHorizontal: 32, gap: 12 },
  centerTitle: { fontFamily: type.displayBold, color: colors.textPrimary, fontSize: 18, textAlign: "center" },
  centerBody: { fontFamily: type.body, color: colors.textSecondary, fontSize: 14, lineHeight: 20, textAlign: "center" },
  primaryBtn: { backgroundColor: colors.brandBright, borderRadius: 999, paddingVertical: 12, paddingHorizontal: 28, marginTop: 8 },
  primaryBtnLabel: { fontFamily: type.bodySemiBold, color: colors.bg, fontSize: 14 },
  linkLabel: { fontFamily: type.body, color: colors.textMuted, fontSize: 13, marginTop: 4 },
  empty: { paddingHorizontal: 24, marginTop: spacing(10) },
});
