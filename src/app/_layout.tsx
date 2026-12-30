// src/app/_layout.tsx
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
  // true si el usuario entró desde el enlace de confirmación del correo.
  const [cuentaConfirmada] = useState(() => isWebSignupConfirmationUrl());
  const [isPasswordRecovery, setIsPasswordRecovery] = useState(() =>
    isWebRecoveryUrl(),
  );

  const segments = useSegments();
  const router = useRouter();

  // Aviso después de confirmar el correo desde el enlace del mail.
  useEffect(() => {
    if (cuentaConfirmada) {
      showAlert(
        "¡Correo confirmado!",
        "Tu cuenta fue verificada correctamente. ¡Bienvenido!",
        "success",
      );
    }
  }, [cuentaConfirmada]);

  // 0. En web, si Google/Supabase volvió con un error en la URL (por ejemplo, no se pudo
  //    crear la cuenta), lo mostramos en vez de dejar al usuario en el login sin explicación.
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

  // 1. Efecto para suscribirse a los cambios de autenticación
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

  // 2. En móvil nativo, procesamos deep links de OAuth / recuperación de contraseña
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

  // 3. Efecto Guardia: Redirige basándose en la sesión y la ruta actual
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
      // ⛔ USUARIO SIN SESIÓN -> Intenta ir a zona privada -> Lo enviamos al Login
      router.replace("/login");
    } else if (session && !inAuthGroup && !inResetPassword) {
      // ✅ USUARIO AUTENTICADO -> Está en login o index -> Lo enviamos a sus Gastos
      router.replace("/(tabs)/gastos");
    }
  }, [session, isInitialized, isPasswordRecovery, segments]);

  // Si no está inicializado, no renderizamos nada (evita pantallazos de rutas incorrectas)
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
