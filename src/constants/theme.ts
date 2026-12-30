import "@/global.css";
import { Platform } from "react-native";

export const Palette = {
  background: "#0B1120",
  surface: "#172338",
  surfaceElevated: "#1E2D45",
  surfaceHover: "#263750",

  primary: "#4F8CFF",
  primaryLight: "#78A9FF",
  primarySoft: "rgba(79,140,255,0.14)",

  secondary: "#8B5CF6",
  secondarySoft: "rgba(139,92,246,0.14)",

  success: "#34D399",
  successSoft: "rgba(52,211,153,0.14)",

  danger: "#FB7185",
  dangerSoft: "rgba(251,113,133,0.14)",

  warning: "#FBBF24",

  text: "#F8FAFC",
  textSecondary: "#94A3B8",
  textMuted: "#64748B",

  border: "rgba(148,163,184,0.12)",
  divider: "rgba(148,163,184,0.10)",
};

export const Colors = {
  light: {
    text: "#000000",
    background: "#ffffff",
    backgroundElement: "#F0F0F3",
    backgroundSelected: "#E0E1E6",
    textSecondary: "#60646C",
  },
  dark: {
    text: Palette.text,
    background: Palette.background,
    backgroundElement: Palette.surface,
    backgroundSelected: Palette.surfaceElevated,
    textSecondary: Palette.textSecondary,
  },
} as const;

export type ThemeColor = keyof typeof Colors.light & keyof typeof Colors.dark;

export const Fonts = Platform.select({
  ios: {
    sans: "system-ui",
    serif: "ui-serif",
    rounded: "ui-rounded",
    mono: "ui-monospace",
  },
  default: {
    sans: "normal",
    serif: "serif",
    rounded: "normal",
    mono: "monospace",
  },
  web: {
    sans: "var(--font-display)",
    serif: "var(--font-serif)",
    rounded: "var(--font-rounded)",
    mono: "var(--font-mono)",
  },
});

export const Spacing = {
  half: 2,
  one: 4,
  two: 8,
  three: 16,
  four: 24,
  five: 32,
  six: 64,
};

export const BottomTabInset = Platform.select({ ios: 50, android: 80 }) ?? 0;

export const MaxContentWidth = 800;
export const DesktopMaxWidth = 480;
export const ModalMaxWidth = 440;
export const ReportesMaxWidth = 1080;
// Ancho máximo del contenido en pantallas grandes (web). Debajo de esto se adapta.
export const WideContentMaxWidth = 1320;

export const Radius = {
  small: 10,
  medium: 14,
  large: 20,
  extraLarge: 26,
  full: 999,
};
