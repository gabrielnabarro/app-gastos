// src/components/CreditCardSummary.tsx
import { Ionicons } from "@expo/vector-icons";
import { useState } from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CREDIT_CARD_BRANDS } from "../constants/paymentMethods";
import { showAlert } from "../hooks/useVoiceExpense";
import {
  addMonthsToKey,
  CreditEntryTx,
  CreditStatements,
} from "../utils/creditCardStatements";
import { getMonthLabel } from "../utils/month";
import ModalDetalleTarjeta from "./ModalDetalleTarjeta";

interface CreditCardSummaryProps {
  statements: CreditStatements;
  /** Mes tomado como "actual" (YYYY-MM). */
  baseMonthKey: string;
  title?: string;
  /** Compras para poder ver la lista de pagos de cada mes. */
  transactions?: CreditEntryTx[];
  brandNames?: string[];
  paymentDueDays?: Record<string, number>;
  isPaid?: (brand: string, month: string) => boolean;
  /** Si es undefined (falta la migración) no se muestran los botones de pago. */
  onTogglePaid?: (brand: string, month: string, paid: boolean) => Promise<void>;
  initialExpanded?: boolean;
}

const BRAND_COLORS: Record<string, string> = {
  VISA: "#22D3EE",
  "American Express": "#2EE59D",
};
const EXTRA_COLORS = ["#F59E0B", "#EC4899", "#8B5CF6", "#06B6D4", "#F97316"];

const money = (n: number) =>
  `$${n.toLocaleString("es-AR", { maximumFractionDigits: 2 })}`;

const monthName = (key: string) => {
  const label = getMonthLabel(key);
  return label.charAt(0).toUpperCase() + label.slice(1);
};

export default function CreditCardSummary({
  statements,
  baseMonthKey,
  title = "Tarjetas de crédito",
  transactions = [],
  brandNames = CREDIT_CARD_BRANDS,
  paymentDueDays = {},
  isPaid = () => false,
  onTogglePaid,
  initialExpanded,
}: CreditCardSummaryProps) {
  const [abierto, setAbierto] = useState<boolean | null>(null);
  const [detalle, setDetalle] = useState<{
    brand: string;
    month: string;
  } | null>(null);

  if (!baseMonthKey) return null;
  const proximoKey = addMonthsToKey(baseMonthKey, 1);

  const conPago = statements.brands.filter((brand) => brand.pagaEsteMes > 0);
  const pendientes = conPago.filter(
    (brand) => !isPaid(brand.brand, baseMonthKey),
  ).length;
  const todoPago = conPago.length > 0 && pendientes === 0;
  const expandido = abierto ?? (initialExpanded ?? pendientes > 0);

  const resumen =
    conPago.length === 0
      ? `Nada para pagar en ${monthName(baseMonthKey)}`
      : `${monthName(baseMonthKey)}: ${money(statements.totalEsteMes)} · ${
          pendientes === 0
            ? "todo pago"
            : `${pendientes} ${pendientes === 1 ? "tarjeta por pagar" : "tarjetas por pagar"}`
        }`;

  const cambiarPago = async (brand: string, month: string, paid: boolean) => {
    if (!onTogglePaid) return;
    try {
      await onTogglePaid(brand, month, paid);
    } catch (error: any) {
      showAlert("No se pudo guardar el pago", error.message);
    }
  };

  return (
    <View style={styles.card}>
      <TouchableOpacity
        style={styles.header}
        onPress={() => setAbierto(!expandido)}
        accessibilityRole="button"
        accessibilityState={{ expanded: expandido }}
      >
        <View style={styles.flex}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.meta}>{resumen}</Text>
        </View>
        {todoPago ? (
          <Ionicons name="checkmark-circle" size={22} color="#2EE59D" />
        ) : null}
        <Ionicons
          name={expandido ? "chevron-up" : "chevron-down"}
          size={20}
          color="#94A3B8"
        />
      </TouchableOpacity>

      {expandido ? (
        <View style={styles.body}>
          <View style={styles.totalsRow}>
            <View style={[styles.totalBox, styles.totalNow]}>
              <Text style={styles.totalLabel}>
                Se paga en {monthName(baseMonthKey)}
              </Text>
              <Text style={styles.totalValue}>
                {money(statements.totalEsteMes)}
              </Text>
            </View>
            <View style={[styles.totalBox, styles.totalNext]}>
              <Text style={styles.totalLabel}>
                Se paga en {monthName(proximoKey)}
              </Text>
              <Text style={styles.totalValue}>
                {money(statements.totalProximoMes)}
              </Text>
            </View>
          </View>

          <View style={styles.brandsWrap}>
            {statements.brands.map((brand, index) => {
              const pago = isPaid(brand.brand, baseMonthKey);
              return (
                <View key={brand.brand} style={styles.brandCard}>
                  <View style={styles.brandHeader}>
                    <View
                      style={[
                        styles.brandDot,
                        {
                          backgroundColor:
                            BRAND_COLORS[brand.brand] ??
                            (brand.brand === "Otras tarjetas"
                              ? "#94A3B8"
                              : EXTRA_COLORS[index % EXTRA_COLORS.length]),
                        },
                      ]}
                    />
                    <Text style={[styles.brandName, styles.flex]}>
                      {brand.brand}
                    </Text>
                    {onTogglePaid && brand.pagaEsteMes > 0 ? (
                      <TouchableOpacity
                        style={[styles.paidBtn, pago && styles.paidBtnOn]}
                        onPress={() =>
                          cambiarPago(brand.brand, baseMonthKey, !pago)
                        }
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: pago }}
                        accessibilityLabel={`Pagué ${brand.brand} de ${monthName(baseMonthKey)}`}
                      >
                        {pago ? (
                          <Ionicons
                            name="checkmark-circle"
                            size={16}
                            color="#2EE59D"
                          />
                        ) : null}
                        <Text
                          style={[styles.paidText, pago && styles.paidTextOn]}
                        >
                          {pago ? "Pago" : "Ya pagué"}
                        </Text>
                      </TouchableOpacity>
                    ) : null}
                  </View>

                  {paymentDueDays[brand.brand] ? (
                    <Text style={styles.dueDate}>
                      Fecha de pago: día {paymentDueDays[brand.brand]} de cada mes
                    </Text>
                  ) : null}

                  <View style={styles.line}>
                    <Text style={styles.lineLabel}>
                      Se paga en {monthName(baseMonthKey)}
                    </Text>
                    <Text
                      style={[
                        styles.lineAmount,
                        pago && brand.pagaEsteMes > 0 && styles.amountPaid,
                      ]}
                    >
                      {money(brand.pagaEsteMes)}
                    </Text>
                  </View>

                  <View style={styles.separator} />

                  <TouchableOpacity
                    style={styles.line}
                    onPress={() =>
                      setDetalle({ brand: brand.brand, month: proximoKey })
                    }
                    accessibilityRole="button"
                    accessibilityLabel={`Ver pagos de ${brand.brand} en ${monthName(proximoKey)}`}
                  >
                    <Text style={styles.lineLabelStrong}>
                      En curso · se paga en {monthName(proximoKey)}
                    </Text>
                    <Text style={styles.lineAmountStrong}>
                      {money(brand.proximoMes)}
                    </Text>
                  </TouchableOpacity>
                  <View style={styles.line}>
                    <Text style={styles.subLabel}>Compras de este mes</Text>
                    <Text style={styles.subAmount}>
                      {money(brand.proximoComprasDelMes)}
                    </Text>
                  </View>
                  <View style={styles.line}>
                    <Text style={styles.subLabel}>
                      Cuotas de compras anteriores
                    </Text>
                    <Text style={styles.subAmount}>
                      {money(brand.proximoCuotasAnteriores)}
                    </Text>
                  </View>

                  {brand.posteriores.length > 0 ? (
                    <>
                      <View style={styles.separator} />
                      <Text style={styles.laterTitle}>Meses posteriores</Text>
                      {brand.posteriores.map((item) => (
                        <TouchableOpacity
                          key={item.month}
                          style={styles.line}
                          onPress={() =>
                            setDetalle({
                              brand: brand.brand,
                              month: item.month,
                            })
                          }
                          accessibilityRole="button"
                          accessibilityLabel={`Ver pagos de ${brand.brand} en ${monthName(item.month)}`}
                        >
                          <Text style={styles.subLabel}>
                            {monthName(item.month)}
                          </Text>
                          <Text style={styles.subAmount}>
                            {money(item.amount)}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </>
                  ) : null}

                  <TouchableOpacity
                    style={styles.detailBtn}
                    onPress={() =>
                      setDetalle({ brand: brand.brand, month: baseMonthKey })
                    }
                    accessibilityRole="button"
                  >
                    <Ionicons name="list-outline" size={16} color="#22D3EE" />
                    <Text style={styles.detailText}>Ver lista de pagos</Text>
                  </TouchableOpacity>
                </View>
              );
            })}
          </View>
        </View>
      ) : null}

      <ModalDetalleTarjeta
        visible={!!detalle}
        onClose={() => setDetalle(null)}
        brand={detalle?.brand ?? ""}
        initialMonthKey={detalle?.month ?? baseMonthKey}
        transactions={transactions}
        brandNames={brandNames}
        paymentDueDays={paymentDueDays}
        isPaid={isPaid}
        onTogglePaid={onTogglePaid ? cambiarPago : undefined}
      />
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
  header: { flexDirection: "row", alignItems: "center", gap: 12 },
  title: { color: "#F8FAFC", fontSize: 18, fontWeight: "700" },
  meta: { color: "#94A3B8", fontSize: 13, marginTop: 2 },
  body: { marginTop: 14 },
  totalsRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  totalBox: { flex: 1, minWidth: 150, borderRadius: 14, padding: 12 },
  totalNow: {
    backgroundColor: "#7F1D1D33",
    borderWidth: 1,
    borderColor: "#EF444455",
  },
  totalNext: {
    backgroundColor: "#0F3D4966",
    borderWidth: 1,
    borderColor: "#0891B255",
  },
  totalLabel: { color: "#CBD5E1", fontSize: 12, fontWeight: "600" },
  totalValue: {
    color: "#F8FAFC",
    fontSize: 20,
    fontWeight: "800",
    marginTop: 4,
  },
  brandsWrap: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 12,
    marginTop: 12,
  },
  brandCard: {
    flex: 1,
    minWidth: 240,
    backgroundColor: "#111724",
    borderRadius: 14,
    padding: 14,
  },
  brandHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    marginBottom: 10,
  },
  brandDot: { width: 10, height: 10, borderRadius: 5 },
  brandName: { color: "#F8FAFC", fontSize: 16, fontWeight: "700" },
  dueDate: { color: "#94A3B8", fontSize: 12, marginBottom: 8 },
  paidBtn: {
    flexDirection: "row",
    alignItems: "center",
    gap: 4,
    paddingVertical: 5,
    paddingHorizontal: 10,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#475569",
  },
  paidBtnOn: { backgroundColor: "#14532D55", borderColor: "#2EE59D" },
  paidText: { color: "#CBD5E1", fontSize: 12, fontWeight: "700" },
  paidTextOn: { color: "#2EE59D" },
  line: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    paddingVertical: 3,
  },
  lineLabel: { color: "#CBD5E1", fontSize: 14, flex: 1 },
  lineAmount: { color: "#F8FAFC", fontSize: 15, fontWeight: "700" },
  amountPaid: { color: "#2EE59D", textDecorationLine: "line-through" },
  lineLabelStrong: {
    color: "#A5F3FC",
    fontSize: 14,
    fontWeight: "600",
    flex: 1,
  },
  lineAmountStrong: { color: "#A5F3FC", fontSize: 15, fontWeight: "700" },
  subLabel: { color: "#94A3B8", fontSize: 13, flex: 1, paddingLeft: 10 },
  subAmount: { color: "#94A3B8", fontSize: 13 },
  separator: { height: 1, backgroundColor: "#2A3445", marginVertical: 8 },
  laterTitle: {
    color: "#CBD5E1",
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 2,
  },
  detailBtn: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    marginTop: 10,
    paddingTop: 10,
    borderTopWidth: 1,
    borderTopColor: "#2A3445",
  },
  detailText: { color: "#22D3EE", fontSize: 13, fontWeight: "600" },
});
