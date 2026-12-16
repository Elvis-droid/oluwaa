import React, { useEffect, useState } from "react";
import { Image, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { VideoItem } from "../types";
import { getCachedThumbnail, getThumbnail } from "../services/thumbnails";
import { formatClock } from "../utils/format";
import { colors, radius, type } from "../theme/colors";

type Props = {
  video: VideoItem;
  width: number;
  height: number;
  /** 0..1 — draws a watched-progress bar along the bottom edge. */
  progress?: number;
  showDuration?: boolean;
};

export function VideoThumb({ video, width, height, progress, showDuration = true }: Props) {
  const [uri, setUri] = useState<string | null | undefined>(getCachedThumbnail(video.id));

  useEffect(() => {
    let alive = true;
    if (uri === undefined) {
      getThumbnail(video.id, video.uri).then((t) => alive && setUri(t));
    }
    return () => {
      alive = false;
    };
  }, [video.id, video.uri, uri]);

  return (
    <View style={[styles.box, { width, height }]}>
      {uri ? (
        <Image source={{ uri }} style={StyleSheet.absoluteFill} resizeMode="cover" />
      ) : (
        <View style={styles.placeholder}>
          <Ionicons name="videocam" size={Math.min(width, height) * 0.3} color={colors.textMuted} />
        </View>
      )}
      {showDuration && video.duration > 0 && (
        <View style={styles.badge}>
          <Text style={styles.badgeText}>{formatClock(video.duration)}</Text>
        </View>
      )}
      {progress !== undefined && progress > 0 && (
        <View style={styles.track}>
          <View style={[styles.fill, { width: `${Math.min(100, progress * 100)}%` }]} />
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  box: { borderRadius: radius.sm, overflow: "hidden", backgroundColor: colors.bgCard },
  placeholder: { flex: 1, alignItems: "center", justifyContent: "center" },
  badge: {
    position: "absolute",
    right: 5,
    bottom: 6,
    backgroundColor: "rgba(0,0,0,0.72)",
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  badgeText: { fontFamily: type.bodySemiBold, color: "#fff", fontSize: 10 },
  track: { position: "absolute", left: 0, right: 0, bottom: 0, height: 3, backgroundColor: "rgba(255,255,255,0.25)" },
  fill: { height: 3, backgroundColor: colors.brandBright },
});
