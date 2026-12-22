// src/components/FixedExpensesCard.tsx
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";

export interface FixedExpenseItem {
  id: string;
  description: string;
  categoryLabel: string;
  /** Monto ya cargado este mes (si el gasto fijo ya se cargó). */
  loadedAmount: number | null;
}

interface FixedExpensesCardProps {
  items: FixedExpenseItem[];
  monthLabel: string;
  onLoad: (id: string) => void;
  onManage: () => void;
}

const money = (n: number) =>
  `$${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;

export default function FixedExpensesCard({
  items,
  monthLabel,
  onLoad,
  onManage,
}: FixedExpensesCardProps) {
  const pendientes = items.filter((item) => item.loadedAmount === null).length;
  const [abierto, setAbierto] = useState<boolean | null>(null);
  const expandido = abierto ?? pendientes > 0;

  if (items.length === 0) {
    return (
      <TouchableOpacity
        style={styles.emptyCard}
        onPress={onManage}
        accessibilityRole="button"
      >
        <Ionicons name="repeat-outline" size={22} color="#7FB0FF" />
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

  return (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.header}
        onPress={() => setAbierto(!expandido)}
        accessibilityRole="button"
        accessibilityState={{ expanded: expandido }}
      >
        <View style={styles.flex}>
          <Text style={styles.title}>Gastos fijos de {monthLabel}</Text>
          <Text style={styles.meta}>
            {pendientes === 0
              ? "Todos cargados"
              : `${pendientes} ${pendientes === 1 ? "pendiente" : "pendientes"} de ${items.length}`}
          </Text>
        </View>
        <Ionicons
          name={expandido ? "chevron-up" : "chevron-down"}
          size={20}
          color="#94A3B8"
        />
      </TouchableOpacity>

      {expandido ? (
        <View style={styles.body}>
          {items.map((item) => {
            const cargado = item.loadedAmount !== null;
            return (
              <View key={item.id} style={styles.row}>
                <View style={styles.flex}>
                  <Text style={styles.rowTitle} numberOfLines={1}>
                    {item.description}
                  </Text>
                  <Text style={styles.meta} numberOfLines={1}>
                    {item.categoryLabel}
                  </Text>
                </View>
                {cargado ? (
                  <View style={styles.doneBox}>
                    <Ionicons
                      name="checkmark-circle"
                      size={18}
                      color="#4ADE80"
                    />
                    <Text style={styles.doneText}>
                      {money(item.loadedAmount ?? 0)}
                    </Text>
                  </View>
                ) : (
                  <TouchableOpacity
                    style={styles.loadBtn}
                    onPress={() => onLoad(item.id)}
                    accessibilityRole="button"
                    accessibilityLabel={`Cargar ${item.description}`}
                  >
                    <Text style={styles.loadBtnText}>Cargar</Text>
                  </TouchableOpacity>
                )}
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
    backgroundColor: "#1E293B",
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#334155",
  },
  emptyCard: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#1E293B",
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#334155",
  },
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { color: "#F8FAFC", fontSize: 16, fontWeight: "700" },
  meta: { color: "#94A3B8", fontSize: 13, marginTop: 2 },
  body: { marginTop: 12 },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingVertical: 10,
    borderTopWidth: 1,
    borderTopColor: "#334155",
  },
  rowTitle: { color: "#F8FAFC", fontSize: 15, fontWeight: "600" },
  doneBox: { flexDirection: "row", alignItems: "center", gap: 6 },
  doneText: { color: "#4ADE80", fontSize: 14, fontWeight: "700" },
  loadBtn: {
    backgroundColor: "#3B82F6",
    borderRadius: 10,
    paddingVertical: 8,
    paddingHorizontal: 16,
  },
  loadBtnText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  manageBtn: {
    borderTopWidth: 1,
    borderTopColor: "#334155",
    paddingTop: 12,
    alignItems: "center",
  },
  manageText: { color: "#7FB0FF", fontSize: 14, fontWeight: "600" },
});
