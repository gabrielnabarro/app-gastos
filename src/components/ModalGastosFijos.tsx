// src/components/ModalGastosFijos.tsx
import { useState } from "react";
import {
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from "react-native";
import { ModalMaxWidth } from "../constants/theme";

export interface FixedExpenseTemplate {
  id: string;
  description: string;
  categoryLabel: string;
}

interface CategoryOption {
  id: string;
  name: string;
  icon: string | null;
}

interface ModalGastosFijosProps {
  visible: boolean;
  onClose: () => void;
  items: FixedExpenseTemplate[];
  categorias: CategoryOption[];
  onAdd: (description: string, categoryId: string | null) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
  onAddSuggested: () => Promise<void>;
}

export default function ModalGastosFijos({
  visible,
  onClose,
  items,
  categorias,
  onAdd,
  onDelete,
  onAddSuggested,
}: ModalGastosFijosProps) {
  const { height } = useWindowDimensions();
  const [description, setDescription] = useState("");
  const [categoryId, setCategoryId] = useState("");
  const [saving, setSaving] = useState(false);

  const agregar = async () => {
    const texto = description.trim();
    if (!texto || saving) return;
    setSaving(true);
    try {
      await onAdd(texto, categoryId || null);
      setDescription("");
      setCategoryId("");
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <Pressable style={styles.overlay} onPress={onClose}>
        <Pressable
          style={[styles.content, { maxHeight: Math.round(height * 0.88) }]}
          onPress={() => {}}
        >
          <ScrollView
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.title}>Gastos fijos</Text>
            <Text style={styles.subtitle}>
              Quedan guardados con su categoría. Cada mes solo cargás el monto y
              el medio de pago.
            </Text>

            {items.length === 0 ? (
              <TouchableOpacity
                style={styles.suggestBtn}
                onPress={() => onAddSuggested()}
                accessibilityRole="button"
              >
                <Text style={styles.suggestText}>
                  Crear sugeridos (Alquiler, Expensas, Luz, Gas, Internet,
                  Telefonía)
                </Text>
              </TouchableOpacity>
            ) : (
              items.map((item) => (
                <View key={item.id} style={styles.row}>
                  <View style={styles.flex}>
                    <Text style={styles.rowTitle}>{item.description}</Text>
                    <Text style={styles.rowMeta}>{item.categoryLabel}</Text>
                  </View>
                  <TouchableOpacity
                    onPress={() => onDelete(item.id)}
                    style={styles.deleteBtn}
                    accessibilityRole="button"
                    accessibilityLabel={`Quitar ${item.description}`}
                  >
                    <Text style={styles.deleteText}>Quitar</Text>
                  </TouchableOpacity>
                </View>
              ))
            )}

            <Text style={styles.label}>Nuevo gasto fijo</Text>
            <TextInput
              style={styles.input}
              placeholder="Nombre (ej. Alquiler)"
              placeholderTextColor="#94A3B8"
              value={description}
              onChangeText={setDescription}
              returnKeyType="done"
              onSubmitEditing={agregar}
            />
            <View style={styles.chips}>
              {categorias.map((categoria) => {
                const activa = categoryId === categoria.id;
                return (
                  <TouchableOpacity
                    key={categoria.id}
                    style={[styles.chip, activa && styles.chipActive]}
                    onPress={() => setCategoryId(activa ? "" : categoria.id)}
                  >
                    <Text
                      style={[styles.chipText, activa && styles.chipTextActive]}
                    >
                      {categoria.icon ? `${categoria.icon} ` : ""}
                      {categoria.name}
                    </Text>
                  </TouchableOpacity>
                );
              })}
            </View>

            <View style={styles.buttons}>
              <TouchableOpacity
                style={[styles.btn, styles.btnCancel]}
                onPress={onClose}
              >
                <Text style={styles.btnCancelText}>Cerrar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.btn,
                  styles.btnSave,
                  (!description.trim() || saving) && styles.btnDisabled,
                ]}
                onPress={agregar}
                disabled={!description.trim() || saving}
              >
                <Text style={styles.btnSaveText}>Agregar</Text>
              </TouchableOpacity>
            </View>
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: Platform.OS === "web" ? "center" : "flex-end",
    alignItems: "center",
  },
  content: {
    width: "100%",
    maxWidth: ModalMaxWidth,
    backgroundColor: "#1E293B",
    borderRadius: 24,
    padding: 24,
  },
  title: { color: "#F8FAFC", fontSize: 22, fontWeight: "bold" },
  subtitle: { color: "#94A3B8", fontSize: 13, marginTop: 4, marginBottom: 16 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#334155",
  },
  rowTitle: { color: "#F8FAFC", fontSize: 15, fontWeight: "600" },
  rowMeta: { color: "#94A3B8", fontSize: 13, marginTop: 2 },
  deleteBtn: { paddingVertical: 6, paddingHorizontal: 10 },
  deleteText: { color: "#F87171", fontSize: 13, fontWeight: "600" },
  suggestBtn: {
    backgroundColor: "#1D3A6B",
    borderRadius: 12,
    padding: 14,
    marginBottom: 8,
  },
  suggestText: { color: "#BFD8FF", fontSize: 14, fontWeight: "600" },
  label: { color: "#94A3B8", fontSize: 14, marginTop: 16, marginBottom: 8 },
  input: {
    backgroundColor: "#0F172A",
    color: "#F8FAFC",
    height: 48,
    borderRadius: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#334155",
  },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 12 },
  chip: {
    backgroundColor: "#0F172A",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#334155",
  },
  chipActive: { backgroundColor: "#3B82F6", borderColor: "#3B82F6" },
  chipText: { color: "#94A3B8", fontSize: 14, fontWeight: "500" },
  chipTextActive: { color: "#FFF", fontWeight: "bold" },
  buttons: { flexDirection: "row", gap: 12, marginTop: 20 },
  btn: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  btnCancel: { backgroundColor: "#334155" },
  btnCancelText: { color: "#F8FAFC", fontWeight: "600" },
  btnSave: { backgroundColor: "#3B82F6" },
  btnSaveText: { color: "#FFFFFF", fontWeight: "bold" },
  btnDisabled: { opacity: 0.5 },
});
