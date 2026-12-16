import React from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { VideoItem, VideoProgress } from "../types";
import { VideoThumb } from "./VideoThumb";
import { formatDate, resolutionLabel } from "../utils/format";
import { colors, radius, type } from "../theme/colors";

type Props = {
  video: VideoItem;
  progress?: VideoProgress;
  isFavorite: boolean;
  onPress: () => void;
  onOverflow: () => void;
};

export function VideoRow({ video, progress, isFavorite, onPress, onOverflow }: Props) {
  const watched = progress && progress.duration > 0 ? progress.position / progress.duration : undefined;
  const meta = [resolutionLabel(video.width, video.height), formatDate(video.modificationTime)]
    .filter(Boolean)
    .join(" · ");

  return (
    <Pressable
      onPress={onPress}
      style={({ pressed }) => [styles.row, pressed && { opacity: 0.7 }]}
    >
      <VideoThumb video={video} width={124} height={70} progress={watched} />
      <View style={styles.meta}>
        <Text numberOfLines={2} style={styles.title}>
          {video.title}
        </Text>
        <View style={styles.subRow}>
          {isFavorite && <Ionicons name="star" size={12} color="#E8C34C" style={{ marginRight: 4 }} />}
          <Text numberOfLines={1} style={styles.sub}>
            {meta}
          </Text>
        </View>
      </View>
      <Pressable onPress={onOverflow} hitSlop={10} style={styles.overflow}>
        <Ionicons name="ellipsis-vertical" size={18} color={colors.textSecondary} />
      </Pressable>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: radius.md,
  },
  meta: { flex: 1, marginLeft: 12, marginRight: 6 },
  title: { fontFamily: type.bodySemiBold, color: colors.textPrimary, fontSize: 14, lineHeight: 19 },
  subRow: { flexDirection: "row", alignItems: "center", marginTop: 4 },
  sub: { fontFamily: type.body, color: colors.textSecondary, fontSize: 12 },
  overflow: { padding: 4 },
});
