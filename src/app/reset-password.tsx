// src/app/reset-password.tsx
import { router } from "expo-router";
import { useState } from "react";
import {
  ActivityIndicator,
  SafeAreaView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from "react-native";
import { supabase } from "../../supabase";
import { ModalMaxWidth } from "../constants/theme";
import { showAlert } from "../utils/alert";

export default function ResetPasswordScreen() {
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [saving, setSaving] = useState(false);

  const handleUpdatePassword = async () => {
    if (password.length < 6) {
      showAlert(
        "Contraseña muy corta",
        "La nueva contraseña debe tener al menos 6 caracteres.",
      );
      return;
    }

    if (password !== confirmPassword) {
      showAlert(
        "Las contraseñas no coinciden",
        "Asegurate de escribir exactamente la misma contraseña en ambos campos.",
      );
      return;
    }

    setSaving(true);
    try {
      const { error } = await supabase.auth.updateUser({ password });
      if (error) throw error;

      showAlert(
        "Contraseña actualizada",
        "Tu contraseña se cambió correctamente.",
      );
      router.replace("/(tabs)/gastos");
    } catch (error: any) {
      showAlert(
        "No se pudo actualizar",
        error?.message ||
          "El enlace puede haber expirado. Solicitá uno nuevo desde el inicio de sesión.",
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.formContainer}>
        <Text style={styles.title}>Nueva Contraseña</Text>
        <Text style={styles.subtitle}>
          Ingresá tu nueva contraseña para completar la recuperación de tu cuenta.
        </Text>

        <TextInput
          style={styles.input}
          placeholder="Nueva contraseña (mín. 6 caracteres)"
          placeholderTextColor="#94A3B8"
          secureTextEntry
          value={password}
          onChangeText={setPassword}
        />

        <TextInput
          style={styles.input}
          placeholder="Confirmar nueva contraseña"
          placeholderTextColor="#94A3B8"
          secureTextEntry
          value={confirmPassword}
          onChangeText={setConfirmPassword}
        />

        <TouchableOpacity
          style={[styles.button, saving && styles.buttonDisabled]}
          onPress={handleUpdatePassword}
          disabled={saving}
        >
          {saving ? (
            <ActivityIndicator color="#FFF" size="small" />
          ) : (
            <Text style={styles.buttonText}>Guardar contraseña</Text>
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.backLink}
          onPress={() => router.replace("/login")}
          disabled={saving}
        >
          <Text style={styles.backLinkText}>Volver al inicio de sesión</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#0F172A",
    justifyContent: "center",
    alignItems: "center",
  },
  formContainer: {
    padding: 24,
    width: "100%",
    maxWidth: ModalMaxWidth,
    alignSelf: "center",
  },
  title: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#F8FAFC",
    marginBottom: 12,
    textAlign: "center",
  },
  subtitle: {
    fontSize: 15,
    color: "#94A3B8",
    textAlign: "center",
    marginBottom: 28,
    lineHeight: 22,
  },
  input: {
    backgroundColor: "#1E293B",
    color: "#F8FAFC",
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
    fontSize: 16,
  },
  button: {
    backgroundColor: "#3B82F6",
    padding: 16,
    borderRadius: 16,
    alignItems: "center",
    marginTop: 8,
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: { color: "#FFF", fontSize: 16, fontWeight: "bold" },
  backLink: {
    marginTop: 20,
    alignItems: "center",
  },
  backLinkText: {
    color: "#94A3B8",
    fontSize: 14,
    fontWeight: "500",
  },
});
