import {
  Modal,
  StyleSheet,
  Text,
  TouchableOpacity,
  TouchableWithoutFeedback,
  View,
} from "react-native";
import { ModalMaxWidth } from "../constants/theme";
import { getPaymentMethodId, getPaymentMethodName } from "../constants/paymentMethods";
import { getMonthLabel } from "../utils/month";

export interface Transaction {
  id: string;
  description: string;
  amount: number;
  date: string;
  created_at: string;
  category_id: string | null;
  payment_method_id: string | null;
  payment_method?: string | null;
  installments?: number | null;
  card_brand?: string | null;
  payment_due_month?: string | null;
  is_paid?: boolean | null;
  fixed_expense_id?: string | null;
  categories: { name: string; icon: string };
}

interface ModalDetalleGastoProps {
  visible: boolean;
  onClose: () => void;
  onEdit: () => void;
  gasto: Transaction | null;
}

export default function ModalDetalleGasto({
  visible,
  onClose,
  onEdit,
  gasto,
}: ModalDetalleGastoProps) {
  if (!gasto) return null;

  return (
    <Modal
      visible={visible}
      animationType="fade"
      transparent
      onRequestClose={onClose}
    >
      <TouchableOpacity
        style={styles.modalOverlay}
        activeOpacity={1}
        onPress={onClose}
      >
        <TouchableWithoutFeedback>
          <View style={styles.modalContent}>
            <Text style={styles.modalTitle}>Detalle de Transacción</Text>
            <View style={styles.detailBox}>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Descripción:</Text>
                <Text style={styles.detailValue}>{gasto.description}</Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Monto:</Text>
                <Text
                  style={[
                    styles.detailValue,
                    { color: "#EF4444", fontWeight: "bold" },
                  ]}
                >
                  ${Number(gasto.amount).toLocaleString("es-AR")}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Fecha:</Text>
                <Text style={styles.detailValue}>
                  {new Date(`${gasto.date}T00:00:00`).toLocaleDateString(
                    "es-AR",
                    {
                      day: "2-digit",
                      month: "long",
                      year: "numeric",
                    },
                  )}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Horario:</Text>
                <Text style={styles.detailValue}>
                  {gasto.created_at
                    ? new Date(gasto.created_at).toLocaleTimeString("es-AR", {
                        hour: "2-digit",
                        minute: "2-digit",
                      })
                    : "No disponible"}
                </Text>
              </View>
              <View style={styles.detailRow}>
                <Text style={styles.detailLabel}>Categoría:</Text>
                <Text style={styles.detailValue}>
                  {gasto.categories?.icon ? `${gasto.categories.icon} ` : ""}
                  {gasto.categories?.name || "Desconocido"}
                </Text>
              </View>
              {getPaymentMethodId(gasto) ? (
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Medio de pago:</Text>
                  <Text style={styles.detailValue}>
                    {getPaymentMethodName(getPaymentMethodId(gasto))}
                  </Text>
                </View>
              ) : null}
              {gasto.card_brand ? (
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Tipo de tarjeta:</Text>
                  <Text style={styles.detailValue}>{gasto.card_brand}</Text>
                </View>
              ) : null}
              {gasto.payment_due_month ? (
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Mes de pago:</Text>
                  <Text style={styles.detailValue}>
                    {getMonthLabel(gasto.payment_due_month)}
                  </Text>
                </View>
              ) : null}
              {gasto.installments && gasto.installments > 1 ? (
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Cuotas:</Text>
                  <Text style={styles.detailValue}>
                    {gasto.installments}
                  </Text>
                </View>
              ) : null}
              {gasto.fixed_expense_id ? (
                <View style={styles.detailRow}>
                  <Text style={styles.detailLabel}>Gasto fijo:</Text>
                  <Text
                    style={[
                      styles.detailValue,
                      {
                        color: gasto.is_paid === false ? "#F87171" : "#4ADE80",
                      },
                    ]}
                  >
                    {gasto.is_paid === false ? "Pendiente de pago" : "Pagado"}
                  </Text>
                </View>
              ) : null}
            </View>

            <View style={styles.modalButtons}>
              <TouchableOpacity
                style={[styles.btn, styles.btnCancel]}
                onPress={onClose}
              >
                <Text style={styles.btnTextCancel}>Cerrar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                style={[styles.btn, styles.btnEdit]}
                onPress={onEdit}
              >
                <Text style={styles.btnTextEdit}>Editar gasto</Text>
              </TouchableOpacity>
            </View>
          </View>
        </TouchableWithoutFeedback>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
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
    marginBottom: 20,
    textAlign: "center",
  },
  detailBox: {
    backgroundColor: "#0F172A",
    borderRadius: 16,
    padding: 16,
    marginBottom: 24,
  },
  detailRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: "#1E293B",
  },
  detailLabel: { fontSize: 14, color: "#94A3B8", fontWeight: "500" },
  detailValue: {
    fontSize: 15,
    color: "#F8FAFC",
    fontWeight: "600",
    maxWidth: "65%",
    textAlign: "right",
  },
  modalButtons: { flexDirection: "row", gap: 12 },
  btn: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  btnCancel: { backgroundColor: "#334155" },
  btnEdit: { backgroundColor: "#3B82F6" },
  btnTextCancel: { color: "#F8FAFC", fontWeight: "600" },
  btnTextEdit: { color: "#FFF", fontWeight: "bold" },
});
