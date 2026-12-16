import React from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Ionicons from "@expo/vector-icons/Ionicons";
import { VideoItem } from "../types";
import { colors, radius, type, spacing } from "../theme/colors";

type Props = {
  video: VideoItem | null;
  isFavorite: boolean;
  hasHistory: boolean;
  onClose: () => void;
  onPlay: () => void;
  onToggleFavorite: () => void;
  onDetails: () => void;
  onRemoveHistory: () => void;
  onDelete: () => void;
};

export function VideoActionSheet(p: Props) {
  if (!p.video) return null;

  const Row = ({
    icon,
    label,
    onPress,
    danger,
  }: {
    icon: keyof typeof Ionicons.glyphMap;
    label: string;
    onPress: () => void;
    danger?: boolean;
  }) => (
    <Pressable style={styles.row} onPress={onPress}>
      <Ionicons name={icon} size={20} color={danger ? colors.danger : colors.textSecondary} />
      <Text style={[styles.label, danger && { color: colors.danger }]}>{label}</Text>
    </Pressable>
  );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={p.onClose}>
      <Pressable style={styles.scrim} onPress={p.onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <Text numberOfLines={1} style={styles.title}>
            {p.video.title}
          </Text>
          <Row icon="play" label="Play" onPress={p.onPlay} />
          <Row
            icon={p.isFavorite ? "star" : "star-outline"}
            label={p.isFavorite ? "Remove from Favorites" : "Add to Favorites"}
            onPress={p.onToggleFavorite}
          />
          {p.hasHistory && <Row icon="time-outline" label="Remove from history" onPress={p.onRemoveHistory} />}
          <Row icon="information-circle-outline" label="Details" onPress={p.onDetails} />
          <Row icon="trash-outline" label="Delete from device…" onPress={p.onDelete} danger />
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  scrim: { flex: 1, backgroundColor: colors.overlayScrim, justifyContent: "flex-end" },
  sheet: {
    backgroundColor: colors.bgElevated,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: 20,
    paddingTop: spacing(5),
    paddingBottom: spacing(10),
  },
  title: { fontFamily: type.bodySemiBold, color: colors.textPrimary, fontSize: 15, marginBottom: spacing(3) },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: 13,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.hairline,
  },
  label: { fontFamily: type.body, color: colors.textPrimary, fontSize: 14 },
});
