// src/components/ModalDetalleTarjeta.tsx
import { Ionicons } from "@expo/vector-icons";
import { useEffect, useState } from "react";
import {
    Modal,
    Platform,
    Pressable,
    ScrollView,
    StyleSheet,
    Text,
    TouchableOpacity,
    useWindowDimensions,
    View,
} from "react-native";
import { ModalMaxWidth } from "../constants/theme";
import {
    addMonthsToKey,
    CreditEntryTx,
    getStatementEntries,
} from "../utils/creditCardStatements";
import { getMonthLabel } from "../utils/month";

interface ModalDetalleTarjetaProps {
  visible: boolean;
  onClose: () => void;
  brand: string;
  initialMonthKey: string;
  transactions: CreditEntryTx[];
  brandNames: string[];
  paymentDueDays?: Record<string, number>;
  isPaid: (brand: string, month: string) => boolean;
  onTogglePaid?: (brand: string, month: string, paid: boolean) => void;
}

const money = (n: number) =>
  `$${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;

const monthName = (key: string) => {
  const label = getMonthLabel(key);
  return label.charAt(0).toUpperCase() + label.slice(1);
};

const formatDate = (date: string) => {
  const [anio, mes, dia] = date.split("-");
  return `${dia}/${mes}/${anio}`;
};

export default function ModalDetalleTarjeta({
  visible,
  onClose,
  brand,
  initialMonthKey,
  transactions,
  brandNames,
  paymentDueDays = {},
  isPaid,
  onTogglePaid,
}: ModalDetalleTarjetaProps) {
  const { height } = useWindowDimensions();
  const [monthKey, setMonthKey] = useState(initialMonthKey);

  useEffect(() => {
    if (visible) setMonthKey(initialMonthKey);
  }, [visible, initialMonthKey]);

  if (!monthKey) return null;

  const entries = getStatementEntries(
    transactions,
    brand,
    monthKey,
    brandNames,
  );
  const total = entries.reduce((acc, entry) => acc + entry.amount, 0);
  const pago = isPaid(brand, monthKey);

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
          <View style={styles.titleRow}>
            <Text style={styles.title}>{brand}</Text>
            <TouchableOpacity
              onPress={onClose}
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
              hitSlop={{ top: 10, bottom: 10, left: 10, right: 10 }}
            >
              <Ionicons name="close" size={24} color="#94A3B8" />
            </TouchableOpacity>
          </View>

          <View style={styles.monthRow}>
            <TouchableOpacity
              style={styles.arrow}
              onPress={() => setMonthKey(addMonthsToKey(monthKey, -1))}
              accessibilityLabel="Mes anterior"
            >
              <Ionicons name="chevron-back" size={20} color="#F8FAFC" />
            </TouchableOpacity>
            <Text style={styles.monthLabel}>{monthName(monthKey)}</Text>
            <TouchableOpacity
              style={styles.arrow}
              onPress={() => setMonthKey(addMonthsToKey(monthKey, 1))}
              accessibilityLabel="Mes siguiente"
            >
              <Ionicons name="chevron-forward" size={20} color="#F8FAFC" />
            </TouchableOpacity>
          </View>

          {paymentDueDays[brand] ? (
            <Text style={styles.dueDate}>
              Fecha de pago: día {paymentDueDays[brand]} de cada mes
            </Text>
          ) : null}

          <View style={styles.totalRow}>
            <View style={styles.flex}>
              <Text style={styles.totalLabel}>Total a pagar</Text>
              <Text style={styles.totalValue}>{money(total)}</Text>
            </View>
            {onTogglePaid && entries.length > 0 ? (
              <TouchableOpacity
                style={[styles.paidBtn, pago && styles.paidBtnOn]}
                onPress={() => onTogglePaid(brand, monthKey, !pago)}
                accessibilityRole="checkbox"
                accessibilityState={{ checked: pago }}
              >
                <Ionicons
                  name={pago ? "checkmark-circle" : "ellipse-outline"}
                  size={18}
                  color={pago ? "#2EE59D" : "#CBD5E1"}
                />
                <Text style={[styles.paidText, pago && styles.paidTextOn]}>
                  {pago ? "Pago" : "Marcar pago"}
                </Text>
              </TouchableOpacity>
            ) : null}
          </View>

          <ScrollView
            style={styles.list}
            showsVerticalScrollIndicator={false}
            keyboardShouldPersistTaps="handled"
          >
            {entries.length === 0 ? (
              <Text style={styles.empty}>No hay pagos en este mes.</Text>
            ) : (
              entries.map((entry, index) => (
                <View key={`${entry.id}-${index}`} style={styles.entry}>
                  <View style={styles.flex}>
                    <Text style={styles.entryTitle} numberOfLines={1}>
                      {entry.description}
                    </Text>
                    <Text style={styles.entryMeta}>
                      Compra {formatDate(entry.date)}
                      {entry.installments > 1
                        ? ` · Cuota ${entry.installment} de ${entry.installments} (total ${money(entry.total)})`
                        : ""}
                    </Text>
                  </View>
                  <Text style={styles.entryAmount}>{money(entry.amount)}</Text>
                </View>
              ))
            )}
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
    backgroundColor: "#171E2B",
    borderRadius: 24,
    padding: 24,
  },
  titleRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  title: { color: "#F8FAFC", fontSize: 22, fontWeight: "bold" },
  monthRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#111724",
    borderRadius: 14,
    padding: 6,
  },
  arrow: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#171E2B",
    alignItems: "center",
    justifyContent: "center",
  },
  monthLabel: { color: "#F8FAFC", fontSize: 16, fontWeight: "700" },
  dueDate: { color: "#94A3B8", fontSize: 13, marginTop: 8, textAlign: "center" },
  totalRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    marginTop: 16,
    marginBottom: 8,
  },
  totalLabel: { color: "#94A3B8", fontSize: 13 },
  totalValue: { color: "#F8FAFC", fontSize: 26, fontWeight: "800" },
  paidBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    paddingVertical: 8,
    paddingHorizontal: 12,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#475569",
  },
  paidBtnOn: { backgroundColor: "#14532D55", borderColor: "#2EE59D" },
  paidText: { color: "#CBD5E1", fontSize: 13, fontWeight: "700" },
  paidTextOn: { color: "#2EE59D" },
  list: { marginTop: 4 },
  empty: { color: "#94A3B8", textAlign: "center", paddingVertical: 24 },
  entry: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: "#2A3445",
  },
  entryTitle: { color: "#F8FAFC", fontSize: 15, fontWeight: "600" },
  entryMeta: { color: "#94A3B8", fontSize: 12, marginTop: 2 },
  entryAmount: { color: "#F8FAFC", fontSize: 15, fontWeight: "700" },
});
