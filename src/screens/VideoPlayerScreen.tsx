import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Animated,
  BackHandler,
  Modal,
  PanResponder,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from "react-native";
import { StatusBar } from "expo-status-bar";
import { LinearGradient } from "expo-linear-gradient";
import { useNavigation } from "@react-navigation/native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Ionicons from "@expo/vector-icons/Ionicons";
import Slider from "@react-native-community/slider";
import { VideoContentFit, VideoView, isPictureInPictureSupported, useVideoPlayer } from "expo-video";
import * as ScreenOrientation from "expo-screen-orientation";
import * as Brightness from "expo-brightness";
import * as NavigationBar from "expo-navigation-bar";
import * as DocumentPicker from "expo-document-picker";
import * as FileSystem from "expo-file-system";
import { activateKeepAwakeAsync, deactivateKeepAwake } from "expo-keep-awake";
import TrackPlayer from "react-native-track-player";

import { getVideoQueue, setVideoQueueIndex } from "../services/videoQueue";
import {
  DEFAULT_SETTINGS,
  getSettings,
  getVideoFavoriteIds,
  getVideoProgressMap,
  saveVideoProgress,
  toggleVideoFavorite,
  updateSettings,
} from "../services/appState";
import { SubtitleCue, cueAt, parseSubtitles } from "../services/subtitles";
import { AppSettings, VideoItem } from "../types";
import { formatClock, resolutionLabel } from "../utils/format";
import { colors, radius, type } from "../theme/colors";

const SPEEDS = [0.5, 0.75, 1, 1.25, 1.5, 2];
const ASPECTS: { fit: VideoContentFit; label: string; icon: keyof typeof Ionicons.glyphMap }[] = [
  { fit: "contain", label: "Fit", icon: "contract-outline" },
  { fit: "cover", label: "Fill", icon: "expand-outline" },
  { fit: "fill", label: "Stretch", icon: "resize-outline" },
];
const SUBTITLE_COLORS: Record<AppSettings["subtitle"]["color"], string> = {
  white: "#FFFFFF",
  yellow: "#FFE45C",
  cyan: "#6DE8FF",
};
const CONTROLS_HIDE_MS = 3500;
const DOUBLE_TAP_MS = 280;

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

type Hud = { icon: keyof typeof Ionicons.glyphMap; text: string; sub?: string } | null;
type Menu = null | "speed" | "subtitles";

export function VideoPlayerScreen() {
  const navigation = useNavigation();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();

  // ---- queue ----
  const queueRef = useRef<VideoItem[]>(getVideoQueue().queue);
  const [index, setIndex] = useState(getVideoQueue().index);
  const video: VideoItem | undefined = queueRef.current[index];
  const initialUri = useRef(video?.uri ?? "").current;

  // ---- player ----
  const player = useVideoPlayer(initialUri ? { uri: initialUri } : null, (p) => {
    p.loop = false;
    p.preservesPitch = true;
    p.staysActiveInBackground = true; // keeps sound going when the window is popped out
  });
  const viewRef = useRef<VideoView>(null);
  const pipSupported = useMemo(() => {
    try {
      return Platform.OS === "android" ? isPictureInPictureSupported() : false;
    } catch {
      return false;
    }
  }, []);

  // ---- playback state ----
  const [pos, setPos] = useState(0); // seconds
  const [dur, setDur] = useState(0);
  const [playing, setPlaying] = useState(false);
  const [buffering, setBuffering] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rate, setRate] = useState(1);
  const [volume, setVolume] = useState(1);
  const [aspectIdx, setAspectIdx] = useState(0);
  const [scrubbing, setScrubbing] = useState(false);
  const [scrubPos, setScrubPos] = useState(0);
  const [seekPreview, setSeekPreview] = useState<number | null>(null);
  const [inPip, setInPip] = useState(false);

  // ---- ui state ----
  const [controlsVisible, setControlsVisible] = useState(true);
  const [locked, setLocked] = useState(false);
  const [landscape, setLandscape] = useState(true);
  const [hud, setHud] = useState<Hud>(null);
  const [menu, setMenu] = useState<Menu>(null);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [isFavorite, setIsFavorite] = useState(false);
  const [cues, setCues] = useState<SubtitleCue[] | null>(null);
  const [subtitleName, setSubtitleName] = useState<string | null>(null);

  const fade = useRef(new Animated.Value(1)).current;

  // Refs mirror state for the PanResponder / timers / events, which outlive renders.
  const posRef = useRef(0);
  const durRef = useRef(0);
  const playingRef = useRef(false);
  const lockedRef = useRef(false);
  const controlsRef = useRef(true);
  const settingsRef = useRef(settings);
  const dims = useRef({ width, height });
  const brightnessRef = useRef(0.5);
  const volumeRef = useRef(1);
  const brightnessTouched = useRef(false);
  const initialBrightness = useRef<number | null>(null);
  const lastSaved = useRef(0);
  const hideTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hudTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lastTap = useRef<{ t: number; x: number } | null>(null);
  const finishedRef = useRef(false);
  const startAtRef = useRef<number | null>(null); // seconds; null = not resolved yet
  const loadedFirst = useRef(false);

  dims.current = { width, height };
  lockedRef.current = locked;
  controlsRef.current = controlsVisible;
  settingsRef.current = settings;
  volumeRef.current = volume;

  // ---------- helpers ----------

  const showHud = useCallback((next: Hud, ms = 800) => {
    setHud(next);
    if (hudTimer.current) clearTimeout(hudTimer.current);
    hudTimer.current = setTimeout(() => setHud(null), ms);
  }, []);

  const scheduleHide = useCallback(() => {
    if (hideTimer.current) clearTimeout(hideTimer.current);
    hideTimer.current = setTimeout(() => {
      if (playingRef.current) setControlsVisible(false);
    }, CONTROLS_HIDE_MS);
  }, []);

  const revealControls = useCallback(() => {
    setControlsVisible(true);
    scheduleHide();
  }, [scheduleHide]);

  const persistProgress = useCallback(() => {
    const v = queueRef.current[index];
    if (v && durRef.current > 0) saveVideoProgress(v.id, posRef.current, durRef.current);
  }, [index]);

  const seekTo = useCallback((seconds: number) => {
    const target = clamp(seconds, 0, Math.max(0, (durRef.current || 1) - 0.3));
    player.currentTime = target;
    posRef.current = target;
    setPos(target);
  }, [player]);

  const seekBy = useCallback(
    (seconds: number) => {
      seekTo(posRef.current + seconds);
      showHud({ icon: seconds > 0 ? "play-forward" : "play-back", text: `${seconds > 0 ? "+" : "−"}${Math.abs(seconds)}s` });
    },
    [seekTo, showHud]
  );

  const togglePlay = useCallback(() => {
    if (finishedRef.current) {
      finishedRef.current = false;
      player.currentTime = 0;
      player.play();
      return;
    }
    if (playingRef.current) player.pause();
    else player.play();
    revealControls();
  }, [player, revealControls]);

  const goTo = useCallback(
    (next: number) => {
      if (next < 0 || next >= queueRef.current.length) return;
      persistProgress();
      setVideoQueueIndex(next);
      setIndex(next);
    },
    [persistProgress]
  );

  const hasPrev = index > 0;
  const hasNext = index < queueRef.current.length - 1;

  const enterPip = () => {
    try {
      viewRef.current?.startPictureInPicture();
    } catch {
      Alert.alert(
        "Pop-out not available",
        "Allow Oluwaa under Settings → Apps → Special access → Picture-in-picture, then try again."
      );
    }
  };

  // ---------- environment ----------

  useEffect(() => {
    TrackPlayer.pause().catch(() => {}); // video takes over from music
    activateKeepAwakeAsync("video-player").catch(() => {});
    if (Platform.OS === "android") NavigationBar.setVisibilityAsync("hidden").catch(() => {});
    Brightness.getBrightnessAsync()
      .then((b) => {
        initialBrightness.current = b;
        brightnessRef.current = b;
      })
      .catch(() => {});
    getSettings().then(setSettings);

    return () => {
      deactivateKeepAwake("video-player");
      if (Platform.OS === "android") {
        NavigationBar.setVisibilityAsync("visible").catch(() => {});
        if (brightnessTouched.current) Brightness.restoreSystemBrightnessAsync?.()?.catch?.(() => {});
      } else if (brightnessTouched.current && initialBrightness.current !== null) {
        Brightness.setBrightnessAsync(initialBrightness.current).catch(() => {});
      }
      ScreenOrientation.lockAsync(ScreenOrientation.OrientationLock.PORTRAIT_UP).catch(() => {});
      [hideTimer, hudTimer, tapTimer].forEach((t) => t.current && clearTimeout(t.current));
    };
  }, []);

  // Hardware back: blocked while locked.
  useEffect(() => {
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (lockedRef.current) {
        showHud({ icon: "lock-closed", text: "Screen locked", sub: "Tap the lock to unlock" });
        revealControls();
        return true;
      }
      return false;
    });
    return () => sub.remove();
  }, [showHud, revealControls]);

  useEffect(() => () => persistProgress(), [persistProgress]);

  // Fade the controls in and out instead of popping.
  useEffect(() => {
    Animated.timing(fade, {
      toValue: controlsVisible && !locked && !inPip ? 1 : 0,
      duration: 180,
      useNativeDriver: true,
    }).start();
  }, [controlsVisible, locked, inPip, fade]);

  // ---------- player events + position polling ----------

  const startPlaybackIfReady = useCallback(() => {
    if (startAtRef.current === null || player.status !== "readyToPlay") return;
    const startAt = startAtRef.current;
    startAtRef.current = null;
    if (startAt > 0) player.currentTime = startAt;
    player.play();
  }, [player]);

  useEffect(() => {
    const subs = [
      player.addListener("statusChange", (a: any, _b: any, err: any) => {
        const status = typeof a === "string" ? a : a?.status;
        const error = err ?? a?.error;
        setBuffering(status === "loading");
        if (status === "error") setError(error?.message || "This video can't be played on your device.");
        if (status === "readyToPlay") {
          if (player.duration > 0) {
            durRef.current = player.duration;
            setDur(player.duration);
          }
          startPlaybackIfReady();
        }
      }),
      player.addListener("playingChange", (a: any) => {
        const isPlaying = typeof a === "boolean" ? a : !!a?.isPlaying;
        playingRef.current = isPlaying;
        setPlaying(isPlaying);
        if (isPlaying) scheduleHide();
      }),
      player.addListener("playToEnd", () => {
        finishedRef.current = true;
        const v = queueRef.current[index];
        if (v && durRef.current > 0) saveVideoProgress(v.id, durRef.current, durRef.current);
        if (settingsRef.current.autoplayNextVideo && index < queueRef.current.length - 1) {
          goTo(index + 1);
        } else {
          setControlsVisible(true);
        }
      }),
    ];
    return () => subs.forEach((s) => s.remove());
  }, [player, index, goTo, scheduleHide, startPlaybackIfReady]);

  useEffect(() => {
    const timer = setInterval(() => {
      const t = player.currentTime;
      if (Number.isFinite(t)) {
        posRef.current = t;
        setPos((prev) => (Math.abs(prev - t) > 0.15 ? t : prev));
      }
      const d = player.duration;
      if (d > 0 && Math.abs(d - durRef.current) > 0.5) {
        durRef.current = d;
        setDur(d);
      }
      const now = Date.now();
      if (playingRef.current && now - lastSaved.current > 5000) {
        lastSaved.current = now;
        persistProgress();
      }
    }, 250);
    return () => clearInterval(timer);
  }, [player, persistProgress]);

  useEffect(() => {
    player.playbackRate = rate;
  }, [player, rate]);

  useEffect(() => {
    player.volume = volume;
  }, [player, volume]);

  // ---------- per video: resume position, source, orientation ----------

  useEffect(() => {
    if (!video) return;
    let alive = true;
    finishedRef.current = false;
    startAtRef.current = null;
    setError(null);
    setBuffering(true);
    setCues(null);
    setSubtitleName(null);
    setPos(0);
    posRef.current = 0;
    setDur(video.duration);
    durRef.current = video.duration;
    setLandscape(video.width === 0 || video.width >= video.height);

    (async () => {
      const [s, progress, favs] = await Promise.all([getSettings(), getVideoProgressMap(), getVideoFavoriteIds()]);
      if (!alive) return;
      setSettings(s);
      setIsFavorite(favs.includes(video.id));
      const p = progress[video.id];
      const resumable = p && p.position > 5 && p.duration > 0 && p.position < p.duration - 10;
      const startAt = s.resumeVideos && resumable ? p.position : 0;
      if (startAt > 0) showHud({ icon: "time-outline", text: `Resumed at ${formatClock(startAt)}` }, 1800);

      if (!loadedFirst.current) {
        loadedFirst.current = true; // the first video was loaded by useVideoPlayer
        startAtRef.current = startAt;
        startPlaybackIfReady();
      } else {
        startAtRef.current = startAt;
        player.replace({ uri: video.uri });
      }
    })();
    return () => {
      alive = false;
    };
  }, [video?.id]);

  useEffect(() => {
    ScreenOrientation.lockAsync(
      landscape ? ScreenOrientation.OrientationLock.LANDSCAPE : ScreenOrientation.OrientationLock.PORTRAIT_UP
    ).catch(() => {});
  }, [landscape]);

  // ---------- gestures ----------

  const gesture = useRef({
    startX: 0,
    mode: null as null | "brightness" | "volume" | "seek",
    startBrightness: 0.5,
    startVolume: 1,
    startPos: 0,
    seekTarget: 0,
  });

  const handleTap = useCallback(
    (x: number) => {
      if (lockedRef.current) {
        setControlsVisible(true); // a tap only reveals the unlock button, briefly
        if (hideTimer.current) clearTimeout(hideTimer.current);
        hideTimer.current = setTimeout(() => setControlsVisible(false), 2500);
        return;
      }
      const w = dims.current.width;
      const now = Date.now();
      const prev = lastTap.current;
      const step = settingsRef.current.seekStepSeconds;

      if (prev && now - prev.t < DOUBLE_TAP_MS) {
        if (tapTimer.current) clearTimeout(tapTimer.current);
        lastTap.current = null;
        if (x < w * 0.35) seekBy(-step);
        else if (x > w * 0.65) seekBy(step);
        else togglePlay();
        return;
      }
      lastTap.current = { t: now, x };
      if (tapTimer.current) clearTimeout(tapTimer.current);
      tapTimer.current = setTimeout(() => {
        lastTap.current = null;
        if (controlsRef.current) setControlsVisible(false);
        else revealControls();
      }, DOUBLE_TAP_MS);
    },
    [seekBy, togglePlay, revealControls]
  );

  const panResponder = useMemo(
    () =>
      PanResponder.create({
        onStartShouldSetPanResponder: () => true,
        onPanResponderGrant: (e) => {
          const g = gesture.current;
          g.startX = e.nativeEvent.pageX;
          g.mode = null;
          g.startBrightness = brightnessRef.current;
          g.startVolume = volumeRef.current;
          g.startPos = posRef.current;
        },
        onPanResponderMove: (_e, s) => {
          if (lockedRef.current) return;
          const g = gesture.current;
          const { width: w, height: h } = dims.current;

          if (!g.mode) {
            if (Math.abs(s.dy) > 14 && Math.abs(s.dy) > Math.abs(s.dx)) {
              g.mode = g.startX < w / 2 ? "brightness" : "volume";
            } else if (Math.abs(s.dx) > 18 && Math.abs(s.dx) > Math.abs(s.dy)) {
              g.mode = "seek";
            }
          }

          if (g.mode === "brightness") {
            const next = clamp(g.startBrightness - s.dy / (h * 0.75), 0.02, 1);
            brightnessRef.current = next;
            brightnessTouched.current = true;
            Brightness.setBrightnessAsync(next).catch(() => {});
            showHud({ icon: next > 0.5 ? "sunny" : "sunny-outline", text: `${Math.round(next * 100)}%`, sub: "Brightness" }, 900);
          } else if (g.mode === "volume") {
            const next = clamp(g.startVolume - s.dy / (h * 0.75), 0, 1);
            setVolume(next);
            volumeRef.current = next;
            showHud({ icon: next === 0 ? "volume-mute" : "volume-high", text: `${Math.round(next * 100)}%`, sub: "Volume" }, 900);
          } else if (g.mode === "seek") {
            // A full-width swipe moves two minutes.
            const target = clamp(g.startPos + (s.dx / w) * 120, 0, Math.max(0, durRef.current - 0.3));
            g.seekTarget = target;
            setSeekPreview(target);
            const delta = Math.round(target - g.startPos);
            showHud(
              { icon: delta >= 0 ? "play-forward" : "play-back", text: formatClock(target), sub: `${delta >= 0 ? "+" : "−"}${Math.abs(delta)}s` },
              900
            );
          }
        },
        onPanResponderRelease: (_e, s) => {
          const g = gesture.current;
          if (g.mode === "seek") {
            seekTo(g.seekTarget);
            setSeekPreview(null);
          } else if (!g.mode && Math.abs(s.dx) < 10 && Math.abs(s.dy) < 10) {
            handleTap(g.startX);
          }
          g.mode = null;
        },
        onPanResponderTerminate: () => {
          gesture.current.mode = null;
          setSeekPreview(null);
        },
      }),
    [handleTap, showHud, seekTo]
  );

  // ---------- subtitles ----------

  const pickSubtitle = async () => {
    try {
      const res = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
      if (res.canceled || !res.assets[0]) return;
      const asset = res.assets[0];
      const parsed = parseSubtitles(await FileSystem.readAsStringAsync(asset.uri));
      if (parsed.length === 0) {
        Alert.alert("No subtitles found", "That file isn't a valid .srt or .vtt subtitle file.");
        return;
      }
      setCues(parsed);
      setSubtitleName(asset.name);
      setMenu(null);
    } catch {
      Alert.alert("Couldn't open file", "Please pick a .srt or .vtt subtitle file.");
    }
  };

  const changeSubtitle = async (patch: Partial<AppSettings["subtitle"]>) => {
    setSettings(await updateSettings({ subtitle: { ...settings.subtitle, ...patch } }));
  };

  const activeCue = cues ? cueAt(cues, pos) : null;

  // ---------- render ----------

  if (!video) {
    return (
      <View style={styles.root}>
        <Text style={styles.errorText}>Nothing to play.</Text>
        <Pressable style={styles.errorBtn} onPress={() => navigation.goBack()}>
          <Text style={styles.errorBtnLabel}>Go back</Text>
        </Pressable>
      </View>
    );
  }

  const aspect = ASPECTS[aspectIdx];
  const shownPos = seekPreview ?? (scrubbing ? scrubPos : pos);
  const quality = resolutionLabel(video.width, video.height);
  const padSide = { paddingLeft: Math.max(insets.left, 16), paddingRight: Math.max(insets.right, 16) };
  const controlsActive = controlsVisible && !locked && !inPip && !error;

  return (
    <View style={styles.root}>
      <StatusBar hidden />

      <VideoView
        ref={viewRef}
        player={player}
        style={StyleSheet.absoluteFill}
        contentFit={aspect.fit}
        nativeControls={false}
        allowsFullscreen={false}
        allowsPictureInPicture={pipSupported}
        startsPictureInPictureAutomatically={pipSupported}
        onPictureInPictureStart={() => setInPip(true)}
        onPictureInPictureStop={() => setInPip(false)}
      />

      {/* In the small pop-out window show only the picture. */}
      {!inPip && <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers} />}

      {!inPip && activeCue && (
        <View pointerEvents="none" style={[styles.subtitleWrap, { bottom: controlsActive ? 118 : 34 }]}>
          <Text
            style={[
              styles.subtitle,
              {
                fontSize: settings.subtitle.size,
                lineHeight: settings.subtitle.size * 1.3,
                color: SUBTITLE_COLORS[settings.subtitle.color],
              },
            ]}
          >
            {activeCue.text}
          </Text>
        </View>
      )}

      {buffering && !error && !inPip && (
        <View style={styles.centerAbs} pointerEvents="none">
          <ActivityIndicator size="large" color="#fff" />
        </View>
      )}

      {hud && !inPip && (
        <View style={styles.centerAbs} pointerEvents="none">
          <View style={styles.hud}>
            <Ionicons name={hud.icon} size={30} color="#fff" />
            <Text style={styles.hudText}>{hud.text}</Text>
            {hud.sub ? <Text style={styles.hudSub}>{hud.sub}</Text> : null}
          </View>
        </View>
      )}

      {error && (
        <View style={styles.centerAbs}>
          <Ionicons name="alert-circle-outline" size={42} color="#fff" />
          <Text style={styles.errorText}>{error}</Text>
          <View style={{ flexDirection: "row", gap: 12 }}>
            <Pressable style={styles.errorBtn} onPress={() => navigation.goBack()}>
              <Text style={styles.errorBtnLabel}>Go back</Text>
            </Pressable>
            {hasNext && (
              <Pressable style={styles.errorBtn} onPress={() => goTo(index + 1)}>
                <Text style={styles.errorBtnLabel}>Next video</Text>
              </Pressable>
            )}
          </View>
        </View>
      )}

      {/* Locked: only an unlock button */}
      {locked && controlsVisible && !inPip && (
        <View style={[styles.lockedWrap, { left: Math.max(insets.left, 16) }]} pointerEvents="box-none">
          <Pressable
            style={styles.unlockBtn}
            onPress={() => {
              setLocked(false);
              revealControls();
            }}
          >
            <Ionicons name="lock-closed" size={22} color="#fff" />
          </Pressable>
        </View>
      )}

      {/* Full controls — always mounted so they can fade; inert when hidden */}
      {!error && !inPip && (
        <Animated.View
          style={[StyleSheet.absoluteFill, { opacity: fade }]}
          pointerEvents={controlsActive ? "box-none" : "none"}
        >
          <LinearGradient
            colors={["rgba(0,0,0,0.78)", "rgba(0,0,0,0)"]}
            style={[styles.scrimTop, { height: 120 + insets.top }]}
            pointerEvents="none"
          />
          <LinearGradient
            colors={["rgba(0,0,0,0)", "rgba(0,0,0,0.85)"]}
            style={[styles.scrimBottom, { height: 190 + insets.bottom }]}
            pointerEvents="none"
          />

          {/* Top bar */}
          <View style={[styles.topBar, padSide, { paddingTop: Math.max(insets.top, 10) }]} pointerEvents="box-none">
            <Pressable onPress={() => navigation.goBack()} hitSlop={12} style={styles.roundBtn}>
              <Ionicons name="chevron-back" size={24} color="#fff" />
            </Pressable>
            <View style={styles.titleWrap}>
              <Text numberOfLines={1} style={styles.topTitle}>
                {video.title}
              </Text>
              <View style={styles.metaRow}>
                {quality ? (
                  <View style={styles.qualityChip}>
                    <Text style={styles.qualityText}>{quality}</Text>
                  </View>
                ) : null}
                {queueRef.current.length > 1 && (
                  <Text style={styles.metaText}>
                    {index + 1} of {queueRef.current.length}
                  </Text>
                )}
              </View>
            </View>
            <Pressable
              onPress={() => {
                setMenu("subtitles");
                revealControls();
              }}
              hitSlop={8}
              style={styles.roundBtn}
            >
              <Ionicons name="chatbox-ellipses-outline" size={21} color={cues ? colors.brandBright : "#fff"} />
            </Pressable>
            <Pressable onPress={() => setMenu("speed")} hitSlop={8} style={styles.speedPill}>
              <Text style={styles.speedText}>{rate}x</Text>
            </Pressable>
            <Pressable
              onPress={() => {
                const next = (aspectIdx + 1) % ASPECTS.length;
                setAspectIdx(next);
                showHud({ icon: ASPECTS[next].icon, text: ASPECTS[next].label });
                revealControls();
              }}
              hitSlop={8}
              style={styles.roundBtn}
            >
              <Ionicons name={aspect.icon} size={21} color="#fff" />
            </Pressable>
          </View>

          {/* Centre transport */}
          <View style={styles.centerRow} pointerEvents="box-none">
            <Pressable disabled={!hasPrev} onPress={() => goTo(index - 1)} hitSlop={10} style={[styles.sideBtn, !hasPrev && styles.disabled]}>
              <Ionicons name="play-skip-back" size={26} color="#fff" />
            </Pressable>
            <Pressable onPress={() => seekBy(-settings.seekStepSeconds)} hitSlop={10} style={styles.seekBtn}>
              <Ionicons name="play-back" size={28} color="#fff" />
              <Text style={styles.seekLabel}>{settings.seekStepSeconds}</Text>
            </Pressable>
            <Pressable onPress={togglePlay} style={styles.playBtn}>
              <Ionicons name={finishedRef.current ? "refresh" : playing ? "pause" : "play"} size={38} color={colors.bg} />
            </Pressable>
            <Pressable onPress={() => seekBy(settings.seekStepSeconds)} hitSlop={10} style={styles.seekBtn}>
              <Ionicons name="play-forward" size={28} color="#fff" />
              <Text style={styles.seekLabel}>{settings.seekStepSeconds}</Text>
            </Pressable>
            <Pressable disabled={!hasNext} onPress={() => goTo(index + 1)} hitSlop={10} style={[styles.sideBtn, !hasNext && styles.disabled]}>
              <Ionicons name="play-skip-forward" size={26} color="#fff" />
            </Pressable>
          </View>

          {/* Bottom bar */}
          <View style={[styles.bottomBar, padSide, { paddingBottom: Math.max(insets.bottom, 12) }]} pointerEvents="box-none">
            <View style={styles.seekRow}>
              <Text style={styles.time}>{formatClock(shownPos)}</Text>
              <Slider
                style={styles.slider}
                minimumValue={0}
                maximumValue={Math.max(dur, 1)}
                value={shownPos}
                minimumTrackTintColor={colors.brandBright}
                maximumTrackTintColor="rgba(255,255,255,0.3)"
                thumbTintColor="#fff"
                onSlidingStart={() => setScrubbing(true)}
                onValueChange={(v) => {
                  setScrubPos(v);
                  showHud({ icon: "play-forward", text: formatClock(v) }, 600);
                }}
                onSlidingComplete={(v) => {
                  seekTo(v);
                  setScrubbing(false);
                  revealControls();
                }}
              />
              <Text style={styles.time}>{formatClock(dur)}</Text>
            </View>
            <View style={styles.toolRow}>
              <Pressable
                onPress={() => {
                  setLocked(true);
                  setControlsVisible(false);
                  showHud({ icon: "lock-closed", text: "Locked" });
                }}
                hitSlop={10}
                style={styles.tool}
              >
                <Ionicons name="lock-open-outline" size={21} color="#fff" />
                <Text style={styles.toolLabel}>Lock</Text>
              </Pressable>
              {pipSupported && (
                <Pressable onPress={enterPip} hitSlop={10} style={styles.tool}>
                  <Ionicons name="albums-outline" size={21} color="#fff" />
                  <Text style={styles.toolLabel}>Pop out</Text>
                </Pressable>
              )}
              <Pressable
                onPress={async () => {
                  const next = await toggleVideoFavorite(video.id);
                  setIsFavorite(next.includes(video.id));
                }}
                hitSlop={10}
                style={styles.tool}
              >
                <Ionicons name={isFavorite ? "star" : "star-outline"} size={21} color={isFavorite ? "#E8C34C" : "#fff"} />
                <Text style={styles.toolLabel}>Favorite</Text>
              </Pressable>
              <Pressable onPress={() => setLandscape((l) => !l)} hitSlop={10} style={styles.tool}>
                <Ionicons name={landscape ? "phone-portrait-outline" : "phone-landscape-outline"} size={21} color="#fff" />
                <Text style={styles.toolLabel}>Rotate</Text>
              </Pressable>
              <Pressable
                onPress={() => {
                  setVolume((v) => (v > 0 ? 0 : 1));
                  showHud({ icon: volume > 0 ? "volume-mute" : "volume-high", text: volume > 0 ? "Muted" : "100%" });
                }}
                hitSlop={10}
                style={styles.tool}
              >
                <Ionicons name={volume > 0 ? "volume-high-outline" : "volume-mute-outline"} size={21} color="#fff" />
                <Text style={styles.toolLabel}>{volume > 0 ? "Mute" : "Unmute"}</Text>
              </Pressable>
            </View>
          </View>
        </Animated.View>
      )}

      {/* Speed / subtitle menus */}
      <Modal visible={menu !== null} transparent animationType="fade" onRequestClose={() => setMenu(null)} supportedOrientations={["portrait", "landscape"]}>
        <Pressable style={styles.menuScrim} onPress={() => setMenu(null)}>
          <Pressable style={styles.menuCard} onPress={(e) => e.stopPropagation()}>
            {menu === "speed" && (
              <>
                <Text style={styles.menuTitle}>Playback speed</Text>
                <View style={styles.chipRow}>
                  {SPEEDS.map((s) => (
                    <Pressable
                      key={s}
                      onPress={() => {
                        setRate(s);
                        setMenu(null);
                        showHud({ icon: "speedometer-outline", text: `${s}x` });
                      }}
                      style={[styles.chip, s === rate && styles.chipActive]}
                    >
                      <Text style={[styles.chipLabel, s === rate && styles.chipLabelActive]}>{s}x</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}

            {menu === "subtitles" && (
              <>
                <Text style={styles.menuTitle}>Subtitles</Text>
                <Pressable style={styles.menuRow} onPress={pickSubtitle}>
                  <Ionicons name="document-text-outline" size={20} color={colors.textSecondary} />
                  <Text style={styles.menuRowLabel} numberOfLines={1}>
                    {subtitleName ? subtitleName : "Load a .srt / .vtt file…"}
                  </Text>
                </Pressable>
                {cues && (
                  <Pressable
                    style={styles.menuRow}
                    onPress={() => {
                      setCues(null);
                      setSubtitleName(null);
                    }}
                  >
                    <Ionicons name="close-circle-outline" size={20} color={colors.textSecondary} />
                    <Text style={styles.menuRowLabel}>Turn subtitles off</Text>
                  </Pressable>
                )}
                <Text style={styles.menuSub}>Size</Text>
                <View style={styles.chipRow}>
                  {[14, 18, 22, 28].map((sz) => (
                    <Pressable
                      key={sz}
                      onPress={() => changeSubtitle({ size: sz })}
                      style={[styles.chip, settings.subtitle.size === sz && styles.chipActive]}
                    >
                      <Text style={[styles.chipLabel, settings.subtitle.size === sz && styles.chipLabelActive]}>{sz}</Text>
                    </Pressable>
                  ))}
                </View>
                <Text style={styles.menuSub}>Colour</Text>
                <View style={styles.chipRow}>
                  {(Object.keys(SUBTITLE_COLORS) as AppSettings["subtitle"]["color"][]).map((c) => (
                    <Pressable
                      key={c}
                      onPress={() => changeSubtitle({ color: c })}
                      style={[styles.colorDot, { backgroundColor: SUBTITLE_COLORS[c] }, settings.subtitle.color === c && styles.colorDotActive]}
                    />
                  ))}
                </View>
              </>
            )}
          </Pressable>
        </Pressable>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: "#000", alignItems: "center", justifyContent: "center" },
  centerAbs: { ...StyleSheet.absoluteFillObject, alignItems: "center", justifyContent: "center", gap: 12 },
  scrimTop: { position: "absolute", top: 0, left: 0, right: 0 },
  scrimBottom: { position: "absolute", bottom: 0, left: 0, right: 0 },
  topBar: { position: "absolute", top: 0, left: 0, right: 0, flexDirection: "row", alignItems: "center", gap: 12 },
  roundBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" },
  titleWrap: { flex: 1 },
  topTitle: { fontFamily: type.bodySemiBold, color: "#fff", fontSize: 15 },
  metaRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 3 },
  qualityChip: { backgroundColor: colors.brandBright, borderRadius: 4, paddingHorizontal: 6, paddingVertical: 1 },
  qualityText: { fontFamily: type.bodySemiBold, color: colors.bg, fontSize: 10 },
  metaText: { fontFamily: type.body, color: "rgba(255,255,255,0.7)", fontSize: 11 },
  speedPill: { borderWidth: 1, borderColor: "rgba(255,255,255,0.6)", borderRadius: radius.pill, paddingHorizontal: 11, paddingVertical: 5 },
  speedText: { fontFamily: type.bodySemiBold, color: "#fff", fontSize: 12 },
  centerRow: { ...StyleSheet.absoluteFillObject, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 30 },
  playBtn: {
    width: 76,
    height: 76,
    borderRadius: 38,
    backgroundColor: colors.brandBright,
    alignItems: "center",
    justifyContent: "center",
    shadowColor: "#000",
    shadowOpacity: 0.4,
    shadowRadius: 10,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
  },
  sideBtn: { width: 46, height: 46, borderRadius: 23, backgroundColor: "rgba(255,255,255,0.14)", alignItems: "center", justifyContent: "center" },
  seekBtn: { alignItems: "center", justifyContent: "center" },
  seekLabel: { fontFamily: type.bodySemiBold, color: "#fff", fontSize: 10, marginTop: -2 },
  disabled: { opacity: 0.3 },
  bottomBar: { position: "absolute", left: 0, right: 0, bottom: 0 },
  seekRow: { flexDirection: "row", alignItems: "center", gap: 8 },
  slider: { flex: 1, height: 36 },
  time: { fontFamily: type.bodySemiBold, color: "#fff", fontSize: 12, minWidth: 46, textAlign: "center" },
  toolRow: { flexDirection: "row", justifyContent: "space-around", paddingTop: 2 },
  tool: { alignItems: "center", gap: 2, minWidth: 58 },
  toolLabel: { fontFamily: type.body, color: "rgba(255,255,255,0.85)", fontSize: 10 },
  subtitleWrap: { position: "absolute", left: 24, right: 24, alignItems: "center" },
  subtitle: {
    fontFamily: type.bodySemiBold,
    textAlign: "center",
    backgroundColor: "rgba(0,0,0,0.55)",
    paddingHorizontal: 10,
    paddingVertical: 3,
    borderRadius: 6,
    overflow: "hidden",
  },
  hud: { backgroundColor: "rgba(0,0,0,0.72)", borderRadius: radius.lg, paddingVertical: 14, paddingHorizontal: 24, alignItems: "center", gap: 4, minWidth: 110 },
  hudText: { fontFamily: type.displayBold, color: "#fff", fontSize: 20 },
  hudSub: { fontFamily: type.body, color: "rgba(255,255,255,0.7)", fontSize: 12 },
  lockedWrap: { position: "absolute", top: 0, bottom: 0, justifyContent: "center" },
  unlockBtn: { width: 48, height: 48, borderRadius: 24, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "rgba(255,255,255,0.4)" },
  errorText: { fontFamily: type.body, color: "#fff", fontSize: 14, textAlign: "center", paddingHorizontal: 32 },
  errorBtn: { backgroundColor: "rgba(255,255,255,0.16)", borderRadius: radius.pill, paddingVertical: 10, paddingHorizontal: 22 },
  errorBtnLabel: { fontFamily: type.bodySemiBold, color: "#fff", fontSize: 14 },
  menuScrim: { flex: 1, backgroundColor: "rgba(0,0,0,0.6)", alignItems: "center", justifyContent: "center", padding: 24 },
  menuCard: { width: "100%", maxWidth: 380, backgroundColor: colors.bgElevated, borderRadius: radius.lg, padding: 20 },
  menuTitle: { fontFamily: type.displayBold, color: colors.textPrimary, fontSize: 17, marginBottom: 12 },
  menuSub: { fontFamily: type.bodySemiBold, color: colors.textMuted, fontSize: 11, textTransform: "uppercase", letterSpacing: 1, marginTop: 14, marginBottom: 8 },
  menuRow: { flexDirection: "row", alignItems: "center", gap: 12, paddingVertical: 11, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.hairline },
  menuRowLabel: { flex: 1, fontFamily: type.body, color: colors.textPrimary, fontSize: 14 },
  chipRow: { flexDirection: "row", flexWrap: "wrap", gap: 10, alignItems: "center" },
  chip: { borderRadius: radius.pill, borderWidth: 1, borderColor: colors.hairline, paddingVertical: 7, paddingHorizontal: 16 },
  chipActive: { backgroundColor: colors.brandBright, borderColor: colors.brandBright },
  chipLabel: { fontFamily: type.bodySemiBold, color: colors.textSecondary, fontSize: 13 },
  chipLabelActive: { color: colors.bg },
  colorDot: { width: 30, height: 30, borderRadius: 15, borderWidth: 2, borderColor: "transparent" },
  colorDotActive: { borderColor: colors.brandBright },
});
