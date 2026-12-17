// src/utils/alert.ts
import { Alert, Platform } from "react-native";

export type AlertVariant = "error" | "warning" | "success" | "info";

export interface AppAlertPayload {
  title: string;
  message: string;
  variant?: AlertVariant;
}

type AlertHandler = (payload: AppAlertPayload) => void;

let registeredHandler: AlertHandler | null = null;
const pendingQueue: AppAlertPayload[] = [];

export function registerAlertHandler(handler: AlertHandler | null) {
  registeredHandler = handler;
  if (handler && pendingQueue.length > 0) {
    const next = pendingQueue.shift();
    if (next) handler(next);
  }
}

export function inferAlertVariant(
  title: string,
  explicit?: AlertVariant,
): AlertVariant {
  if (explicit) return explicit;
  const lower = title.toLowerCase();
  if (
    lower.includes("error") ||
    lower.includes("no registrado") ||
    lower.includes("incorrect") ||
    lower.includes("inválid") ||
    lower.includes("denegado") ||
    lower.includes("no se pudo") ||
    lower.includes("no coinciden")
  ) {
    return "error";
  }
  if (
    lower.includes("atención") ||
    lower.includes("muy cort") ||
    lower.includes("incomplet") ||
    lower.includes("demasiados") ||
    lower.includes("requerid") ||
    lower.includes("no disponible") ||
    lower.includes("no configurada")
  ) {
    return "warning";
  }
  if (
    lower.includes("enviado") ||
    lower.includes("actualizada") ||
    lower.includes("éxito")
  ) {
    return "success";
  }
  return "info";
}

export function showAlert(
  title: string,
  message: string,
  variant?: AlertVariant,
) {
  if (Platform.OS !== "web") {
    Alert.alert(title, message);
    return;
  }

  const payload: AppAlertPayload = {
    title,
    message,
    variant: inferAlertVariant(title, variant),
  };

  if (registeredHandler) {
    registeredHandler(payload);
  } else {
    pendingQueue.push(payload);
  }
}
