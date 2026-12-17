import React, { useState } from "react";
import { Alert, FlatList, RefreshControl, StyleSheet, Text, View } from "react-native";
import { useNavigation } from "@react-navigation/native";
import { VideoLibrary } from "../hooks/useVideoLibrary";
import { setVideoQueue } from "../services/videoQueue";
import { VideoItem } from "../types";
import { VideoRow } from "./VideoRow";
import { VideoActionSheet } from "./VideoActionSheet";
import { formatClock, formatDate, resolutionLabel } from "../utils/format";
import { colors, type, spacing } from "../theme/colors";

type Props = {
  lib: VideoLibrary;
  videos: VideoItem[]; // already filtered/ordered by the caller
  header?: React.ReactElement | null;
  emptyTitle: string;
  emptyBody: string;
};

/** A scrolling list of videos with the shared long-press/overflow actions. */
export function VideoListView({ lib, videos, header, emptyTitle, emptyBody }: Props) {
  const navigation = useNavigation<any>();
  const [sheetVideo, setSheetVideo] = useState<VideoItem | null>(null);

  const play = (index: number) => {
    setVideoQueue(videos, index);
    navigation.navigate("VideoPlayer");
  };

  const showDetails = (v: VideoItem) => {
    Alert.alert(
      v.title,
      [
        `Duration: ${formatClock(v.duration)}`,
        v.width && v.height ? `Resolution: ${v.width}×${v.height} (${resolutionLabel(v.width, v.height)})` : null,
        v.modificationTime ? `Date: ${formatDate(v.modificationTime)}` : null,
      ]
        .filter(Boolean)
        .join("\n")
    );
  };

  return (
    <>
      <FlatList
        style={styles.list}
        data={videos}
        keyExtractor={(v) => v.id}
        contentContainerStyle={styles.content}
        ListHeaderComponent={header}
        refreshControl={
          <RefreshControl refreshing={false} onRefresh={() => lib.reload(true)} tintColor={colors.brandBright} />
        }
        initialNumToRender={12}
        windowSize={7}
        renderItem={({ item, index }) => (
          <VideoRow
            video={item}
            progress={lib.progress[item.id]}
            isFavorite={lib.favoriteIds.includes(item.id)}
            onPress={() => play(index)}
            onOverflow={() => setSheetVideo(item)}
          />
        )}
        ListEmptyComponent={
          lib.loading ? null : (
            <View style={styles.empty}>
              <Text style={styles.emptyTitle}>{emptyTitle}</Text>
              <Text style={styles.emptyBody}>{emptyBody}</Text>
            </View>
          )
        }
      />

      <VideoActionSheet
        video={sheetVideo}
        isFavorite={!!sheetVideo && lib.favoriteIds.includes(sheetVideo.id)}
        hasHistory={!!sheetVideo && !!lib.progress[sheetVideo.id]}
        onClose={() => setSheetVideo(null)}
        onPlay={() => {
          const i = videos.findIndex((v) => v.id === sheetVideo?.id);
          setSheetVideo(null);
          if (i >= 0) play(i);
        }}
        onToggleFavorite={() => {
          if (sheetVideo) lib.toggleFavorite(sheetVideo.id);
          setSheetVideo(null);
        }}
        onDetails={() => {
          const v = sheetVideo;
          setSheetVideo(null);
          if (v) showDetails(v);
        }}
        onRemoveHistory={() => {
          if (sheetVideo) lib.forgetProgress(sheetVideo.id);
          setSheetVideo(null);
        }}
        onDelete={() => {
          const v = sheetVideo;
          setSheetVideo(null);
          if (v) lib.remove(v);
        }}
      />
    </>
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { paddingBottom: 40 },
  empty: { paddingHorizontal: 24, marginTop: spacing(10) },
  emptyTitle: { fontFamily: type.displayBold, color: colors.textPrimary, fontSize: 18, marginBottom: 8 },
  emptyBody: { fontFamily: type.body, color: colors.textSecondary, fontSize: 14, lineHeight: 20 },
});
