import React, { useMemo } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { RouteProp, useNavigation, useRoute } from "@react-navigation/native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ScreenBackground } from "../components/ScreenBackground";
import { VideoListView } from "../components/VideoListView";
import { useVideoLibrary } from "../hooks/useVideoLibrary";
import { VideoStackParamList } from "../types";
import { colors, type, spacing } from "../theme/colors";

export function VideoFolderScreen() {
  const navigation = useNavigation();
  const { params } = useRoute<RouteProp<VideoStackParamList, "VideoFolder">>();
  const lib = useVideoLibrary();

  const inFolder = useMemo(
    () => lib.videos.filter((v) => (v.albumId ?? "unknown") === params.albumId),
    [lib.videos, params.albumId]
  );

  return (
    <ScreenBackground>
      <View style={styles.topBar}>
        <Pressable onPress={() => navigation.goBack()} hitSlop={12}>
          <Ionicons name="chevron-back" size={26} color={colors.textPrimary} />
        </Pressable>
      </View>
      <View style={styles.header}>
        <Text numberOfLines={1} style={styles.title}>
          {params.title}
        </Text>
        <Text style={styles.sub}>
          {inFolder.length} {inFolder.length === 1 ? "video" : "videos"}
        </Text>
      </View>
      <VideoListView
        lib={lib}
        videos={inFolder}
        emptyTitle="No videos here"
        emptyBody="This folder doesn't contain any videos."
      />
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  topBar: { paddingHorizontal: 20, paddingTop: spacing(10) },
  header: { paddingHorizontal: 20, paddingTop: spacing(3), paddingBottom: spacing(3) },
  title: { fontFamily: type.displayBold, color: colors.textPrimary, fontSize: 26 },
  sub: { fontFamily: type.body, color: colors.textSecondary, fontSize: 13, marginTop: 4 },
});
