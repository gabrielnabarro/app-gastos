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
          ...(isWeb ? { marginLeft: 220 } : {}),
        },

        tabBarActiveTintColor: Palette.primary,
        tabBarInactiveTintColor: Palette.textMuted,

        tabBarStyle: {
          backgroundColor: Palette.surface,
          borderTopColor: Palette.border,
          borderTopWidth: isWeb ? 0 : 1,
          borderRightColor: Palette.border,
          borderRightWidth: isWeb ? 1 : 0,

          // Alto compacto: la pestaña (ícono + texto) más la zona segura del celular.
          height: isWeb ? "100%" : 49 + insets.bottom,
          width: isWeb ? 220 : "100%",
          position: isWeb ? "absolute" : "relative",
          top: isWeb ? 0 : undefined,
          left: isWeb ? 0 : undefined,
          right: isWeb ? undefined : 0,
          bottom: 0,
          paddingTop: isWeb ? 24 : 0,
          paddingBottom: isWeb ? 24 : insets.bottom,
          paddingHorizontal: isWeb ? 12 : 0,

          elevation: 0,
          shadowOpacity: 0,

          ...(isWeb
            ? {
                justifyContent: "flex-start",
              }
            : {}),
        },

        tabBarItemStyle: {
          marginHorizontal: isWeb ? 0 : 5,
          marginVertical: isWeb ? 3 : 0,
          height: isWeb ? 50 : undefined,
          borderRadius: isWeb ? 12 : 14,
          flexDirection: isWeb ? "row" : "column",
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
