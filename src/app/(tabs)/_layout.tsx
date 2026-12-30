import { Ionicons } from "@expo/vector-icons";
import { Tabs } from "expo-router";
import { Platform, useWindowDimensions } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Palette, WideContentMaxWidth } from "../../constants/theme";

export default function TabsLayout() {
  const isWeb = Platform.OS === "web";
  // Deja lugar para la barra inferior del celular (indicador de inicio / barra de Safari).
  const insets = useSafeAreaInsets();

  const { width } = useWindowDimensions();
  const sidebar = isWeb && width >= 900;

  return (
    <Tabs
      screenOptions={{
        headerShown: false,
        tabBarPosition: sidebar ? "left" : "bottom",
        tabBarLabelPosition: sidebar ? "beside-icon" : "below-icon",
        tabBarActiveBackgroundColor: sidebar ? Palette.surfaceElevated : undefined,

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

          ...((sidebar
            ? {
                width: 220,
                height: "100%",
                paddingTop: 16,
                borderTopWidth: 0,
                borderRightWidth: 1,
                borderRightColor: Palette.border,
              }
            : isWeb
            ? {
                width: "100%",
                maxWidth: WideContentMaxWidth,
                alignSelf: "center",
              }
            : {}) as object),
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
