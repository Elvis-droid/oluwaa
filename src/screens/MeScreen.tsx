import React, { useCallback, useState } from "react";
import {
  Alert,
  Image,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from "react-native";
import { useFocusEffect } from "@react-navigation/native";
import * as ImagePicker from "expo-image-picker";
import Ionicons from "@expo/vector-icons/Ionicons";
import { ScreenBackground } from "../components/ScreenBackground";
import { countDeviceMedia, scanDeviceAudio } from "../services/deviceLibrary";
import { startIdentification, stopIdentification } from "../services/identify";
import { allSongMeta, loadSongMeta, resetOnlineMeta } from "../services/songMeta";
import { useIdentifyProgress } from "../hooks/useIdentifyProgress";
import {
  DEFAULT_SETTINGS,
  clearLyricsCache,
  clearUnplayable,
  getUnplayableIds,
  clearVideoProgress,
  getFavoriteIds,
  getPlaylists,
  getProfile,
  getSettings,
  getVideoFavoriteIds,
  setProfile,
  updateSettings,
} from "../services/appState";
import { setGlobalArtwork } from "../services/TrackPlayerService";
import { AppSettings, Profile } from "../types";
import { colors, radius, type, spacing } from "../theme/colors";
import appJson from "../../app.json";

type Stats = { songs: number; videos: number; favorites: number; playlists: number };
const SEEK_STEPS: AppSettings["seekStepSeconds"][] = [5, 10, 15, 30];
const MIN_LENGTHS: AppSettings["minSongSeconds"][] = [0, 10, 30, 60];

export function MeScreen() {
  const [profile, setProfileState] = useState<Profile>({ name: "Listener", photoUri: null });
  const [editingName, setEditingName] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [stats, setStats] = useState<Stats | null>(null);
  const [identified, setIdentified] = useState(0);
  const [unplayableCount, setUnplayableCount] = useState(0);
  const identify = useIdentifyProgress();

  useFocusEffect(
    useCallback(() => {
      (async () => {
        setProfileState(await getProfile());
        setSettings(await getSettings());
        await loadSongMeta();
        setIdentified(Object.values(allSongMeta()).filter((m) => m.online).length);
        setUnplayableCount((await getUnplayableIds()).length);
        const [counts, songFavs, videoFavs, playlists] = await Promise.all([
          countDeviceMedia().catch(() => ({ songs: 0, videos: 0 })),
          getFavoriteIds(),
          getVideoFavoriteIds(),
          getPlaylists(),
        ]);
        setStats({
          ...counts,
          favorites: songFavs.length + videoFavs.length,
          playlists: playlists.length,
        });
      })();
    }, [])
  );

  const changePhoto = async () => {
    const permission = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (!permission.granted) return;
    const result = await ImagePicker.launchImageLibraryAsync({
      mediaTypes: ImagePicker.MediaTypeOptions.Images,
      allowsEditing: true,
      aspect: [1, 1],
      quality: 0.8,
    });
    if (!result.canceled && result.assets[0]) {
      const next = { ...profile, photoUri: result.assets[0].uri };
      setProfileState(next);
      await setProfile(next);
      setGlobalArtwork(next.photoUri);
    }
  };

  const saveName = async () => {
    const trimmed = draftName.trim();
    const next = { ...profile, name: trimmed || profile.name };
    setProfileState(next);
    await setProfile(next);
    setEditingName(false);
  };

  const patchSettings = async (patch: Partial<AppSettings>) => setSettings(await updateSettings(patch));

  const runIdentify = async (fromScratch: boolean) => {
    if (fromScratch) resetOnlineMeta();
    const songs = await scanDeviceAudio();
    await startIdentification(songs);
    setIdentified(Object.values(allSongMeta()).filter((m) => m.online).length);
  };

  const confirm = (title: string, message: string, onYes: () => void, label = "Clear") =>
    Alert.alert(title, message, [
      { text: "Cancel", style: "cancel" },
      { text: label, style: "destructive", onPress: onYes },
    ]);

  const StatCard = ({ value, label, icon }: { value: number | null; label: string; icon: keyof typeof Ionicons.glyphMap }) => (
    <View style={styles.statCard}>
      <Ionicons name={icon} size={18} color={colors.brandBright} />
      <Text style={styles.statValue}>{value === null ? "–" : value}</Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );

  return (
    <ScreenBackground>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={styles.header}>
          <Pressable onPress={changePhoto} style={styles.avatarWrap}>
            {profile.photoUri ? (
              <Image source={{ uri: profile.photoUri }} style={styles.avatar} />
            ) : (
              <View style={[styles.avatar, styles.avatarPlaceholder]}>
                <Ionicons name="person" size={30} color={colors.textPrimary} />
              </View>
            )}
            <View style={styles.editBadge}>
              <Ionicons name="camera" size={13} color={colors.bg} />
            </View>
          </Pressable>

          {editingName ? (
            <View style={styles.nameEditRow}>
              <TextInput
                value={draftName}
                onChangeText={setDraftName}
                style={styles.nameInput}
                autoFocus
                maxLength={30}
                onSubmitEditing={saveName}
                returnKeyType="done"
              />
              <Pressable onPress={saveName} hitSlop={10}>
                <Ionicons name="checkmark-circle" size={24} color={colors.brandBright} />
              </Pressable>
            </View>
          ) : (
            <Pressable
              onPress={() => {
                setDraftName(profile.name);
                setEditingName(true);
              }}
              style={styles.nameRow}
            >
              <Text style={styles.name}>{profile.name}</Text>
              <Ionicons name="pencil" size={14} color={colors.textMuted} />
            </Pressable>
          )}
        </View>

        <View style={styles.statsRow}>
          <StatCard value={stats?.songs ?? null} label="Songs" icon="musical-notes" />
          <StatCard value={stats?.videos ?? null} label="Videos" icon="videocam" />
          <StatCard value={stats?.favorites ?? null} label="Favorites" icon="star" />
          <StatCard value={stats?.playlists ?? null} label="Playlists" icon="list" />
        </View>

        <Text style={styles.sectionTitle}>Music</Text>
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.rowTitle}>Hide WhatsApp voice notes</Text>
              <Text style={styles.rowSub}>Keeps voice messages out of your songs</Text>
            </View>
            <Switch
              value={settings.hideVoiceNotes}
              onValueChange={(v) => patchSettings({ hideVoiceNotes: v })}
              trackColor={{ false: colors.hairline, true: colors.brand }}
              thumbColor={settings.hideVoiceNotes ? colors.brandBright : colors.textMuted}
            />
          </View>
          <View style={styles.divider} />
          <View style={{ paddingVertical: 12 }}>
            <Text style={styles.rowTitle}>Hide audio shorter than</Text>
            <View style={styles.chipRow}>
              {MIN_LENGTHS.map((m) => (
                <Pressable
                  key={m}
                  onPress={() => patchSettings({ minSongSeconds: m })}
                  style={[styles.chip, settings.minSongSeconds === m && styles.chipActive]}
                >
                  <Text style={[styles.chipLabel, settings.minSongSeconds === m && styles.chipLabelActive]}>
                    {m === 0 ? "Off" : `${m}s`}
                  </Text>
                </Pressable>
              ))}
            </View>
          </View>
          <View style={styles.divider} />
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.rowTitle}>Detect artists automatically</Text>
              <Text style={styles.rowSub}>
                {identify.running
                  ? `Searching… ${identify.done}/${identify.total}`
                  : `${identified} of ${stats?.songs ?? "…"} songs identified online`}
              </Text>
            </View>
            <Switch
              value={settings.autoIdentifyArtists}
              onValueChange={(v) => patchSettings({ autoIdentifyArtists: v })}
              trackColor={{ false: colors.hairline, true: colors.brand }}
              thumbColor={settings.autoIdentifyArtists ? colors.brandBright : colors.textMuted}
            />
          </View>
          <View style={styles.divider} />
          <Pressable
            style={styles.actionRow}
            onPress={() => (identify.running ? stopIdentification() : runIdentify(false))}
          >
            <Ionicons name={identify.running ? "stop-circle-outline" : "search-outline"} size={20} color={colors.textSecondary} />
            <Text style={styles.actionLabel}>{identify.running ? "Stop detecting" : "Detect artists now"}</Text>
          </Pressable>
          <View style={styles.divider} />
          <Pressable
            style={styles.actionRow}
            onPress={() => confirm("Detect all artists again?", "Previous results are cleared and every song is searched again.", () => runIdentify(true), "Detect")}
          >
            <Ionicons name="refresh-outline" size={20} color={colors.textSecondary} />
            <Text style={styles.actionLabel}>Re-detect every song</Text>
          </Pressable>
          {unplayableCount > 0 && (
            <>
              <View style={styles.divider} />
              <Pressable
                style={styles.actionRow}
                onPress={async () => {
                  await clearUnplayable();
                  setUnplayableCount(0);
                }}
              >
                <Ionicons name="warning-outline" size={20} color={colors.danger} />
                <Text style={styles.actionLabel}>
                  {unplayableCount} song{unplayableCount === 1 ? "" : "s"} couldn't play — reset warnings
                </Text>
              </Pressable>
            </>
          )}
        </View>

        <Text style={styles.sectionTitle}>Video playback</Text>
        <View style={styles.card}>
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.rowTitle}>Resume where I left off</Text>
              <Text style={styles.rowSub}>Continue videos from their last position</Text>
            </View>
            <Switch
              value={settings.resumeVideos}
              onValueChange={(v) => patchSettings({ resumeVideos: v })}
              trackColor={{ false: colors.hairline, true: colors.brand }}
              thumbColor={settings.resumeVideos ? colors.brandBright : colors.textMuted}
            />
          </View>
          <View style={styles.divider} />
          <View style={styles.switchRow}>
            <View style={styles.switchText}>
              <Text style={styles.rowTitle}>Autoplay next video</Text>
              <Text style={styles.rowSub}>Move on when a video ends</Text>
            </View>
            <Switch
              value={settings.autoplayNextVideo}
              onValueChange={(v) => patchSettings({ autoplayNextVideo: v })}
              trackColor={{ false: colors.hairline, true: colors.brand }}
              thumbColor={settings.autoplayNextVideo ? colors.brandBright : colors.textMuted}
            />
          </View>
          <View style={styles.divider} />
          <View style={{ paddingVertical: 12 }}>
            <Text style={styles.rowTitle}>Double-tap seek step</Text>
            <View style={styles.chipRow}>
              {SEEK_STEPS.map((s) => (
                <Pressable
                  key={s}
                  onPress={() => patchSettings({ seekStepSeconds: s })}
                  style={[styles.chip, settings.seekStepSeconds === s && styles.chipActive]}
                >
                  <Text style={[styles.chipLabel, settings.seekStepSeconds === s && styles.chipLabelActive]}>{s}s</Text>
                </Pressable>
              ))}
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>Storage & privacy</Text>
        <View style={styles.card}>
          <Pressable
            style={styles.actionRow}
            onPress={() =>
              confirm("Clear watch history?", "Videos will start from the beginning again.", () => clearVideoProgress())
            }
          >
            <Ionicons name="time-outline" size={20} color={colors.textSecondary} />
            <Text style={styles.actionLabel}>Clear watch history</Text>
          </Pressable>
          <View style={styles.divider} />
          <Pressable
            style={styles.actionRow}
            onPress={() =>
              confirm("Clear saved lyrics?", "Lyrics will be downloaded again the next time you open a song.", () =>
                clearLyricsCache()
              )
            }
          >
            <Ionicons name="text-outline" size={20} color={colors.textSecondary} />
            <Text style={styles.actionLabel}>Clear saved lyrics</Text>
          </Pressable>
          <View style={styles.divider} />
          <View style={styles.actionRow}>
            <Ionicons name="shield-checkmark-outline" size={20} color={colors.textSecondary} />
            <Text style={[styles.actionLabel, { flex: 1, color: colors.textSecondary, fontSize: 12, lineHeight: 17 }]}>
              Oluwaa reads music and videos straight from your device. Nothing is copied or uploaded.
            </Text>
          </View>
        </View>

        <View style={styles.footer}>
          <Text style={styles.version}>Oluwaa v{appJson.expo.version}</Text>
          <Text style={styles.footerText}>created by chinula @ FUSEBOX♤</Text>
        </View>
      </ScrollView>
    </ScreenBackground>
  );
}

const styles = StyleSheet.create({
  scroll: { paddingBottom: spacing(10) },
  header: { alignItems: "center", paddingTop: spacing(14), paddingBottom: spacing(5) },
  avatarWrap: { position: "relative" },
  avatar: { width: 88, height: 88, borderRadius: radius.pill },
  avatarPlaceholder: { backgroundColor: colors.bgCard, alignItems: "center", justifyContent: "center" },
  editBadge: {
    position: "absolute",
    bottom: 0,
    right: 0,
    width: 26,
    height: 26,
    borderRadius: radius.pill,
    backgroundColor: colors.brandBright,
    alignItems: "center",
    justifyContent: "center",
    borderWidth: 2,
    borderColor: colors.bg,
  },
  nameRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: spacing(3) },
  name: { fontFamily: type.displayBold, color: colors.textPrimary, fontSize: 18 },
  nameEditRow: { flexDirection: "row", alignItems: "center", gap: 10, marginTop: spacing(3), width: "70%" },
  nameInput: {
    flex: 1,
    fontFamily: type.displayBold,
    color: colors.textPrimary,
    fontSize: 16,
    borderBottomWidth: 1,
    borderBottomColor: colors.hairline,
    paddingVertical: 2,
  },
  statsRow: { flexDirection: "row", gap: 10, paddingHorizontal: 20, marginBottom: spacing(5) },
  statCard: {
    flex: 1,
    alignItems: "center",
    gap: 4,
    paddingVertical: 14,
    backgroundColor: colors.bgCard,
    borderRadius: radius.md,
  },
  statValue: { fontFamily: type.displayBold, color: colors.textPrimary, fontSize: 18 },
  statLabel: { fontFamily: type.body, color: colors.textSecondary, fontSize: 11 },
  sectionTitle: {
    fontFamily: type.bodySemiBold,
    color: colors.textMuted,
    fontSize: 11,
    letterSpacing: 1,
    textTransform: "uppercase",
    paddingHorizontal: 24,
    marginBottom: spacing(2),
  },
  card: {
    marginHorizontal: 20,
    marginBottom: spacing(5),
    paddingHorizontal: 16,
    backgroundColor: colors.bgCard,
    borderRadius: radius.lg,
  },
  switchRow: { flexDirection: "row", alignItems: "center", paddingVertical: 12 },
  switchText: { flex: 1, marginRight: 12 },
  rowTitle: { fontFamily: type.bodySemiBold, color: colors.textPrimary, fontSize: 14 },
  rowSub: { fontFamily: type.body, color: colors.textSecondary, fontSize: 12, marginTop: 2 },
  divider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.hairline },
  chipRow: { flexDirection: "row", gap: 10, marginTop: 10 },
  chip: { borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline, paddingVertical: 6, paddingHorizontal: 16 },
  chipActive: { backgroundColor: colors.brandBright, borderColor: colors.brandBright },
  chipLabel: { fontFamily: type.bodySemiBold, color: colors.textSecondary, fontSize: 13 },
  chipLabelActive: { color: colors.bg },
  actionRow: { flexDirection: "row", alignItems: "center", gap: 14, paddingVertical: 14 },
  actionLabel: { fontFamily: type.body, color: colors.textPrimary, fontSize: 14 },
  footer: { alignItems: "center", gap: 4, paddingTop: spacing(2) },
  version: { fontFamily: type.bodySemiBold, color: colors.textSecondary, fontSize: 12 },
  footerText: { fontFamily: type.body, color: colors.textMuted, fontSize: 12 },
});
