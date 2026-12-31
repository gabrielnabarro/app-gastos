import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export interface FixedExpenseItem {
  id: string;
  description: string;
  categoryLabel: string;
  loadedAmount: number | null;
  transactionId: string | null;
  paid: boolean;
}

export interface FixedMonthOption {
  key: string;
  label: string;
}

interface FixedExpensesCardProps {
  items: FixedExpenseItem[];
  months: FixedMonthOption[];
  selectedMonthKey: string;
  onSelectMonth: (key: string) => void;
  onLoad: (id: string) => void;
  onOpenDetail: (transactionId: string) => void;
  onTogglePaid: (transactionId: string, paid: boolean) => void;
  onManage: () => void;
  onDelete: (id: string, description: string) => void;
  initialExpanded?: boolean;
}

const money = (n: number) =>
  `$${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;

export default function FixedExpensesCard({
  items,
  months,
  selectedMonthKey,
  onSelectMonth,
  onLoad,
  onOpenDetail,
  onTogglePaid,
  onManage,
  onDelete,
  initialExpanded,
}: FixedExpensesCardProps) {
  const sinCargar = items.filter((item) => item.loadedAmount === null).length;
  const porPagar = items.filter(
    (item) => item.loadedAmount !== null && !item.paid,
  ).length;
  const [abierto, setAbierto] = useState<boolean | null>(null);
  const expandido = abierto ?? (initialExpanded ?? sinCargar + porPagar > 0);

  if (items.length === 0) {
    return (
      <TouchableOpacity
        style={styles.emptyCard}
        onPress={onManage}
        accessibilityRole="button"
      >
        <Ionicons name="repeat-outline" size={22} color="#22D3EE" />
        <View style={styles.flex}>
          <Text style={styles.title}>Gastos fijos</Text>
          <Text style={styles.meta}>
            Configurá alquiler, expensas y servicios para cargarlos cada mes.
          </Text>
        </View>
        <Ionicons name="chevron-forward" size={20} color="#94A3B8" />
      </TouchableOpacity>
    );
  }

  const resumen =
    sinCargar + porPagar === 0
      ? "Todo cargado y pago"
      : [
          sinCargar > 0 ? `${sinCargar} sin cargar` : null,
          porPagar > 0 ? `${porPagar} por pagar` : null,
        ]
          .filter(Boolean)
          .join(" · ");

  return (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.header}
        onPress={() => setAbierto(!expandido)}
        accessibilityRole="button"
        accessibilityState={{ expanded: expandido }}
      >
        <View style={styles.flex}>
          <Text style={styles.title}>Gastos fijos</Text>
          <Text style={styles.meta}>{resumen}</Text>
        </View>
        <Ionicons
          name={expandido ? "chevron-up" : "chevron-down"}
          size={20}
          color="#94A3B8"
        />
      </TouchableOpacity>

      {expandido ? (
        <View style={styles.body}>
          <View style={styles.monthsRow}>
            {months.map((month) => {
              const activo = month.key === selectedMonthKey;
              return (
                <TouchableOpacity
                  key={month.key}
                  style={[styles.monthChip, activo && styles.monthChipActive]}
                  onPress={() => onSelectMonth(month.key)}
                  accessibilityRole="button"
                  accessibilityState={{ selected: activo }}
                >
                  <Text
                    style={[
                      styles.monthChipText,
                      activo && styles.monthChipTextActive,
                    ]}
                  >
                    {month.label}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>

          {items.map((item) => {
            const cargado = item.loadedAmount !== null;
            return (
              <View key={item.id} style={styles.row}>
                <TouchableOpacity
                  style={styles.flex}
                  onPress={() =>
                    item.transactionId
                      ? onOpenDetail(item.transactionId)
                      : undefined
                  }
                  disabled={!item.transactionId}
                  accessibilityRole="button"
                  accessibilityLabel={
                    item.transactionId
                      ? `Ver detalle de ${item.description}`
                      : undefined
                  }
                >
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {item.description}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {item.categoryLabel}
                  </Text>
                </TouchableOpacity>
                {cargado ? (
                  <View style={styles.loadedBox}>
                    <TouchableOpacity
                      onPress={() =>
                        item.transactionId
                          ? onOpenDetail(item.transactionId)
                          : undefined
                      }
                      accessibilityRole="button"
                      accessibilityLabel={`Editar monto de ${item.description}`}
                    >
                      <Text style={styles.amountText}>
                        {money(item.loadedAmount ?? 0)}
                      </Text>
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.paidBtn}
                      onPress={() =>
                        item.transactionId
                          ? onTogglePaid(item.transactionId, !item.paid)
                          : undefined
                      }
                      accessibilityRole="checkbox"
                      accessibilityState={{ checked: item.paid }}
                      accessibilityLabel={`Pagado: ${item.description}`}
                    >
                      <Ionicons
                        name={item.paid ? "checkbox" : "square-outline"}
                        size={24}
                        color={item.paid ? "#2EE59D" : "#94A3B8"}
                      />
                      <Text
                        style={[
                          styles.paidText,
                          item.paid && styles.paidTextOn,
                        ]}
                      >
                        {item.paid ? "Pago" : "Pagar"}
                      </Text>
                    </TouchableOpacity>
                  </View>
                ) : (
                  <View style={styles.actions}>
                    <TouchableOpacity
                      style={styles.loadBtn}
                      onPress={() => onLoad(item.id)}
                      accessibilityRole="button"
                      accessibilityLabel={`Cargar ${item.description}`}
                    >
                      <Text style={styles.loadBtnText}>Cargar</Text>
                    </TouchableOpacity>
                  </View>
                )}
                <TouchableOpacity
                  style={styles.deleteBtn}
                  onPress={() => onDelete(item.id, item.description)}
                  accessibilityRole="button"
                  accessibilityLabel={`Eliminar gasto fijo ${item.description}`}
                >
                  <Ionicons name="trash-outline" size={19} color="#F87171" />
                </TouchableOpacity>
              </View>
            );
          })}
          <TouchableOpacity
            style={styles.manageBtn}
            onPress={onManage}
            accessibilityRole="button"
          >
            <Text style={styles.manageText}>Administrar gastos fijos</Text>
          </TouchableOpacity>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  card: {
    backgroundColor: "#171E2B",
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#2A3445",
  },
  emptyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#171E2B",
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#2A3445",
  },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { color: "#F8FAFC", fontSize: 16, fontWeight: "700" },
  meta: { color: "#94A3B8", fontSize: 13, marginTop: 2 },
  body: { marginTop: 12 },
  monthsRow: { flexDirection: "row", gap: 8, marginBottom: 8 },
  monthChip: {
    paddingVertical: 8,
    paddingHorizontal: 14,
    borderRadius: 18,
    backgroundColor: "#111724",
    borderWidth: 1,
    borderColor: "#2A3445",
  },
  monthChipActive: { backgroundColor: "#0F3D49", borderColor: "#0891B2" },
  monthChipText: { color: "#94A3B8", fontSize: 13, fontWeight: "600" },
  monthChipTextActive: { color: "#A5F3FC" },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#2A3445",
  },
  rowTitle: { color: "#F8FAFC", fontSize: 15, fontWeight: "600" },
  loadedBox: { flexDirection: "row", alignItems: "center", gap: 12 },
  amountText: { color: "#F8FAFC", fontSize: 14, fontWeight: "700" },
  paidBtn: { flexDirection: "row", alignItems: "center", gap: 6 },
  paidText: { color: "#94A3B8", fontSize: 13, fontWeight: "600" },
  paidTextOn: { color: "#2EE59D" },
  loadBtn: {
    backgroundColor: "#0891B2",
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  loadBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  actions: { flexDirection: "row", alignItems: "center" },
  deleteBtn: {
    width: 36,
    height: 36,
    borderRadius: 10,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#F8717112",
  },
  manageBtn: {
    borderTopWidth: 1,
    borderTopColor: "#2A3445",
    paddingTop: 12,
    alignItems: "center",
  },
  manageText: { color: "#22D3EE", fontSize: 14, fontWeight: "600" },
});