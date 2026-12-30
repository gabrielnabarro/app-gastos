import { Ionicons } from "@expo/vector-icons";
import type { BottomTabBarProps } from "@react-navigation/bottom-tabs";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Image, Pressable, StyleSheet, Text, View } from "react-native";
import { supabase } from "../../supabase";
import { Palette } from "../constants/theme";

export default function Sidebar({ state, descriptors, navigation }: BottomTabBarProps) {
  const [user, setUser] = useState({ name: "", avatar: "" });

  useEffect(() => {
    supabase.auth.getUser().then(({ data }) => {
      const meta = data.user?.user_metadata ?? {};
      setUser({
        name: meta.full_name || meta.name || data.user?.email || "Usuario",
        avatar: meta.avatar_url || meta.picture || "",
      });
    });
  }, []);

  return (
    <View style={styles.sidebar}>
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
            {options.tabBarIcon?.({ focused, color, size: 20 })}
            <Text style={[styles.label, { color }]}>{options.title ?? route.name}</Text>
          </Pressable>
        );
      })}

      <Pressable
        accessibilityRole="button"
        style={[styles.item, styles.logout]}
        onPress={async () => {
          await supabase.auth.signOut();
          router.replace("/login");
        }}
      >
        <Ionicons name="log-out-outline" size={20} color={Palette.danger} />
        <Text style={[styles.label, { color: Palette.danger }]}>Cerrar sesión</Text>
      </Pressable>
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
  },
  avatar: { width: 42, height: 42, borderRadius: 21 },
  avatarFallback: { backgroundColor: Palette.surfaceElevated, alignItems: "center", justifyContent: "center" },
  initial: { color: Palette.text, fontWeight: "700" },
  name: { flex: 1, color: Palette.text, fontWeight: "700", fontSize: 14 },
  item: { flexDirection: "row", alignItems: "center", gap: 12, padding: 12, borderRadius: 12 },
  itemActive: { backgroundColor: Palette.surfaceElevated },
  label: { fontSize: 14, fontWeight: "600" },
  logout: { marginTop: "auto", backgroundColor: Palette.dangerSoft },
});
