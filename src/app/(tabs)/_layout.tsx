// src/app/(tabs)/_layout.tsx
import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Platform, useWindowDimensions } from "react-native";
import { DesktopMaxWidth } from "../../constants/theme";

export default function TabsLayout() {
  const { width } = useWindowDimensions();
  const horizontalInset =
    width > DesktopMaxWidth ? (width - DesktopMaxWidth) / 2 : 0;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: "#0F172A" },
        tabBarActiveTintColor: "#3B82F6", // Color azul estilo Tailwind para la pestaña activa
        tabBarStyle: {
          backgroundColor: "#1E293B",
          borderTopColor: "#334155",
          paddingTop: 6,
          paddingBottom: Platform.OS === "web" ? 10 : 6,
          ...(Platform.OS === "web" ? { height: 64 } : {}),
          ...(horizontalInset > 0
            ? { paddingHorizontal: horizontalInset }
            : {}),
        },
      }}
    >
      {/* Pestaña 1: Gastos */}
      <Tabs.Screen
        name="gastos"
        options={{
          title: "Gastos",
          tabBarIcon: ({ color }) => (
            <Ionicons name="wallet-outline" size={24} color={color} />
          ),
        }}
      />

      {/* Pestaña 2: Reportes (Esta es la que te desapareció) */}
      <Tabs.Screen
        name="reportes"
        options={{
          title: "Reportes",
          tabBarIcon: ({ color }) => (
            <Ionicons name="pie-chart-outline" size={24} color={color} />
          ),
        }}
      />

      {/* Pestaña 3: Configuración */}
      <Tabs.Screen
        name="configuracion"
        options={{
          title: "Configuración",
          tabBarIcon: ({ color }) => (
            <Ionicons name="settings-outline" size={24} color={color} />
          ),
        }}
      />
    </Tabs>
  );
}
