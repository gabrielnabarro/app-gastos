// src/utils/auth.ts
import * as Linking from "expo-linking";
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

export interface AuthUrlError {
  error: string;
  code: string | null;
  description: string;
}

/** Si Supabase/Google volvió con un error (en la query o el hash de la URL), lo devuelve. */
export function extractAuthError(url: string): AuthUrlError | null {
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
  const get = (key: string) => hashParams.get(key) ?? queryParams.get(key);
  const error = get("error");
  const description = get("error_description");
  if (!error && !description) return null;
  return {
    error: error ?? "error",
    code: get("error_code"),
    description: description ?? error ?? "",
  };
}

/** URL a la que vuelve la app después de iniciar sesión o confirmar el correo. */
export function getAuthRedirectUrl(): string | undefined {
  if (Platform.OS === "web") {
    return typeof window !== "undefined" ? window.location.origin : undefined;
  }
  return Linking.createURL("/");
}

/** En web, true si el usuario llegó desde el enlace de confirmación de su correo. */
export function isWebSignupConfirmationUrl(): boolean {
  if (Platform.OS !== "web" || typeof window === "undefined") return false;
  const { hash, search } = window.location;
  return (
    /(^|[#?&])type=signup(&|$)/.test(hash) ||
    /[?&]type=signup(&|$)/.test(search)
  );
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
  context: "login" | "recovery" | "google" | "signup",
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

  if (
    lower.includes("user already registered") ||
    lower.includes("already been registered")
  ) {
    return {
      title: "Correo ya registrado",
      message:
        'Ya existe una cuenta con ese correo. Iniciá sesión, usá "Continuar con Google" o recuperá tu contraseña.',
    };
  }

  if (
    lower.includes("signups not allowed") ||
    lower.includes("signup is disabled") ||
    lower.includes("signups are disabled") ||
    lower.includes("signup_disabled")
  ) {
    return {
      title: "Registro deshabilitado",
      message:
        'El servidor no permite crear cuentas nuevas. En Supabase activá Authentication > Sign In / Providers > "Allow new users to sign up".',
    };
  }

  if (lower.includes("database error saving new user")) {
    return {
      title: "No se pudo crear la cuenta",
      message: `El servidor no pudo guardar el usuario nuevo (error de base de datos). Revisá si hay un trigger sobre auth.users que esté fallando. Detalle: ${raw}`,
    };
  }

  if (lower.includes("password should be at least") || lower.includes("weak")) {
    return {
      title: "Contraseña muy débil",
      message: raw || "Elegí una contraseña de al menos 6 caracteres.",
    };
  }

  if (
    lower.includes("unable to validate email") ||
    lower.includes("invalid email")
  ) {
    return {
      title: "Correo inválido",
      message: "Revisá que el correo electrónico esté bien escrito.",
    };
  }

  if (lower.includes("invalid login credentials")) {
    return {
      title: "Credenciales incorrectas",
      message:
        "El correo electrónico o la contraseña ingresados son incorrectos.",
    };
  }

  if (lower.includes("user not found")) {
    return {
      title: "Correo no registrado",
      message: "No existe una cuenta registrada con ese correo electrónico.",
    };
  }

  if (
    lower.includes("error sending confirmation email") ||
    lower.includes("error sending")
  ) {
    return {
      title: "No se pudo enviar el correo",
      message:
        "El servidor no pudo enviar el correo de confirmación. Configurá un servidor de correo propio en Supabase (Authentication > Emails > SMTP Settings) o probá de nuevo más tarde.",
    };
  }

  if (lower.includes("email address not authorized")) {
    return {
      title: "Correo no autorizado",
      message:
        "El servidor de correo de prueba de Supabase solo envía a los miembros del proyecto. Configurá un SMTP propio en Authentication > Emails > SMTP Settings.",
    };
  }

  if (
    lower.includes("email rate limit exceeded") ||
    lower.includes("over_email_send_rate_limit")
  ) {
    return {
      title: "Límite de correos alcanzado",
      message:
        "Se enviaron demasiados correos en poco tiempo. Esperá un rato y volvé a intentar, o configurá un SMTP propio en Supabase.",
    };
  }

  if (
    lower.includes("otp_expired") ||
    lower.includes("link is invalid or has expired") ||
    lower.includes("token has expired")
  ) {
    return {
      title: "Enlace vencido",
      message:
        'El enlace de confirmación venció o ya se usó. En el login tocá "Reenviar confirmación" para recibir uno nuevo.',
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
    signup: "No se pudo crear la cuenta",
  };

  return {
    title: defaultTitles[context],
    message: raw || "Ocurrió un error inesperado. Intentá nuevamente.",
  };
}
