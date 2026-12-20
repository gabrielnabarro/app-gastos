// src/components/MonthlyBarChart.tsx
import { LinearGradient } from "expo-linear-gradient";
import { Pressable, StyleSheet, Text, View } from "react-native";

export interface MonthlyBarDatum {
  key: string;
  label: string;
  value: number;
}

interface MonthlyBarChartProps {
  data: MonthlyBarDatum[];
  selectedKey: string;
  onSelect: (key: string) => void;
  /** Alto total del gráfico (barras + etiquetas de meses). */
  height?: number;
}

const AXIS_WIDTH = 44;
const MONTH_LABEL_HEIGHT = 28;
const VALUE_LABEL_SPACE = 30;
const GRID_STEPS = [1 / 3, 2 / 3, 1];

const money = (n: number) =>
  `$${n.toLocaleString("es-AR", { maximumFractionDigits: 0 })}`;

const compact = (n: number) => {
  if (n >= 1_000_000)
    return `$${(n / 1_000_000).toFixed(1).replace(".", ",")}M`;
  if (n >= 1000) return `$${Math.round(n / 1000)}k`;
  return `$${Math.round(n)}`;
};

const niceMax = (value: number) => {
  if (value <= 0) return 1000;
  const magnitude = 10 ** Math.floor(Math.log10(value));
  const normalized = value / magnitude;
  const nice =
    normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
  return nice * magnitude;
};

export default function MonthlyBarChart({
  data,
  selectedKey,
  onSelect,
  height = 220,
}: MonthlyBarChartProps) {
  const max = niceMax(Math.max(0, ...data.map((d) => d.value)) * 1.1);
  const areaHeight = height - MONTH_LABEL_HEIGHT - VALUE_LABEL_SPACE;

  return (
    <View style={[styles.row, { height }]}>
      <View style={styles.axis}>
        {GRID_STEPS.map((step) => (
          <Text
            key={step}
            style={[
              styles.tick,
              { bottom: MONTH_LABEL_HEIGHT + step * areaHeight - 7 },
            ]}
          >
            {compact(max * step)}
          </Text>
        ))}
      </View>

      <View style={styles.plot}>
        {GRID_STEPS.map((step) => (
          <View
            key={step}
            pointerEvents="none"
            style={[
              styles.gridLine,
              { bottom: MONTH_LABEL_HEIGHT + step * areaHeight },
            ]}
          />
        ))}
        <View
          pointerEvents="none"
          style={[styles.baseLine, { bottom: MONTH_LABEL_HEIGHT }]}
        />

        <View style={styles.columns}>
          {data.map((item) => {
            const selected = item.key === selectedKey;
            const barHeight =
              item.value > 0 ? Math.max((item.value / max) * areaHeight, 6) : 4;
            return (
              <Pressable
                key={item.key}
                style={styles.column}
                onPress={() => onSelect(item.key)}
                accessibilityRole="button"
                accessibilityState={{ selected }}
                accessibilityLabel={`${item.label}: ${money(item.value)}`}
              >
                {item.value > 0 ? (
                  selected ? (
                    <View style={styles.valuePill}>
                      <Text style={styles.valuePillText}>
                        {money(item.value)}
                      </Text>
                    </View>
                  ) : (
                    <Text style={styles.valueText}>{compact(item.value)}</Text>
                  )
                ) : null}

                {selected ? (
                  <LinearGradient
                    colors={["#60A5FA", "#2563EB"]}
                    style={[styles.bar, { height: barHeight }]}
                  />
                ) : (
                  <View
                    style={[
                      styles.bar,
                      styles.barIdle,
                      item.value === 0 && styles.barEmpty,
                      { height: barHeight },
                    ]}
                  />
                )}

                <View style={styles.monthLabelBox}>
                  <Text
                    style={[styles.monthLabel, selected && styles.monthLabelOn]}
                  >
                    {item.label}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: "row", width: "100%" },
  axis: { width: AXIS_WIDTH, position: "relative" },
  tick: {
    position: "absolute",
    right: 8,
    color: "#64748B",
    fontSize: 10,
    fontWeight: "500",
  },
  plot: { flex: 1, position: "relative" },
  gridLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "#273449",
  },
  baseLine: {
    position: "absolute",
    left: 0,
    right: 0,
    height: 1,
    backgroundColor: "#334155",
  },
  columns: { ...StyleSheet.absoluteFillObject, flexDirection: "row" },
  column: {
    flex: 1,
    height: "100%",
    alignItems: "center",
    justifyContent: "flex-end",
  },
  bar: {
    width: "60%",
    maxWidth: 40,
    borderTopLeftRadius: 12,
    borderTopRightRadius: 12,
    borderBottomLeftRadius: 4,
    borderBottomRightRadius: 4,
  },
  barIdle: { backgroundColor: "#3A4A63" },
  barEmpty: { backgroundColor: "#273449" },
  valuePill: {
    height: 22,
    paddingHorizontal: 8,
    borderRadius: 11,
    backgroundColor: "#2563EB",
    justifyContent: "center",
    marginBottom: 6,
  },
  valuePillText: { color: "#FFFFFF", fontSize: 11, fontWeight: "700" },
  valueText: {
    color: "#94A3B8",
    fontSize: 10,
    fontWeight: "600",
    marginBottom: 6,
  },
  monthLabelBox: {
    height: MONTH_LABEL_HEIGHT,
    justifyContent: "center",
    alignItems: "center",
  },
  monthLabel: { color: "#94A3B8", fontSize: 12, fontWeight: "500" },
  monthLabelOn: { color: "#F8FAFC", fontWeight: "700" },
});
