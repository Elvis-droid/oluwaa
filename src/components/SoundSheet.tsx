import React, { useEffect, useState } from "react";
import { Modal, Pressable, StyleSheet, Text, View } from "react-native";
import Slider from "@react-native-community/slider";
import Ionicons from "@expo/vector-icons/Ionicons";
import TrackPlayer from "react-native-track-player";
import { openSystemEqualizer } from "../services/soundEffects";
import { colors, radius, type, spacing } from "../theme/colors";

const SPEEDS = [0.75, 1, 1.25, 1.5];

type Props = { visible: boolean; accent: string; onClose: () => void };

export function SoundSheet({ visible, accent, onClose }: Props) {
  const [rate, setRate] = useState(1);
  const [volume, setVolume] = useState(1);

  useEffect(() => {
    if (!visible) return;
    TrackPlayer.getRate().then(setRate).catch(() => {});
    TrackPlayer.getVolume().then(setVolume).catch(() => {});
  }, [visible]);

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <Pressable style={styles.scrim} onPress={onClose}>
        <Pressable style={styles.sheet} onPress={(e) => e.stopPropagation()}>
          <Text style={styles.title}>Sound</Text>

          <Pressable
            style={styles.eqRow}
            onPress={() => {
              onClose();
              openSystemEqualizer();
            }}
          >
            <View style={[styles.eqIcon, { backgroundColor: accent + "26" }]}>
              <Ionicons name="options" size={20} color={accent} />
            </View>
            <View style={{ flex: 1 }}>
              <Text style={styles.rowTitle}>Equalizer & sound effects</Text>
              <Text style={styles.rowSub}>Opens your phone's own sound settings (Dolby Atmos, Adapt Sound…)</Text>
            </View>
            <Ionicons name="chevron-forward" size={18} color={colors.textMuted} />
          </Pressable>

          <Text style={styles.section}>Playback speed</Text>
          <View style={styles.chipRow}>
            {SPEEDS.map((s) => (
              <Pressable
                key={s}
                onPress={() => {
                  setRate(s);
                  TrackPlayer.setRate(s);
                }}
                style={[styles.chip, s === rate && { backgroundColor: accent, borderColor: accent }]}
              >
                <Text style={[styles.chipLabel, s === rate && { color: colors.bg }]}>{s}x</Text>
              </Pressable>
            ))}
          </View>

          <Text style={styles.section}>Player volume</Text>
          <View style={styles.volRow}>
            <Ionicons name="volume-low" size={18} color={colors.textSecondary} />
            <Slider
              style={{ flex: 1, height: 36 }}
              minimumValue={0}
              maximumValue={1}
              value={volume}
              minimumTrackTintColor={accent}
              maximumTrackTintColor={colors.hairline}
              thumbTintColor={accent}
              onValueChange={(v) => {
                setVolume(v);
                TrackPlayer.setVolume(v);
              }}
            />
            <Ionicons name="volume-high" size={18} color={colors.textSecondary} />
          </View>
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
  title: { fontFamily: type.displayBold, color: colors.textPrimary, fontSize: 18, marginBottom: spacing(4) },
  eqRow: { flexDirection: "row", alignItems: "center", gap: 14, backgroundColor: colors.bgCard, borderRadius: radius.md, padding: 14 },
  eqIcon: { width: 40, height: 40, borderRadius: 20, alignItems: "center", justifyContent: "center" },
  rowTitle: { fontFamily: type.bodySemiBold, color: colors.textPrimary, fontSize: 14 },
  rowSub: { fontFamily: type.body, color: colors.textSecondary, fontSize: 12, marginTop: 2, lineHeight: 16 },
  section: { fontFamily: type.bodySemiBold, color: colors.textMuted, fontSize: 11, textTransform: "uppercase", letterSpacing: 1, marginTop: spacing(5), marginBottom: spacing(2) },
  chipRow: { flexDirection: "row", gap: 10 },
  chip: { borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline, paddingVertical: 7, paddingHorizontal: 16 },
  chipLabel: { fontFamily: type.bodySemiBold, color: colors.textSecondary, fontSize: 13 },
  volRow: { flexDirection: "row", alignItems: "center", gap: 10 },
});
