import React, { useEffect, useMemo, useRef, useState } from "react";
import { Animated, Easing, LayoutChangeEvent, StyleSheet, View } from "react-native";
import Svg, { Defs, LinearGradient, Path, Stop } from "react-native-svg";
import { colors } from "../theme/colors";

type Props = {
  playing: boolean;
  height?: number;
};

const VIEW_W = 1440; // two identical halves so a half-width scroll loops seamlessly
const VIEW_H = 120;

/** A filled sine band spanning VIEW_W with an integer number of cycles. */
function wavePath(baseY: number, amplitude: number, cycles: number, phase: number): string {
  const steps = 160;
  let d = "";
  for (let i = 0; i <= steps; i++) {
    const x = (i / steps) * VIEW_W;
    const y = baseY + amplitude * Math.sin((i / steps) * cycles * 2 * Math.PI + phase);
    d += `${i === 0 ? "M" : "L"}${x.toFixed(1)},${y.toFixed(1)} `;
  }
  return `${d}L${VIEW_W},${VIEW_H} L0,${VIEW_H} Z`;
}

const LAYERS = [
  { id: "a", base: 60, amp: 34, cycles: 4, phase: 0, opacity: 0.9, duration: 4200 },
  { id: "b", base: 70, amp: 26, cycles: 6, phase: 1.6, opacity: 0.55, duration: 5600 },
  { id: "c", base: 80, amp: 18, cycles: 8, phase: 3.1, opacity: 0.35, duration: 7000 },
];

/**
 * Three overlapping waves in the wave-art gradient. Each layer is an
 * Animated.View sliding left by exactly one half of its width (one full
 * repeat of the pattern), so the motion loops with no jump. Paused =
 * everything settles in place.
 */
export function WavePulse({ playing, height = 120 }: Props) {
  const [width, setWidth] = useState(0);
  const anims = useRef(LAYERS.map(() => new Animated.Value(0))).current;
  const paths = useMemo(() => LAYERS.map((l) => wavePath(l.base, l.amp, l.cycles, l.phase)), []);

  useEffect(() => {
    if (!width) return;
    const loops = anims.map((v, i) =>
      Animated.loop(
        Animated.timing(v, {
          toValue: 1,
          duration: LAYERS[i].duration,
          easing: Easing.linear,
          useNativeDriver: true,
        })
      )
    );
    if (playing) loops.forEach((l) => l.start());
    return () => loops.forEach((l) => l.stop());
  }, [playing, width, anims]);

  return (
    <View
      style={[styles.wrap, { height }]}
      pointerEvents="none"
      onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}
    >
      {width > 0 &&
        LAYERS.map((layer, i) => (
          <Animated.View
            key={layer.id}
            style={[
              StyleSheet.absoluteFill,
              {
                width: width * 2,
                opacity: layer.opacity,
                transform: [{ translateX: anims[i].interpolate({ inputRange: [0, 1], outputRange: [0, -width] }) }],
              },
            ]}
          >
            <Svg width="100%" height="100%" viewBox={`0 0 ${VIEW_W} ${VIEW_H}`} preserveAspectRatio="none">
              <Defs>
                <LinearGradient id={`waveGrad-${layer.id}`} x1="0" y1="0" x2="1" y2="0">
                  <Stop offset="0" stopColor={colors.waveAmber} />
                  <Stop offset="0.25" stopColor={colors.waveCoral} />
                  <Stop offset="0.5" stopColor={colors.waveViolet} />
                  <Stop offset="0.75" stopColor={colors.waveBlue} />
                  <Stop offset="1" stopColor={colors.waveAmber} />
                </LinearGradient>
              </Defs>
              <Path d={paths[i]} fill={`url(#waveGrad-${layer.id})`} />
            </Svg>
          </Animated.View>
        ))}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: "100%", overflow: "hidden" },
});
