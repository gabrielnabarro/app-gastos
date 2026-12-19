// src/utils/auth.ts
import { Platform } from "react-native";
import { supabase } from "../../supabase";

export interface AuthUrlParams {
  accessToken: string | null;
  refreshToken: string | null;
  code: string | null;
  type: string | null;
}

/** Extrae tokens o código OAuth/recovery desde la query o el hash de una URL. */
export function extractAuthParams(url: string): AuthUrlParams {
  const hashIndex = url.indexOf("#");
  const queryIndex = url.indexOf("?");
  const hashParams = new URLSearchParams(
    hashIndex !== -1 ? url.slice(hashIndex + 1) : "",
  );
  const queryParams = new URLSearchParams(
    queryIndex !== -1
      ? url.slice(queryIndex + 1, hashIndex !== -1 ? hashIndex : undefined)
      : "",
  );

  return {
    accessToken:
      hashParams.get("access_token") ?? queryParams.get("access_token"),
    refreshToken:
      hashParams.get("refresh_token") ?? queryParams.get("refresh_token"),
    code: queryParams.get("code"),
    type: hashParams.get("type") ?? queryParams.get("type"),
  };
}

/** Detecta en web si la URL actual corresponde a un enlace de recuperación de contraseña. */
export function isWebRecoveryUrl(): boolean {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  const { type } = extractAuthParams(window.location.href);
  return type === "recovery";
}

export function isValidEmail(email: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

/**
 * Consulta la función RPC `check_email_exists` en Supabase para saber si el correo
 * está registrado en `auth.users`. Retorna `null` si la función no existe o falló la consulta.
 */
export async function checkEmailExists(
  email: string,
): Promise<{ exists: boolean | null; errorCode?: string }> {
  const { data, error } = await supabase.rpc("check_email_exists", {
    email_input: email.trim().toLowerCase(),
  });

  if (error) {
    console.warn("No se pudo verificar existencia del correo:", error.message);
    return { exists: null, errorCode: error.code };
  }

  return { exists: Boolean(data) };
}

/** Traduce errores comunes de Supabase Auth a mensajes claros en español. */
export function mapAuthError(
  error: any,
  context: "login" | "recovery" | "google",
): { title: string; message: string } {
  const raw = String(error?.message ?? "");
  const lower = raw.toLowerCase();

  if (lower.includes("email not confirmed")) {
    return {
      title: "Correo sin confirmar",
      message:
        "Tu cuenta aún no fue confirmada. Revisá tu casilla de correo para activarla.",
    };
  }

  if (lower.includes("invalid login credentials")) {
    return {
      title: "Credenciales incorrectas",
      message: "El correo electrónico o la contraseña ingresados son incorrectos.",
    };
  }

  if (lower.includes("user not found")) {
    return {
      title: "Correo no registrado",
      message: "No existe una cuenta registrada con ese correo electrónico.",
    };
  }

  if (
    lower.includes("for security purposes") ||
    lower.includes("rate limit") ||
    error?.status === 429
  ) {
    return {
      title: "Demasiados intentos",
      message:
        "Por seguridad, esperá unos segundos antes de volver a solicitarlo.",
    };
  }

  if (
    lower.includes("failed to fetch") ||
    lower.includes("network") ||
    lower.includes("fetch")
  ) {
    return {
      title: "Error de conexión",
      message:
        "No se pudo conectar con el servidor. Verificá tu conexión a internet.",
    };
  }

  const defaultTitles = {
    login: "Error de acceso",
    recovery: "No se pudo enviar el enlace",
    google: "Error con Google",
  };

  return {
    title: defaultTitles[context],
    message: raw || "Ocurrió un error inesperado. Intentá nuevamente.",
  };
}
