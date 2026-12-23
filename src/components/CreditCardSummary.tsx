// src/components/CreditCardSummary.tsx
import { StyleSheet, Text, View } from "react-native";
import {
  addMonthsToKey,
  CreditStatements,
} from "../utils/creditCardStatements";
import { getMonthLabel } from "../utils/month";

interface CreditCardSummaryProps {
  statements: CreditStatements;
  /** Mes tomado como "actual" (YYYY-MM). */
  baseMonthKey: string;
  title?: string;
}

const BRAND_COLORS: Record<string, string> = {
  VISA: "#60A5FA",
  "American Express": "#34D399",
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
}: CreditCardSummaryProps) {
  if (!baseMonthKey) return null;
  const proximoKey = addMonthsToKey(baseMonthKey, 1);

  return (
    <View style={styles.card}>
      <Text style={styles.title}>{title}</Text>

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
        {statements.brands.map((brand, index) => (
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
              <Text style={styles.brandName}>{brand.brand}</Text>
            </View>

            <View style={styles.line}>
              <Text style={styles.lineLabel}>
                Se paga en {monthName(baseMonthKey)}
              </Text>
              <Text style={styles.lineAmount}>{money(brand.pagaEsteMes)}</Text>
            </View>

            <View style={styles.separator} />

            <View style={styles.line}>
              <Text style={styles.lineLabelStrong}>
                En curso · se paga en {monthName(proximoKey)}
              </Text>
              <Text style={styles.lineAmountStrong}>
                {money(brand.proximoMes)}
              </Text>
            </View>
            <View style={styles.line}>
              <Text style={styles.subLabel}>Compras de este mes</Text>
              <Text style={styles.subAmount}>
                {money(brand.proximoComprasDelMes)}
              </Text>
            </View>
            <View style={styles.line}>
              <Text style={styles.subLabel}>Cuotas de compras anteriores</Text>
              <Text style={styles.subAmount}>
                {money(brand.proximoCuotasAnteriores)}
              </Text>
            </View>

            {brand.posteriores.length > 0 ? (
              <>
                <View style={styles.separator} />
                <Text style={styles.laterTitle}>Meses posteriores</Text>
                {brand.posteriores.map((item) => (
                  <View key={item.month} style={styles.line}>
                    <Text style={styles.subLabel}>{monthName(item.month)}</Text>
                    <Text style={styles.subAmount}>{money(item.amount)}</Text>
                  </View>
                ))}
              </>
            ) : null}
          </View>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: "#1E293B",
    borderRadius: 20,
    padding: 16,
    marginBottom: 20,
    borderWidth: 1,
    borderColor: "#334155",
  },
  title: {
    color: "#F8FAFC",
    fontSize: 18,
    fontWeight: "700",
    marginBottom: 12,
  },
  totalsRow: { flexDirection: "row", flexWrap: "wrap", gap: 10 },
  totalBox: {
    flex: 1,
    minWidth: 150,
    borderRadius: 14,
    padding: 12,
  },
  totalNow: {
    backgroundColor: "#7F1D1D33",
    borderWidth: 1,
    borderColor: "#EF444455",
  },
  totalNext: {
    backgroundColor: "#1D3A6B66",
    borderWidth: 1,
    borderColor: "#3B82F655",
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
    backgroundColor: "#0F172A",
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
  line: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    gap: 8,
    paddingVertical: 3,
  },
  lineLabel: { color: "#CBD5E1", fontSize: 14, flex: 1 },
  lineAmount: { color: "#F8FAFC", fontSize: 15, fontWeight: "700" },
  lineLabelStrong: {
    color: "#BFD8FF",
    fontSize: 14,
    fontWeight: "600",
    flex: 1,
  },
  lineAmountStrong: { color: "#BFD8FF", fontSize: 15, fontWeight: "700" },
  subLabel: { color: "#94A3B8", fontSize: 13, flex: 1, paddingLeft: 10 },
  subAmount: { color: "#94A3B8", fontSize: 13 },
  separator: { height: 1, backgroundColor: "#334155", marginVertical: 8 },
  laterTitle: {
    color: "#CBD5E1",
    fontSize: 13,
    fontWeight: "600",
    marginBottom: 2,
  },
});
