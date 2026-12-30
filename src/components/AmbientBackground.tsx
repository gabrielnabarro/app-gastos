import { LinearGradient } from "expo-linear-gradient";
import { useEffect, useState } from "react";
import { Animated, Easing, Platform, StyleSheet, View } from "react-native";

interface AmbientBackgroundProps {
  enabled?: boolean;
}

export default function AmbientBackground({
  enabled = true,
}: AmbientBackgroundProps) {
  const [orbOne] = useState(() => new Animated.Value(0));
  const [orbTwo] = useState(() => new Animated.Value(0));
  const [orbThree] = useState(() => new Animated.Value(0));
  const [glow] = useState(() => new Animated.Value(0.16));

  useEffect(() => {
    if (Platform.OS !== "web" || !enabled) return;

    const loop = (
      value: Animated.Value,
      from: number,
      to: number,
      duration: number,
    ) =>
      Animated.loop(
        Animated.sequence([
          Animated.timing(value, {
            toValue: to,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: from,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      );

    const loops = [
      loop(orbOne, 0, 1, 9000),
      loop(orbTwo, 0, 1, 11000),
      loop(orbThree, 0, 1, 13000),
      Animated.loop(
        Animated.sequence([
          Animated.timing(glow, {
            toValue: 0.32,
            duration: 2600,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(glow, {
            toValue: 0.16,
            duration: 2600,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ),
    ];

    loops.forEach((animation) => animation.start());
    return () => loops.forEach((animation) => animation.stop());
  }, [enabled, orbOne, orbTwo, orbThree, glow]);

  if (Platform.OS !== "web" || !enabled) return null;

  return (
    <View pointerEvents="none" style={styles.container}>
      <LinearGradient
        colors={["#0B1019", "#111827", "#171E2B"]}
        start={{ x: 0, y: 0 }}
        end={{ x: 1, y: 1 }}
        style={StyleSheet.absoluteFill}
      />
      <Animated.View
        style={[
          styles.orb,
          styles.orbOne,
          {
            opacity: glow,
            transform: [
              {
                translateX: orbOne.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-50, 90],
                }),
              },
              {
                translateY: orbOne.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-20, 60],
                }),
              },
              {
                scale: orbOne.interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.9, 1.12],
                }),
              },
            ],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.orb,
          styles.orbTwo,
          {
            transform: [
              {
                translateX: orbTwo.interpolate({
                  inputRange: [0, 1],
                  outputRange: [70, -90],
                }),
              },
              {
                translateY: orbTwo.interpolate({
                  inputRange: [0, 1],
                  outputRange: [20, -70],
                }),
              },
            ],
          },
        ]}
      />
      <Animated.View
        style={[
          styles.orb,
          styles.orbThree,
          {
            transform: [
              {
                translateX: orbThree.interpolate({
                  inputRange: [0, 1],
                  outputRange: [-20, 60],
                }),
              },
              {
                translateY: orbThree.interpolate({
                  inputRange: [0, 1],
                  outputRange: [40, -40],
                }),
              },
            ],
          },
        ]}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    ...StyleSheet.absoluteFillObject,
    position: "absolute",
    overflow: "hidden",
  },
  orb: {
    position: "absolute",
    borderRadius: 999,
  },
  orbOne: {
    width: 420,
    height: 420,
    left: -180,
    top: -120,
    backgroundColor: "rgba(22,211,238,0.18)",
  },
  orbTwo: {
    width: 520,
    height: 520,
    right: -260,
    bottom: -180,
    backgroundColor: "rgba(139,92,246,0.16)",
  },
  orbThree: {
    width: 320,
    height: 320,
    left: "35%",
    bottom: "-8%",
    backgroundColor: "rgba(79,140,255,0.12)",
  },
});
