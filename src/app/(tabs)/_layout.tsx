import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Platform } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Palette, WideContentMaxWidth } from "../../constants/theme";

export default function TabsLayout() {
  const isWeb = Platform.OS === "web";
  // Deja lugar para la barra inferior del celular (indicador de inicio / barra de Safari).
  const insets = useSafeAreaInsets();

  return (
    <Tabs
      screenOptions={{
        headerShown: false,

        sceneStyle: {
          backgroundColor: Palette.background,
        },

        tabBarActiveTintColor: Palette.primary,
        tabBarInactiveTintColor: Palette.textMuted,

        tabBarStyle: {
          backgroundColor: Palette.surface,
          borderTopColor: Palette.border,
          borderTopWidth: 1,

          // Alto compacto: la pestaña (ícono + texto) más la zona segura del celular.
          height: (isWeb ? 56 : 49) + insets.bottom,
          paddingTop: 0,
          paddingBottom: insets.bottom,

          elevation: 0,
          shadowOpacity: 0,

          ...(isWeb
            ? {
                width: "100%",
                maxWidth: WideContentMaxWidth,
                alignSelf: "center",
              }
            : {}),
        },

        tabBarItemStyle: {
          marginHorizontal: 5,
          borderRadius: 14,
        },

        tabBarLabelStyle: {
          fontSize: 12,
          fontWeight: "600",
          marginTop: 2,
        },
      }}
    >
      <Tabs.Screen
        name="gastos"
        options={{
          title: "Gastos",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "wallet" : "wallet-outline"}
              size={20}
              color={color}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="reportes"
        options={{
          title: "Reportes",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "pie-chart" : "pie-chart-outline"}
              size={20}
              color={color}
            />
          ),
        }}
      />

      <Tabs.Screen
        name="configuracion"
        options={{
          title: "Configuración",
          tabBarIcon: ({ color, focused }) => (
            <Ionicons
              name={focused ? "settings" : "settings-outline"}
              size={20}
              color={color}
            />
          ),
        }}
      />
    </Tabs>
  );
}
