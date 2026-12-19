// src/components/AppAlertModal.tsx
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useRef, useState } from "react";
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from "react-native";
import { ModalMaxWidth } from "../constants/theme";
import {
  AlertVariant,
  AppAlertPayload,
  registerAlertHandler,
} from "../utils/alert";

const VARIANT_CONFIG: Record<
  AlertVariant,
  { icon: keyof typeof Ionicons.glyphMap; color: string; bg: string }
> = {
  error: {
    icon: "alert-circle-outline",
    color: "#EF4444",
    bg: "#EF444420",
  },
  warning: {
    icon: "warning-outline",
    color: "#F59E0B",
    bg: "#F59E0B20",
  },
  success: {
    icon: "checkmark-circle-outline",
    color: "#10B981",
    bg: "#10B98120",
  },
  info: {
    icon: "information-circle-outline",
    color: "#3B82F6",
    bg: "#3B82F620",
  },
};

export default function AppAlertModal() {
  const [current, setCurrent] = useState<AppAlertPayload | null>(null);
  const queueRef = useRef<AppAlertPayload[]>([]);

  useEffect(() => {
    if (Platform.OS !== "web") return;

    registerAlertHandler((payload) => {
      setCurrent((prev) => {
        if (prev) {
          queueRef.current.push(payload);
          return prev;
        }
        return payload;
      });
    });

    return () => {
      registerAlertHandler(null);
      queueRef.current = [];
    };
  }, []);

  if (Platform.OS !== "web" || !current) return null;

  const variant = current.variant ?? "info";
  const visual = VARIANT_CONFIG[variant];

  const handleClose = () => {
    const next = queueRef.current.shift() ?? null;
    setCurrent(next);
  };

  return (
    <Modal visible animationType="fade" transparent onRequestClose={handleClose}>
      <View style={styles.overlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={handleClose} />
        <View style={styles.content}>
          <View style={[styles.iconBadge, { backgroundColor: visual.bg }]}>
            <Ionicons name={visual.icon} size={30} color={visual.color} />
          </View>
          <Text style={styles.title}>{current.title}</Text>
          <Text style={styles.message}>{current.message}</Text>
          <TouchableOpacity style={styles.button} onPress={handleClose}>
            <Text style={styles.buttonText}>Aceptar</Text>
          </TouchableOpacity>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.72)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  content: {
    backgroundColor: "#1E293B",
    width: "100%",
    maxWidth: ModalMaxWidth,
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#334155",
  },
  iconBadge: {
    width: 56,
    height: 56,
    borderRadius: 28,
    justifyContent: "center",
    alignItems: "center",
    marginBottom: 16,
  },
  title: {
    fontSize: 20,
    fontWeight: "bold",
    color: "#F8FAFC",
    textAlign: "center",
    marginBottom: 10,
  },
  message: {
    fontSize: 15,
    color: "#94A3B8",
    textAlign: "center",
    lineHeight: 22,
    marginBottom: 24,
  },
  button: {
    width: "100%",
    backgroundColor: "#3B82F6",
    padding: 15,
    borderRadius: 12,
    alignItems: "center",
  },
  buttonText: {
    color: "#FFF",
    fontSize: 16,
    fontWeight: "bold",
  },
});
