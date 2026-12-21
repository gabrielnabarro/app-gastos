// src/app/login.tsx
import { Ionicons } from "@expo/vector-icons";
import * as Linking from "expo-linking";
import { router } from "expo-router";
import * as WebBrowser from "expo-web-browser";
import { useState } from "react";
import {
  ActivityIndicator,
  Modal,
  Platform,
  Pressable,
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
import {
  checkEmailExists,
  extractAuthParams,
  isValidEmail,
  mapAuthError,
} from "../utils/auth";

if (Platform.OS !== "web") {
  WebBrowser.maybeCompleteAuthSession();
}

export default function LoginScreen() {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loadingLogin, setLoadingLogin] = useState(false);
  const [loadingGoogle, setLoadingGoogle] = useState(false);

  const [resetModalVisible, setResetModalVisible] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [sendingReset, setSendingReset] = useState(false);

  const isBusy = loadingLogin || loadingGoogle;

  const handleLogin = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      showAlert(
        "Correo inválido",
        "Por favor ingresá un correo electrónico válido.",
        "warning",
      );
      return;
    }

    if (!password) {
      showAlert(
        "Contraseña requerida",
        "Por favor ingresá tu contraseña.",
        "warning",
      );
      return;
    }

    setLoadingLogin(true);
    try {
      const { error } = await supabase.auth.signInWithPassword({
        email: trimmedEmail,
        password,
      });

      if (!error) {
        router.replace("/(tabs)/gastos");
        return;
      }

      if (error.message?.toLowerCase().includes("invalid login credentials")) {
        const { exists } = await checkEmailExists(trimmedEmail);
        if (exists === false) {
          showAlert(
            "Correo no registrado",
            "No existe ninguna cuenta registrada con ese correo electrónico.",
            "error",
          );
          return;
        }
        if (exists === true) {
          showAlert(
            "Contraseña incorrecta",
            "La contraseña ingresada es incorrecta.",
            "error",
          );
          return;
        }
      }

      const mapped = mapAuthError(error, "login");
      showAlert(mapped.title, mapped.message, "error");
    } catch (error: any) {
      const mapped = mapAuthError(error, "login");
      showAlert(mapped.title, mapped.message, "error");
    } finally {
      setLoadingLogin(false);
    }
  };

  const handleGoogleLogin = async () => {
    setLoadingGoogle(true);
    try {
      if (Platform.OS === "web") {
        const redirectTo =
          typeof window !== "undefined" ? window.location.origin : undefined;

        const { error } = await supabase.auth.signInWithOAuth({
          provider: "google",
          options: { redirectTo },
        });
        if (error) throw error;
        return;
      }

      const redirectTo = Linking.createURL("/");
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo,
          skipBrowserRedirect: true,
        },
      });
      if (error) throw error;
      if (!data?.url) {
        throw new Error("No se recibió la URL de autenticación de Google.");
      }

      const result = await WebBrowser.openAuthSessionAsync(
        data.url,
        redirectTo,
      );
      if (result.type === "success" && result.url) {
        const { accessToken, refreshToken, code } = extractAuthParams(
          result.url,
        );
        if (accessToken && refreshToken) {
          const { error: sessionError } = await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
          if (sessionError) throw sessionError;
        } else if (code) {
          const { error: codeError } =
            await supabase.auth.exchangeCodeForSession(code);
          if (codeError) throw codeError;
        }
      }
    } catch (error: any) {
      const mapped = mapAuthError(error, "google");
      showAlert(mapped.title, mapped.message, "error");
    } finally {
      setLoadingGoogle(false);
    }
  };

  const openResetModal = () => {
    setResetEmail(email.trim());
    setResetModalVisible(true);
  };

  const handleSendPasswordReset = async () => {
    const trimmedEmail = resetEmail.trim();
    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      showAlert(
        "Correo inválido",
        "Por favor ingresá un correo electrónico válido.",
        "warning",
      );
      return;
    }

    setSendingReset(true);
    try {
      // Validamos antes de invocar resetPasswordForEmail porque Supabase responde 200 aunque no exista
      const { exists } = await checkEmailExists(trimmedEmail);

      if (exists === false) {
        showAlert(
          "Correo no registrado",
          "El mail no está registrado.",
          "error",
        );
        return;
      }

      if (exists === null) {
        showAlert(
          "No se pudo verificar el correo",
          "No pudimos validar si el mail está registrado en este momento. Revisá que esté bien escrito o intentá nuevamente más tarde.",
          "warning",
        );
        return;
      }

      const redirectTo =
        Platform.OS === "web" && typeof window !== "undefined"
          ? `${window.location.origin}/reset-password`
          : Linking.createURL("/reset-password");

      const { error } = await supabase.auth.resetPasswordForEmail(
        trimmedEmail,
        { redirectTo },
      );
      if (error) throw error;

      setResetModalVisible(false);
      showAlert(
        "Correo enviado",
        "Revisá tu bandeja de entrada (y spam). Te enviamos un enlace para restablecer tu contraseña.",
        "success",
      );
    } catch (error: any) {
      const mapped = mapAuthError(error, "recovery");
      showAlert(mapped.title, mapped.message, "error");
    } finally {
      setSendingReset(false);
    }
  };

  return (
    <SafeAreaView style={styles.container}>
      <View style={styles.formContainer}>
        <Text style={styles.title}>Iniciar Sesión</Text>

        <TextInput
          style={styles.input}
          placeholder="Correo electrónico"
          placeholderTextColor="#94A3B8"
          autoCapitalize="none"
          keyboardType="email-address"
          autoComplete="email"
          value={email}
          onChangeText={setEmail}
          editable={!isBusy}
        />

        <View style={styles.passwordContainer}>
          <TextInput
            style={styles.passwordInput}
            placeholder="Contraseña"
            placeholderTextColor="#94A3B8"
            secureTextEntry={!showPassword}
            autoComplete="password"
            value={password}
            onChangeText={setPassword}
            editable={!isBusy}
            returnKeyType="go"
            onSubmitEditing={handleLogin}
          />
          <TouchableOpacity
            style={styles.passwordToggle}
            onPress={() => setShowPassword((visible) => !visible)}
            disabled={isBusy}
            accessibilityRole="button"
            accessibilityLabel={
              showPassword ? "Ocultar contraseña" : "Mostrar contraseña"
            }
          >
            <Ionicons
              name={showPassword ? "eye-off-outline" : "eye-outline"}
              size={22}
              color="#94A3B8"
            />
          </TouchableOpacity>
        </View>

        <TouchableOpacity
          style={styles.forgotBtn}
          onPress={openResetModal}
          disabled={isBusy}
        >
          <Text style={styles.forgotText}>¿Olvidaste tu contraseña?</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.button, isBusy && styles.buttonDisabled]}
          onPress={handleLogin}
          disabled={isBusy}
        >
          {loadingLogin ? (
            <ActivityIndicator color="#FFF" size="small" />
          ) : (
            <Text style={styles.buttonText}>Entrar</Text>
          )}
        </TouchableOpacity>

        <View style={styles.dividerRow}>
          <View style={styles.dividerLine} />
          <Text style={styles.dividerText}>o</Text>
          <View style={styles.dividerLine} />
        </View>

        <TouchableOpacity
          style={[styles.googleButton, isBusy && styles.buttonDisabled]}
          onPress={handleGoogleLogin}
          disabled={isBusy}
        >
          {loadingGoogle ? (
            <ActivityIndicator color="#F8FAFC" size="small" />
          ) : (
            <>
              <Ionicons name="logo-google" size={20} color="#F8FAFC" />
              <Text style={styles.googleButtonText}>Continuar con Google</Text>
            </>
          )}
        </TouchableOpacity>
      </View>

      <Modal
        visible={resetModalVisible}
        animationType="fade"
        transparent
        onRequestClose={() => setResetModalVisible(false)}
      >
        <View style={styles.modalOverlay}>
          <Pressable
            style={StyleSheet.absoluteFill}
            onPress={() => {
              if (!sendingReset) setResetModalVisible(false);
            }}
          />
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Recuperar Contraseña</Text>
            <Text style={styles.modalSubtitle}>
              Ingresá tu correo electrónico y te enviaremos un enlace para crear
              una nueva contraseña.
            </Text>

            <TextInput
              style={styles.modalInput}
              placeholder="Correo electrónico"
              placeholderTextColor="#94A3B8"
              autoCapitalize="none"
              keyboardType="email-address"
              autoComplete="email"
              value={resetEmail}
              onChangeText={setResetEmail}
              editable={!sendingReset}
              returnKeyType="send"
              onSubmitEditing={handleSendPasswordReset}
            />

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.modalBtn, styles.modalBtnCancel]}
                onPress={() => setResetModalVisible(false)}
                disabled={sendingReset}
              >
                <Text style={styles.modalBtnTextCancel}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.modalBtn,
                  styles.modalBtnSend,
                  sendingReset && styles.buttonDisabled,
                ]}
                onPress={handleSendPasswordReset}
                disabled={sendingReset}
              >
                {sendingReset ? (
                  <ActivityIndicator color="#FFF" size="small" />
                ) : (
                  <Text style={styles.modalBtnTextSend}>Enviar enlace</Text>
                )}
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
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
    fontSize: 32,
    fontWeight: "bold",
    color: "#F8FAFC",
    marginBottom: 32,
    textAlign: "center",
  },
  input: {
    backgroundColor: "#1E293B",
    color: "#F8FAFC",
    padding: 16,
    borderRadius: 16,
    marginBottom: 16,
    fontSize: 16,
  },
  passwordContainer: {
    position: "relative",
    marginBottom: 16,
  },
  passwordInput: {
    backgroundColor: "#1E293B",
    color: "#F8FAFC",
    paddingVertical: 16,
    paddingLeft: 16,
    paddingRight: 52,
    borderRadius: 16,
    fontSize: 16,
  },
  passwordToggle: {
    position: "absolute",
    right: 8,
    top: 8,
    width: 40,
    height: 40,
    alignItems: "center",
    justifyContent: "center",
  },
  forgotBtn: {
    alignSelf: "flex-end",
    marginTop: -4,
    marginBottom: 20,
  },
  forgotText: {
    color: "#60A5FA",
    fontSize: 14,
    fontWeight: "500",
  },
  button: {
    backgroundColor: "#3B82F6",
    padding: 16,
    borderRadius: 16,
    alignItems: "center",
  },
  buttonDisabled: {
    opacity: 0.7,
  },
  buttonText: { color: "#FFF", fontSize: 16, fontWeight: "bold" },
  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginVertical: 20,
    gap: 12,
  },
  dividerLine: {
    flex: 1,
    height: 1,
    backgroundColor: "#334155",
  },
  dividerText: {
    color: "#94A3B8",
    fontSize: 14,
  },
  googleButton: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 10,
    backgroundColor: "#1E293B",
    borderWidth: 1,
    borderColor: "#334155",
    padding: 16,
    borderRadius: 16,
  },
  googleButtonText: {
    color: "#F8FAFC",
    fontSize: 16,
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    backgroundColor: "#1E293B",
    width: "100%",
    maxWidth: ModalMaxWidth,
    borderRadius: 24,
    padding: 24,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#F8FAFC",
    marginBottom: 10,
    textAlign: "center",
  },
  modalSubtitle: {
    fontSize: 14,
    color: "#94A3B8",
    textAlign: "center",
    lineHeight: 20,
    marginBottom: 20,
  },
  modalInput: {
    backgroundColor: "#0F172A",
    color: "#F8FAFC",
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    fontSize: 16,
  },
  modalButtons: { flexDirection: "row", gap: 12 },
  modalBtn: { flex: 1, padding: 16, borderRadius: 12, alignItems: "center" },
  modalBtnCancel: { backgroundColor: "#334155" },
  modalBtnSend: { backgroundColor: "#3B82F6" },
  modalBtnTextCancel: { color: "#F8FAFC", fontWeight: "600" },
  modalBtnTextSend: { color: "#FFF", fontWeight: "bold" },
});
