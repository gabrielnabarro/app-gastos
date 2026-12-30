import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  Animated,
  Easing,
  Image,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from "react-native";
import { supabase } from "../../supabase";
import { Palette } from "../constants/theme";
import ModalConfirmarEliminacion from "./ModalConfirmarEliminacion";

export default function Sidebar({ state, descriptors, navigation }: BottomTabBarProps) {
  const [user, setUser] = useState({ name: "", avatar: "" });
  const [logoutModalVisible, setLogoutModalVisible] = useState(false);
  const [activePulse] = useState(() => new Animated.Value(0));
  const [sidebarShimmer] = useState(() => new Animated.Value(-180));
  const [sideGlow] = useState(() => new Animated.Value(0.12));

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const meta = data.user?.user_metadata ?? {};
      setUser({
        name: meta.full_name || meta.name || data.user?.email || "Usuario",
        avatar: meta.avatar_url || meta.picture || "",
      });
    });
  }, []);

  useEffect(() => {
    if (Platform.OS !== "web") return;

    const pulseLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(activePulse, {
          toValue: 1,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(activePulse, {
          toValue: 0,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );
    const shimmerLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(800),
        Animated.timing(sidebarShimmer, {
          toValue: 220,
          duration: 5000,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(sidebarShimmer, {
          toValue: -180,
          duration: 1200,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ]),
    );
    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(sideGlow, {
          toValue: 0.32,
          duration: 2600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(sideGlow, {
          toValue: 0.12,
          duration: 2600,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    pulseLoop.start();
    shimmerLoop.start();
    glowLoop.start();

    return () => {
      pulseLoop.stop();
      shimmerLoop.stop();
      glowLoop.stop();
    };
  }, [activePulse, sidebarShimmer, sideGlow]);

  const cerrarSesion = async () => {
    setLogoutModalVisible(false);
    await supabase.auth.signOut();
    router.replace("/login");
  };

  return (
    <View style={styles.sidebar}>
      {Platform.OS === "web" ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sideGlow,
              {
                opacity: sideGlow,
              },
            ]}
          />
          <Animated.View
            pointerEvents="none"
            style={[
              styles.sidebarShimmer,
              {
                transform: [
                  { translateY: sidebarShimmer },
                  { rotate: "18deg" },
                ],
              },
            ]}
          />
        </>
      ) : null}

      <View style={styles.profile}>
        {user.avatar ? (
          <Image source={{ uri: user.avatar }} style={styles.avatar} />
        ) : (
          <View style={[styles.avatar, styles.avatarFallback]}>
            <Text style={styles.initial}>{user.name.charAt(0).toUpperCase()}</Text>
          </View>
        )}
        <Text style={styles.name} numberOfLines={2}>{user.name}</Text>
      </View>

      {state.routes.map((route, index) => {
        const { options } = descriptors[route.key];
        const focused = state.index === index;
        const color = focused ? Palette.primary : Palette.textSecondary;
        return (
          <Pressable
            key={route.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: focused }}
            style={[styles.item, focused && styles.itemActive]}
            onPress={() => {
              const event = navigation.emit({ type: "tabPress", target: route.key, canPreventDefault: true });
              if (!focused && !event.defaultPrevented) navigation.navigate(route.name);
            }}
          >
            {Platform.OS === "web" && focused ? (
              <Animated.View
                pointerEvents="none"
                style={[
                  styles.activePulse,
                  {
                    opacity: activePulse.interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.05, 0.24],
                    }),
                    transform: [
                      {
                        scaleX: activePulse.interpolate({
                          inputRange: [0, 1],
                          outputRange: [0.82, 1.05],
                        }),
                      },
                    ],
                  },
                ]}
              />
            ) : null}
            {options.tabBarIcon?.({ focused, color, size: 20 })}
            <Text style={[styles.label, { color }]}>{options.title ?? route.name}</Text>
          </Pressable>
        );
      })}

      <Pressable
        accessibilityRole="button"
        style={[styles.item, styles.logout]}
        onPress={() => setLogoutModalVisible(true)}
      >
        <Ionicons name="log-out-outline" size={20} color={Palette.danger} />
        <Text style={[styles.label, { color: Palette.danger }]}>Cerrar sesión</Text>
      </Pressable>

      <ModalConfirmarEliminacion
        visible={logoutModalVisible}
        onClose={() => setLogoutModalVisible(false)}
        onConfirm={cerrarSesion}
        title="Cerrar sesión"
        message="¿Deseás cerrar tu sesión en Mis Gastos?"
        confirmLabel="Cerrar sesión"
        cancelLabel="Cancelar"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  sidebar: {
    width: 220,
    height: "100%",
    padding: 12,
    gap: 4,
    backgroundColor: Palette.surface,
    borderRightWidth: 1,
    borderRightColor: Palette.border,
    overflow: "hidden",
  },
  sideGlow: {
    position: "absolute",
    width: 180,
    height: 180,
    borderRadius: 90,
    left: -125,
    top: -65,
    backgroundColor: Palette.primary,
  },
  sidebarShimmer: {
    position: "absolute",
    width: 48,
    height: 280,
    left: "48%",
    top: -120,
    borderRadius: 30,
    backgroundColor: "rgba(207,250,254,0.07)",
  },
  profile: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    paddingHorizontal: 4,
    paddingBottom: 16,
    marginBottom: 8,
    borderBottomWidth: 1,
    borderBottomColor: Palette.border,
    zIndex: 2,
  },
  avatar: { width: 42, height: 42, borderRadius: 21 },
  avatarFallback: { backgroundColor: Palette.surfaceElevated, alignItems: "center", justifyContent: "center" },
  initial: { color: Palette.text, fontWeight: "700" },
  name: { flex: 1, color: Palette.text, fontWeight: "700", fontSize: 14 },
  item: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: 12,
    overflow: "hidden",
    zIndex: 2,
  },
  itemActive: { backgroundColor: Palette.surfaceElevated },
  activePulse: {
    position: "absolute",
    left: 0,
    right: 0,
    top: 0,
    bottom: 0,
    borderRadius: 12,
    backgroundColor: Palette.primary,
  },
  label: { fontSize: 14, fontWeight: "600" },
  logout: { marginTop: "auto", backgroundColor: Palette.dangerSoft },
});
