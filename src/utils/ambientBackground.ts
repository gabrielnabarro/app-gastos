import { Platform } from "react-native";

export const isIphonePwa = () => {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;

  const navigator = window.navigator;
  const isIosDevice = /iPhone|iPad|iPod/i.test(navigator.userAgent);
  const isStandalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia("(display-mode: standalone)").matches ||
    window.matchMedia("(display-mode: fullscreen)").matches;

  return isIosDevice && isStandalone;
};
