import { Session } from "@supabase/supabase-js";
import * as Linking from "expo-linking";
import * as Notifications from "expo-notifications";
import { Stack, useRouter, useSegments } from "expo-router";
import { useEffect, useState } from "react";
import { Platform } from "react-native";
import { supabase } from "../../supabase";
import AppAlertModal from "../components/AppAlertModal";
import AmbientBackground from "../components/AmbientBackground";
import { showAlert } from "../utils/alert";
import { isIphonePwa } from "../utils/ambientBackground";
import {
  extractAuthError,
  extractAuthParams,
  isWebRecoveryUrl,
  isWebSignupConfirmationUrl,
  mapAuthError,
} from "../utils/auth";

export default function RootLayout() {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    document.documentElement.dataset.ambient =
      isIphonePwa() ? "iphone-pwa" : "normal";
  }, []);

  useEffect(() => {
    if (Platform.OS === "web" && typeof document !== "undefined") {
      document.title = "Mis Gastos";
    }
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") return;
    Notifications.setNotificationHandler({
      handleNotification: async () => ({
        shouldPlaySound: true,
        shouldSetBadge: false,
        shouldShowAlert: true,
        shouldShowBanner: true,
        shouldShowList: true,
      }),
    });
  }, []);
  const [session, setSession] = useState<Session | null>(null);
  const [isInitialized, setIsInitialized] = useState(false);
  const [cuentaConfirmada] = useState(() => isWebSignupConfirmationUrl());
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(() =>
    isWebRecoveryUrl(),
  );

  const segments = useSegments();
  const router = useRouter();

  useEffect(() => {
    if (cuentaConfirmada) {
      showAlert(
        "¡Correo confirmado!",
        "Tu cuenta fue verificada correctamente. ¡Bienvenido!",
        "success",
      );
    }
  }, [cuentaConfirmada]);

  useEffect(() => {
    if (Platform.OS !== "web" || typeof window === "undefined") return;
    const authError = extractAuthError(window.location.href);
    if (!authError) return;
    const mapped = mapAuthError(
      { message: authError.description || authError.error },
      "google",
    );
    showAlert(mapped.title, mapped.message, "error");
    window.history.replaceState(null, "", window.location.pathname);
  }, []);

  useEffect(() => {
    supabase.auth.getSession().then(({ data: { session } }) => {
      setSession(session);
      setIsInitialized(true);
    });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      setSession(session);
      if (event === "PASSWORD_RECOVERY") {
        setIsPasswordRecovery(true);
      } else if (event === "USER_UPDATED" || event === "SIGNED_OUT") {
        setIsPasswordRecovery(false);
      }
    });

    return () => subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (Platform.OS === "web") return;

    const handleDeepLink = async (url: string | null) => {
      if (!url) return;
      const { accessToken, refreshToken, code, type } = extractAuthParams(url);

      if (type === "recovery") {
        setIsPasswordRecovery(true);
      }

      if (accessToken && refreshToken) {
        await supabase.auth.setSession({
          access_token: accessToken,
          refresh_token: refreshToken,
        });
      } else if (code) {
        await supabase.auth.exchangeCodeForSession(code);
      }
    };

    Linking.getInitialURL().then(handleDeepLink);
    const linkSub = Linking.addEventListener("url", ({ url }) => {
      handleDeepLink(url);
    });

    return () => linkSub.remove();
  }, []);

  useEffect(() => {
    if (!isInitialized) return;

    const currentRoute = segments[0];
    const inAuthGroup = currentRoute === "(tabs)";
    const inResetPassword = currentRoute === "reset-password";

    if (isPasswordRecovery) {
      if (!inResetPassword) {
        router.replace("/reset-password");
      }
      return;
    }

    if (!session && inAuthGroup) {
      router.replace("/login");
    } else if (session && !inAuthGroup && !inResetPassword) {
      router.replace("/(tabs)/gastos");
    }
  }, [session, isInitialized, isPasswordRecovery, segments]);

  if (!isInitialized) return null;

  return (
    <>
      <AmbientBackground enabled={isIphonePwa()} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: "#111724" },
        }}
      >
        <Stack.Screen name="index" />
        <Stack.Screen name="login" />
        <Stack.Screen name="reset-password" />
        <Stack.Screen name="(tabs)" />
      </Stack>
      <AppAlertModal />
    </>
  );
}