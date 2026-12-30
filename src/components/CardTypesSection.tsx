// src/components/CardTypesSection.tsx
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
    Modal,
    Pressable,
    StyleSheet,
    Text,
    TextInput,
    TouchableOpacity,
    View,
} from "react-native";
import { ModalMaxWidth } from "../constants/theme";
import { CardType, useCardTypes } from "../hooks/useCardTypes";
import { showAlert } from "../hooks/useVoiceExpense";
import ModalConfirmarEliminacion from "./ModalConfirmarEliminacion";
import {
  disablePwaPushNotifications,
  enablePwaPushNotifications,
  getPwaPushSubscription,
} from "../utils/pwaPushSubscriptions";

export default function CardTypesSection() {
  const { items, available, add, rename, remove } = useCardTypes();
  const [formVisible, setFormVisible] = useState(false);
  const [editing, setEditing] = useState<CardType | null>(null);
  const [name, setName] = useState("");
  const [paymentDueDay, setPaymentDueDay] = useState("");
  const [saving, setSaving] = useState(false);
  const [toDelete, setToDelete] = useState<CardType | null>(null);
  const [pushEnabled, setPushEnabled] = useState(false);
  const [pushBusy, setPushBusy] = useState(false);

  useEffect(() => {
    getPwaPushSubscription()
      .then((subscription) => setPushEnabled(!!subscription))
      .catch(() => setPushEnabled(false));
  }, []);

  const togglePushNotifications = async () => {
    if (pushBusy) return;
    setPushBusy(true);
    try {
      if (pushEnabled) {
        await disablePwaPushNotifications();
        setPushEnabled(false);
      } else {
        await enablePwaPushNotifications();
        setPushEnabled(true);
        showAlert(
          "Recordatorios activados",
          "Recibirás avisos 1 día antes y el día del pago.",
        );
      }
    } catch (error: any) {
      showAlert("Notificaciones", error.message);
    } finally {
      setPushBusy(false);
    }
  };

  const abrirNuevo = () => {
    setEditing(null);
    setName("");
    setPaymentDueDay("");
    setFormVisible(true);
  };

  const abrirEditar = (item: CardType) => {
    setEditing(item);
    setName(item.name);
    setPaymentDueDay(
      item.payment_due_day ? String(item.payment_due_day) : "",
    );
    setFormVisible(true);
  };

  const guardar = async () => {
    if (saving) return;
    const dueDay = paymentDueDay.trim()
      ? Number.parseInt(paymentDueDay.trim(), 10)
      : null;
    if (dueDay !== null && (!Number.isInteger(dueDay) || dueDay < 1 || dueDay > 31)) {
      showAlert("Tipos de tarjeta", "El día de pago debe estar entre 1 y 31.");
      return;
    }
    setSaving(true);
    try {
      if (editing) await rename(editing.id, name, dueDay);
      else await add(name, dueDay);
      setFormVisible(false);
    } catch (error: any) {
      showAlert("Tipos de tarjeta", error.message);
    } finally {
      setSaving(false);
    }
  };

  const eliminar = async () => {
    if (!toDelete) return;
    try {
      await remove(toDelete.id);
    } catch (error: any) {
      showAlert("Tipos de tarjeta", error.message);
    } finally {
      setToDelete(null);
    }
  };

  return (
    <View style={styles.section}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text style={styles.title}>Tipos de tarjeta</Text>
          <Text style={styles.subtitle}>
            Se usan al cargar gastos y para los recordatorios de pago.
          </Text>
        </View>
        {available ? (
          <TouchableOpacity
            style={styles.addButton}
            onPress={abrirNuevo}
            accessibilityLabel="Nuevo tipo de tarjeta"
          >
            <Ionicons name="add" size={22} color="#FFFFFF" />
          </TouchableOpacity>
        ) : null}
      </View>

      <TouchableOpacity
        style={[
          styles.pushButton,
          pushEnabled && styles.pushButtonEnabled,
          pushBusy && styles.disabled,
        ]}
        onPress={togglePushNotifications}
        disabled={pushBusy}
        accessibilityRole="button"
        accessibilityLabel={
          pushEnabled
            ? "Desactivar recordatorios de pago"
            : "Activar recordatorios de pago"
        }
      >
        <Ionicons
          name={pushEnabled ? "notifications" : "notifications-outline"}
          size={18}
          color={pushEnabled ? "#2EE59D" : "#CBD5E1"}
        />
        <View style={styles.pushText}>
          <Text style={styles.pushTitle}>
            {pushEnabled
              ? "Recordatorios activos"
              : "Activar recordatorios de pago"}
          </Text>
          <Text style={styles.pushSubtitle}>
            Aviso 1 día antes y el día del vencimiento.
          </Text>
        </View>
      </TouchableOpacity>

      {!available ? (
        <Text style={styles.warning}>
          No se pudieron cargar los tipos de tarjeta. Falta correr la migración
          20261229 en Supabase.
        </Text>
      ) : (
        items.map((item) => (
          <View key={item.id} style={styles.row}>
            <Ionicons name="card-outline" size={20} color="#22D3EE" />
            <Text style={styles.rowName} numberOfLines={1}>
              {item.name}
            </Text>
            {item.payment_due_day ? (
              <Text style={styles.rowDueDay}>Día {item.payment_due_day}</Text>
            ) : null}
            <TouchableOpacity
              style={styles.iconButton}
              onPress={() => abrirEditar(item)}
              accessibilityLabel={`Editar ${item.name}`}
            >
              <Ionicons name="pencil" size={17} color="#0891B2" />
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.iconButton, styles.deleteButton]}
              onPress={() => setToDelete(item)}
              accessibilityLabel={`Eliminar ${item.name}`}
            >
              <Ionicons name="trash" size={17} color="#EF4444" />
            </TouchableOpacity>
          </View>
        ))
      )}

      <Modal
        visible={formVisible}
        transparent
        animationType="fade"
        onRequestClose={() => setFormVisible(false)}
      >
        <Pressable style={styles.overlay} onPress={() => setFormVisible(false)}>
          <Pressable style={styles.modal} onPress={() => {}}>
            <Text style={styles.modalTitle}>
              {editing ? "Editar tipo de tarjeta" : "Nuevo tipo de tarjeta"}
            </Text>
            {editing ? (
              <Text style={styles.modalHint}>
                Los gastos que ya usaban "{editing.name}" pasan a usar el nombre
                nuevo.
              </Text>
            ) : null}
            <TextInput
              style={styles.input}
              placeholder="Nombre (ej. Mastercard)"
              placeholderTextColor="#94A3B8"
              value={name}
              onChangeText={setName}
              autoFocus
              returnKeyType="done"
              onSubmitEditing={guardar}
            />
            <TextInput
              style={[styles.input, styles.dueDayInput]}
              placeholder="Día de pago (ej. 10)"
              placeholderTextColor="#94A3B8"
              value={paymentDueDay}
              onChangeText={(text) =>
                setPaymentDueDay(text.replace(/[^0-9]/g, "").slice(0, 2))
              }
              keyboardType="number-pad"
              maxLength={2}
              returnKeyType="done"
              onSubmitEditing={guardar}
            />
            <View style={styles.buttons}>
              <TouchableOpacity
                style={[styles.button, styles.cancel]}
                onPress={() => setFormVisible(false)}
              >
                <Text style={styles.cancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[
                  styles.button,
                  styles.save,
                  (!name.trim() || saving) && styles.disabled,
                ]}
                onPress={guardar}
                disabled={!name.trim() || saving}
              >
                <Text style={styles.saveText}>Guardar</Text>
              </TouchableOpacity>
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <ModalConfirmarEliminacion
        visible={!!toDelete}
        onClose={() => setToDelete(null)}
        onConfirm={eliminar}
        title="Eliminar tipo de tarjeta"
        message={`¿Eliminar "${toDelete?.name ?? ""}"? Los gastos que ya la usan se conservan y aparecen en "Otras tarjetas" del resumen.`}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  section: { marginBottom: 24 },
  header: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginBottom: 12,
  },
  title: { color: "#F8FAFC", fontSize: 20, fontWeight: "600" },
  subtitle: { color: "#94A3B8", fontSize: 13, marginTop: 2 },
  addButton: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: "#0891B2",
    alignItems: "center",
    justifyContent: "center",
  },
  warning: { color: "#FBBF24", fontSize: 14 },
  pushButton: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
    backgroundColor: "#111724",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#2A3445",
    padding: 14,
    marginBottom: 12,
  },
  pushButtonEnabled: {
    backgroundColor: "#14532D33",
    borderColor: "#2EE59D55",
  },
  pushText: { flex: 1, minWidth: 0 },
  pushTitle: { color: "#F8FAFC", fontSize: 14, fontWeight: "700" },
  pushSubtitle: { color: "#94A3B8", fontSize: 12, marginTop: 2 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#171E2B",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  rowName: {
    flex: 1,
    minWidth: 0,
    flexShrink: 1,
    color: "#F8FAFC",
    fontSize: 16,
    fontWeight: "600",
  },
  rowDueDay: { color: "#CBD5E1", fontSize: 13, fontWeight: "600" },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: "#111724",
    alignItems: "center",
    justifyContent: "center",
  },
  deleteButton: { backgroundColor: "#2A1620" },
  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modal: {
    width: "100%",
    maxWidth: ModalMaxWidth,
    backgroundColor: "#171E2B",
    borderRadius: 24,
    padding: 24,
  },
  modalTitle: {
    color: "#F8FAFC",
    fontSize: 20,
    fontWeight: "bold",
    marginBottom: 12,
  },
  modalHint: { color: "#94A3B8", fontSize: 13, marginBottom: 12 },
  input: {
    backgroundColor: "#111724",
    color: "#F8FAFC",
    height: 48,
    borderRadius: 12,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#2A3445",
  },
  dueDayInput: { marginTop: 10 },
  buttons: { flexDirection: "row", gap: 12, marginTop: 20 },
  button: {
    flex: 1,
    height: 48,
    borderRadius: 12,
    alignItems: "center",
    justifyContent: "center",
  },
  cancel: { backgroundColor: "#2A3445" },
  cancelText: { color: "#F8FAFC", fontWeight: "600" },
  save: { backgroundColor: "#0891B2" },
  saveText: { color: "#FFFFFF", fontWeight: "bold" },
  disabled: { opacity: 0.5 },
});
