import { useEffect, useState } from "react";
import {
  KeyboardAvoidingView,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { ModalMaxWidth } from "../constants/theme";

export interface CategoryFormValue {
  id?: string;
  name: string;
  icon: string;
}

interface ModalCategoriaProps {
  visible: boolean;
  value: CategoryFormValue | null;
  onClose: () => void;
  onSave: (value: CategoryFormValue) => void;
}

export default function ModalCategoria({
  visible,
  value,
  onClose,
  onSave,
}: ModalCategoriaProps) {
  const [name, setName] = useState("");
  const [icon, setIcon] = useState("");

  useEffect(() => {
    if (visible) {
      setName(value?.name || "");
      setIcon(value?.icon || "");
    }
  }, [visible, value]);

  const guardar = () => {
    const cleanName = name.trim();
    if (!cleanName) return;
    onSave({ id: value?.id, name: cleanName, icon: icon.trim() });
  };

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.overlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableWithoutFeedback>
          <KeyboardAvoidingView
            behavior={Platform.OS === "ios" ? "padding" : undefined}
            style={styles.keyboardAvoiding}
          >
            <View style={styles.content}>
              <Text style={styles.title}>
                {value?.id ? "Editar categoría" : "Nueva categoría"}
              </Text>
              <TextInput
                style={styles.input}
                placeholder="Nombre"
                placeholderTextColor="#94A3B8"
                value={name}
                onChangeText={setName}
                returnKeyType="done"
                onSubmitEditing={guardar}
              />
              <TextInput
                style={styles.input}
                placeholder="Icono (ej. 🛒)"
                placeholderTextColor="#94A3B8"
                value={icon}
                onChangeText={setIcon}
                maxLength={3}
                returnKeyType="done"
                onSubmitEditing={guardar}
              />
              <View style={styles.buttons}>
                <TouchableOpacity
                  style={[styles.button, styles.cancel]}
                  onPress={onClose}
                >
                  <Text style={styles.cancelText}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.button, styles.save]}
                  onPress={guardar}
                >
                  <Text style={styles.saveText}>Guardar</Text>
                </TouchableOpacity>
              </View>
            </View>
          </KeyboardAvoidingView>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  keyboardAvoiding: { width: "100%", maxWidth: ModalMaxWidth },
  content: {
    backgroundColor: "#1E293B",
    borderRadius: 24,
    padding: 24,
  },
  title: {
    color: "#F8FAFC",
    fontSize: 22,
    fontWeight: "bold",
    textAlign: "center",
    marginBottom: 20,
  },
  input: {
    backgroundColor: "#0F172A",
    color: "#F8FAFC",
    padding: 16,
    borderRadius: 12,
    marginBottom: 12,
  },
  buttons: { flexDirection: "row", gap: 12, marginTop: 8 },
  button: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  cancel: { backgroundColor: "#334155" },
  save: { backgroundColor: "#3B82F6" },
  cancelText: { color: "#F8FAFC", fontWeight: "600" },
  saveText: { color: "#FFFFFF", fontWeight: "bold" },
});
