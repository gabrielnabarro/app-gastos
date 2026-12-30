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
import AmbientBackground from "../components/AmbientBackground";
import { ModalMaxWidth } from "../constants/theme";
import { showAlert } from "../utils/alert";
import {
  checkEmailExists,
  extractAuthError,
  extractAuthParams,
  getAuthRedirectUrl,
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
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [loadingSignup, setLoadingSignup] = useState(false);
  const [resending, setResending] = useState(false);

  const [resetModalVisible, setResetModalVisible] = useState(false);
  const [resetEmail, setResetEmail] = useState("");
  const [sendingReset, setSendingReset] = useState(false);

  const isBusy = loadingLogin || loadingGoogle || loadingSignup || resending;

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

  const cambiarModo = (nuevo: "login" | "signup") => {
    setMode(nuevo);
    setPassword("");
    setConfirmPassword("");
    setShowPassword(false);
  };

  // Crear cuenta con correo y contraseña (sin Google).
  const handleSignUp = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      showAlert(
        "Correo inválido",
        "Por favor ingresá un correo electrónico válido.",
        "warning",
      );
      return;
    }
    if (password.length < 6) {
      showAlert(
        "Contraseña muy corta",
        "La contraseña debe tener al menos 6 caracteres.",
        "warning",
      );
      return;
    }
    if (password !== confirmPassword) {
      showAlert(
        "Las contraseñas no coinciden",
        "Revisá que las dos contraseñas sean iguales.",
        "warning",
      );
      return;
    }

    setLoadingSignup(true);
    try {
      const { data, error } = await supabase.auth.signUp({
        email: trimmedEmail,
        password,
        options: { emailRedirectTo: getAuthRedirectUrl() },
      });
      if (error) throw error;

      // Supabase no devuelve error si el correo ya existe: responde con identities vacías.
      if (data.user && (data.user.identities?.length ?? 0) === 0) {
        const mapped = mapAuthError(
          { message: "User already registered" },
          "signup",
        );
        showAlert(mapped.title, mapped.message, "warning");
        return;
      }

      // Si el servidor no pide confirmar el correo, la sesión ya está activa.
      if (data.session) {
        router.replace("/(tabs)/gastos");
        return;
      }

      showAlert(
        "Revisá tu correo",
        "Te enviamos un enlace para confirmar tu cuenta. Revisá tu bandeja de entrada (y spam) y después iniciá sesión.",
        "success",
      );
      cambiarModo("login");
    } catch (error: any) {
      const mapped = mapAuthError(error, "signup");
      showAlert(mapped.title, mapped.message, "error");
    } finally {
      setLoadingSignup(false);
    }
  };

  const handleResendConfirmation = async () => {
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !isValidEmail(trimmedEmail)) {
      showAlert(
        "Correo inválido",
        'Escribí tu correo electrónico arriba y volvé a tocar "Reenviar".',
        "warning",
      );
      return;
    }
    setResending(true);
    try {
      const { error } = await supabase.auth.resend({
        type: "signup",
        email: trimmedEmail,
        options: { emailRedirectTo: getAuthRedirectUrl() },
      });
      if (error) throw error;
      showAlert(
        "Correo reenviado",
        "Si ese correo tiene una cuenta sin confirmar, te enviamos un nuevo enlace. Revisá también el spam.",
        "success",
      );
    } catch (error: any) {
      const mapped = mapAuthError(error, "signup");
      showAlert(mapped.title, mapped.message, "error");
    } finally {
      setResending(false);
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
        const authError = extractAuthError(result.url);
        if (authError) {
          const mapped = mapAuthError(
            { message: authError.description || authError.error },
            "google",
          );
          showAlert(mapped.title, mapped.message, "error");
          return;
        }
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
    <>
      <AmbientBackground enabled={Platform.OS === "web"} />
      <SafeAreaView
        style={[
          styles.container,
          Platform.OS === "web" && styles.ambientContainer,
        ]}
      >
        <View style={styles.formContainer}>
        <Text style={styles.title}>
          {mode === "login" ? "Iniciar Sesión" : "Crear cuenta"}
        </Text>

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
            returnKeyType={mode === "login" ? "go" : "next"}
            onSubmitEditing={mode === "login" ? handleLogin : undefined}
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

        {mode === "login" ? (
          <View style={styles.linksRow}>
            <TouchableOpacity
              onPress={handleResendConfirmation}
              disabled={isBusy}
              accessibilityRole="button"
            >
              <Text style={styles.forgotText}>
                {resending ? "Enviando…" : "Reenviar confirmación"}
              </Text>
            </TouchableOpacity>
            <TouchableOpacity
              onPress={openResetModal}
              disabled={isBusy}
              accessibilityRole="button"
            >
              <Text style={styles.forgotText}>¿Olvidaste tu contraseña?</Text>
            </TouchableOpacity>
          </View>
        ) : (
          <>
            <TextInput
              style={styles.input}
              placeholder="Repetir contraseña"
              placeholderTextColor="#94A3B8"
              secureTextEntry={!showPassword}
              autoComplete="password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              editable={!isBusy}
              returnKeyType="go"
              onSubmitEditing={handleSignUp}
            />
            <Text style={styles.hintText}>
              Mínimo 6 caracteres. Si el servidor lo pide, te vamos a enviar un
              correo para confirmar la cuenta.
            </Text>
          </>
        )}

        <TouchableOpacity
          style={[styles.button, isBusy && styles.buttonDisabled]}
          onPress={mode === "login" ? handleLogin : handleSignUp}
          disabled={isBusy}
        >
          {loadingLogin || loadingSignup ? (
            <ActivityIndicator color="#FFF" size="small" />
          ) : (
            <Text style={styles.buttonText}>
              {mode === "login" ? "Entrar" : "Crear cuenta"}
            </Text>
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

        <View style={styles.switchRow}>
          <Text style={styles.switchText}>
            {mode === "login" ? "¿No tenés cuenta?" : "¿Ya tenés cuenta?"}
          </Text>
          <TouchableOpacity
            onPress={() => cambiarModo(mode === "login" ? "signup" : "login")}
            disabled={isBusy}
            accessibilityRole="button"
          >
            <Text style={styles.switchLink}>
              {mode === "login" ? "Crear cuenta" : "Iniciar sesión"}
            </Text>
          </TouchableOpacity>
        </View>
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
    </>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: "#111724",
    justifyContent: "center",
    alignItems: "center",
  },
  ambientContainer: {
    backgroundColor: "transparent",
  },
  formContainer: {
    padding: 24,
    width: "100%",
    maxWidth: ModalMaxWidth,
    alignSelf: "center",
    zIndex: 2,
  },
  title: {
    fontSize: 32,
    fontWeight: "bold",
    color: "#F8FAFC",
    marginBottom: 32,
    textAlign: "center",
  },
  input: {
    backgroundColor: "#171E2B",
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
    backgroundColor: "#171E2B",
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
  linksRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 12,
    marginTop: -4,
    marginBottom: 20,
  },
  hintText: {
    color: "#94A3B8",
    fontSize: 13,
    marginTop: -4,
    marginBottom: 20,
  },
  switchRow: {
    flexDirection: "row",
    justifyContent: "center",
    alignItems: "center",
    gap: 6,
    marginTop: 24,
  },
  switchText: { color: "#94A3B8", fontSize: 14 },
  switchLink: { color: "#22D3EE", fontSize: 14, fontWeight: "700" },
  forgotBtn: {
    alignSelf: "flex-end",
    marginTop: -4,
    marginBottom: 20,
  },
  forgotText: {
    color: "#22D3EE",
    fontSize: 14,
    fontWeight: "500",
  },
  button: {
    backgroundColor: "#0891B2",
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
    backgroundColor: "#2A3445",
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
    backgroundColor: "#171E2B",
    borderWidth: 1,
    borderColor: "#2A3445",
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
    backgroundColor: "#171E2B",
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
    backgroundColor: "#111724",
    color: "#F8FAFC",
    padding: 16,
    borderRadius: 12,
    marginBottom: 20,
    fontSize: 16,
  },
  modalButtons: { flexDirection: "row", gap: 12 },
  modalBtn: { flex: 1, padding: 16, borderRadius: 12, alignItems: "center" },
  modalBtnCancel: { backgroundColor: "#2A3445" },
  modalBtnSend: { backgroundColor: "#0891B2" },
  modalBtnTextCancel: { color: "#F8FAFC", fontWeight: "600" },
  modalBtnTextSend: { color: "#FFF", fontWeight: "bold" },
});
