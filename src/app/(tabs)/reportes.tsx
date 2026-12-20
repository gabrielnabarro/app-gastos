// src/app/(tabs)/reportes.tsx
import { useCallback, useState } from "react";
import { useFocusEffect } from "@react-navigation/native";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { BarChart } from "react-native-gifted-charts";
import { supabase } from "../../../supabase";
import { DesktopMaxWidth, ModalMaxWidth } from "../../constants/theme";
import {
  getMonthKey,
  getMonthLabel,
} from "../../utils/month";

interface Transaction {
  id: string;
  description: string;
  amount: number;
  date: string;
  created_at: string; // <-- Agregamos este campo para extraer el horario
  category_id: string;
  card_brand: string | null;
  payment_due_month: string | null;
  categories: { name: string; icon: string };
}

interface Category {
  id: string;
  name: string;
  icon: string | null;
  user_id?: string | null;
  is_active?: boolean | null;
}

const MESES = [
  "Ene",
  "Feb",
  "Mar",
  "Abr",
  "May",
  "Jun",
  "Jul",
  "Ago",
  "Sep",
  "Oct",
  "Nov",
  "Dic",
];

const normalizeCategoryName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

const isCardCategory = (name: string) => {
  const normalized = normalizeCategoryName(name);
  return normalized === "tarjeta" || normalized === "tarjetas";
};

const deduplicateCategories = (
  categories: Category[],
  hiddenIds: string[],
  userId: string,
) => {
  const visible = categories.filter(
    (category) =>
      category.is_active !== false &&
      (!category.user_id || category.user_id === userId) &&
      !hiddenIds.includes(category.id),
  );

  const byName = new Map<string, Category>();
  visible.forEach((category) => {
    const key = normalizeCategoryName(category.name);
    const current = byName.get(key);
    if (
      !current ||
      (!!category.user_id && category.user_id === userId &&
        (!current.user_id || current.user_id !== userId))
    ) {
      byName.set(key, category);
    }
  });

  return Array.from(byName.values()).sort((a, b) =>
    a.name.localeCompare(b.name),
  );
};

export default function ReportesScreen() {
  const { width } = useWindowDimensions();
  const isDesktopLayout = Platform.OS === "web" && width >= 900;
  const [listaGastos, setListaGastos] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [mesSeleccionado, setMesSeleccionado] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoriaFiltroId, setCategoriaFiltroId] = useState("");
  const [categorias, setCategorias] = useState<Category[]>([]);
  const [showMonthPicker, setShowMonthPicker] = useState(false);

  // Estado unificado para nuestro Modal personalizado
  const [modalConfig, setModalConfig] = useState<{
    visible: boolean;
    tipo: "info" | "detalle";
    titulo?: string;
    mensaje?: string;
    gasto?: Transaction;
  }>({ visible: false, tipo: "info" });

  const cargarReportes = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const [transaccionesRes, categoriasRes, hiddenRes] = await Promise.all([
        supabase
          .from("transactions")
          .select("*, categories(name, icon)")
          .eq("user_id", user.id)
          .order("date", { ascending: false }),
        supabase.from("categories").select("*"),
        supabase
          .from("hidden_categories")
          .select("category_id")
          .eq("user_id", user.id),
      ]);

      if (transaccionesRes.error) throw transaccionesRes.error;
      if (categoriasRes.error) throw categoriasRes.error;
      setListaGastos(transaccionesRes.data || []);
      const hiddenIds =
        hiddenRes.error?.code === "PGRST205"
          ? []
          : (hiddenRes.data || []).map((item) => item.category_id);
      const visibleCategories = deduplicateCategories(
        categoriasRes.data || [],
        hiddenIds,
        user.id,
      );
      setCategorias(visibleCategories);
      setCategoriaFiltroId((currentId) =>
        visibleCategories.some((category) => category.id === currentId)
          ? currentId
          : "",
      );

      const hoy = new Date();
      const mesActualKey = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}`;
      setMesSeleccionado(mesActualKey);
    } catch (error: any) {
      console.log("Error", error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargarReportes();
    }, [cargarReportes]),
  );


  const agruparPorMes = () => {
    const [year, month] = mesSeleccionado
      ? mesSeleccionado.split("-").map(Number)
      : [new Date().getFullYear(), new Date().getMonth() + 1];

    const mesesOrdenados: string[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(year, month - 1 - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      mesesOrdenados.push(key);
    }

    const agrupado = Object.fromEntries(
      mesesOrdenados.map((key) => [key, 0]),
    ) as Record<string, number>;

    const gastosParaGrafico = categoriaFiltroId
      ? listaGastos.filter(
          (gasto) => gasto.category_id === categoriaFiltroId,
        )
      : listaGastos;

    gastosParaGrafico.forEach((gasto) => {
      const mesKey = gasto.date.slice(0, 7);
      if (agrupado[mesKey] !== undefined) {
        agrupado[mesKey] += Number(gasto.amount) || 0;
      }
    });

    return agrupado;
  };

  const agrupadoData = agruparPorMes();

  const barData = Object.keys(agrupadoData)
    .map((mesKey) => {
      const [, month] = mesKey.split("-");
      const value = agrupadoData[mesKey];
      const isSelected = mesSeleccionado === mesKey;

      return {
        mesKey,
        value,
        label: MESES[parseInt(month) - 1],
        frontColor: isSelected ? "#3B82F6" : "#334155",
        topLabelComponent: () => (
          <Text style={styles.barTopLabel}>
            {value >= 1000
              ? `$${Math.round(value / 1000)}k`
              : `$${value.toLocaleString("es-AR")}`}
          </Text>
        ),
        onPress: () => setMesSeleccionado(mesKey),
      };
    })
    .filter((bar) => bar.value > 0);

  const maxBarValue = barData.reduce(
    (max, bar) => Math.max(max, bar.value),
    0,
  );

  const getNiceMaxValue = (value: number) => {
    if (value <= 0) return 1000;
    const magnitude = 10 ** Math.floor(Math.log10(value));
    const normalized = value / magnitude;
    const niceNormalized =
      normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 5 ? 5 : 10;
    return niceNormalized * magnitude;
  };

  const chartMaxValue = getNiceMaxValue(maxBarValue * 1.1);

  const gastosDelMesSeleccionado = listaGastos.filter((gasto) =>
    gasto.date.startsWith(mesSeleccionado),
  );

  const gastosFiltrados = gastosDelMesSeleccionado.filter((gasto) => {
    if (categoriaFiltroId && gasto.category_id !== categoriaFiltroId) {
      return false;
    }
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    return (
      gasto.description.toLowerCase().includes(query) ||
      (gasto.categories?.name || "").toLowerCase().includes(query) ||
      String(gasto.amount).includes(query)
    );
  });

  const categoriaTarjetasSeleccionada =
    categorias.find(
      (categoria) =>
        categoria.id === categoriaFiltroId &&
        isCardCategory(categoria.name),
    ) !== undefined;

  const tarjetasPorMarca = categoriaTarjetasSeleccionada
    ? gastosFiltrados.reduce(
        (totales, gasto) => {
          const brand = gasto.card_brand || "Sin especificar";
          totales[brand] = (totales[brand] || 0) + Number(gasto.amount);
          return totales;
        },
        {} as Record<string, number>,
      )
    : {};

  const totalTarjetas = Object.values(tarjetasPorMarca).reduce(
    (total, amount) => total + amount,
    0,
  );

  const pagosPorMes = categoriaTarjetasSeleccionada
    ? gastosFiltrados.reduce(
        (totales, gasto) => {
          const month =
            gasto.payment_due_month ||
            (() => {
              const date = new Date(`${gasto.date}T00:00:00`);
              const nextMonth = new Date(
                date.getFullYear(),
                date.getMonth() + 1,
                1,
              );
              return `${nextMonth.getFullYear()}-${String(
                nextMonth.getMonth() + 1,
              ).padStart(2, "0")}`;
            })();
          totales[month] = (totales[month] || 0) + Number(gasto.amount);
          return totales;
        },
        {} as Record<string, number>,
      )
    : {};

  const totalMes = gastosFiltrados.reduce(
    (acc, curr) => acc + Number(curr.amount),
    0,
  );
  const promedio =
    gastosFiltrados.length > 0
      ? totalMes / gastosFiltrados.length
      : 0;

  const cambiarMes = (date: Date) => {
    setMesSeleccionado(getMonthKey(new Date(date.getFullYear(), date.getMonth(), 1)));
  };

  const desplazarMes = (offset: number) => {
    const [year, month] = mesSeleccionado.split("-").map(Number);
    cambiarMes(new Date(year, month - 1 + offset, 1));
  };

  // Funciones para abrir nuestro Modal oscuro en lugar del Alert nativo
  const abrirInfoTotal = () => {
    setModalConfig({
      visible: true,
      tipo: "info",
      titulo: "Total del Mes",
      mensaje:
        "Representa la suma absoluta de todos los gastos que has registrado en el mes actualmente seleccionado en el gráfico.",
    });
  };

  const abrirInfoPromedio = () => {
    setModalConfig({
      visible: true,
      tipo: "info",
      titulo: "Promedio x Gasto",
      mensaje:
        'Se calcula dividiendo el "Total del Mes" entre la cantidad de transacciones. Te ayuda a entender cuánto dinero gastas en promedio cada vez que realizas un pago.',
    });
  };

  const abrirDetalleGasto = (gasto: Transaction) => {
    setModalConfig({
      visible: true,
      tipo: "detalle",
      gasto: gasto,
    });
  };

  const renderGastoDetalle = ({ item }: { item: Transaction }) => {
    const catName = item.categories?.name || "Desconocido";
    const fechaSplit = item.date.split("-");
    const fechaLocal = new Date(
      Number(fechaSplit[0]),
      Number(fechaSplit[1]) - 1,
      Number(fechaSplit[2]),
    );
    const fechaFormat = fechaLocal.toLocaleDateString("es-AR", {
      day: "2-digit",
      month: "short",
    });

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => abrirDetalleGasto(item)}
      >
        <View style={styles.cardLeft}>
          <Text style={styles.cardIcon}>{item.categories?.icon || "📝"}</Text>
          <View>
            <Text style={styles.detailCardTitle}>{item.description}</Text>
            <Text style={styles.cardSubtitle}>
              {catName} • {fechaFormat}
            </Text>
          </View>
        </View>
        <Text style={styles.cardAmount}>
          ${Number(item.amount).toLocaleString("es-AR")}
        </Text>
      </TouchableOpacity>
    );
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.centerAll]}>
        <ActivityIndicator size="large" color="#3B82F6" />
      </View>
    );
  }

  return (
    <SafeAreaView style={styles.container}>
      <View style={isDesktopLayout ? styles.desktopPage : undefined}>
        <View
          style={[
            styles.headerBlock,
            isDesktopLayout && styles.desktopHeaderBlock,
          ]}
        >
          <View style={styles.headerRow}>
            <Text style={styles.headerTitle}>Reportes</Text>
          </View>

          <View style={styles.monthFilterCard}>
              <View style={styles.monthFilterRow}>
                <TouchableOpacity
                  style={styles.monthArrow}
                  onPress={() => desplazarMes(-1)}
                >
                  <Text style={styles.monthArrowText}>‹</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.monthSelector}
                  onPress={() => setShowMonthPicker(true)}
                >
                  <Text style={styles.monthSelectorText}>
                    {getMonthLabel(mesSeleccionado)}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={styles.monthArrow}
                  onPress={() => desplazarMes(1)}
                >
                  <Text style={styles.monthArrowText}>›</Text>
                </TouchableOpacity>
              </View>

              <TextInput
                style={styles.searchInput}
                placeholder="Buscar por descripción, categoría o monto"
                placeholderTextColor="#94A3B8"
                value={searchQuery}
                onChangeText={setSearchQuery}
              />

              <View style={styles.categoryTabsContainer}>
                <TouchableOpacity
                  style={[
                    styles.categoryTab,
                    !categoriaFiltroId && styles.categoryTabActive,
                  ]}
                  onPress={() => setCategoriaFiltroId("")}
                >
                  <Text
                    style={[
                      styles.categoryTabText,
                      !categoriaFiltroId && styles.categoryTabTextActive,
                    ]}
                  >
                    Todas
                  </Text>
                </TouchableOpacity>
                {categorias.map((categoria) => {
                  const activa = categoriaFiltroId === categoria.id;
                  return (
                    <TouchableOpacity
                      key={categoria.id}
                      style={[
                        styles.categoryTab,
                        activa && styles.categoryTabActive,
                      ]}
                      onPress={() =>
                        setCategoriaFiltroId(activa ? "" : categoria.id)
                      }
                    >
                      {categoria.icon ? (
                        <Text style={styles.categoryTabIcon}>
                          {categoria.icon}
                        </Text>
                      ) : null}
                      <Text
                        style={[
                          styles.categoryTabText,
                          activa && styles.categoryTabTextActive,
                        ]}
                      >
                        {categoria.name}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
          </View>
        </View>

        {categoriaTarjetasSeleccionada && (
          <View style={styles.cardSummary}>
            <View style={styles.cardSummaryHeader}>
              <Text style={styles.cardSummaryTitle}>Resumen de Tarjetas</Text>
              <Text style={styles.cardSummaryTotal}>
                ${totalTarjetas.toLocaleString("es-AR")}
              </Text>
            </View>
            {Object.entries(tarjetasPorMarca).map(([brand, amount]) => (
              <View key={brand} style={styles.cardSummaryRow}>
                <Text style={styles.cardSummaryLabel}>{brand}</Text>
                <Text style={styles.cardSummaryAmount}>
                  ${amount.toLocaleString("es-AR")}
                </Text>
              </View>
            ))}
            {Object.keys(pagosPorMes).length > 0 && (
              <View style={styles.cardDueList}>
                {Object.entries(pagosPorMes)
                  .sort(([a], [b]) => a.localeCompare(b))
                  .map(([month, amount]) => (
                    <Text key={month} style={styles.cardDueText}>
                      Pago {getMonthLabel(month)}: $
                      {amount.toLocaleString("es-AR")}
                    </Text>
                  ))}
              </View>
            )}
          </View>
        )}

        {isDesktopLayout ? (
          <View style={styles.desktopLayout}>
            <View style={styles.desktopLeft}>
              <Text style={styles.sectionTitle}>
                {searchQuery || categoriaFiltroId
                  ? `Resultados en ${getMonthLabel(mesSeleccionado)}`
                  : `Gastos de ${getMonthLabel(mesSeleccionado)}`}
              </Text>
              <FlatList
                data={gastosFiltrados}
                keyExtractor={(item) => item.id}
                showsVerticalScrollIndicator
                contentContainerStyle={styles.desktopListPadding}
                renderItem={renderGastoDetalle}
                ListEmptyComponent={
                  <Text style={styles.emptyText}>
                    {searchQuery || categoriaFiltroId
                      ? "No se encontraron gastos con estos filtros."
                      : "No registraste gastos este mes."}
                  </Text>
                }
              />
            </View>

            <View style={styles.desktopRight}>
              <View style={styles.chartCard}>
              <Text style={styles.cardTitle}>Últimos 6 Meses</Text>
              <Text style={styles.chartSubtitle}>
                Toca una barra para ver detalles
              </Text>
              <View style={styles.chartWrapper}>
                {barData.length > 0 ? (
                  <BarChart
                    data={barData}
                    maxValue={chartMaxValue}
                    barWidth={26}
                    spacing={18}
                    initialSpacing={10}
                    endSpacing={10}
                    roundedTop
                    hideRules
                    xAxisThickness={0}
                    yAxisThickness={0}
                    xAxisLabelTextStyle={{ color: "#94A3B8", fontSize: 11 }}
                    yAxisTextStyle={{ color: "#94A3B8", fontSize: 10 }}
                    noOfSections={4}
                    isAnimated
                  />
                ) : (
                  <Text style={styles.emptyChartText}>
                    No hay gastos en los últimos seis meses.
                  </Text>
                )}
              </View>
              </View>

              <View style={styles.statsRow}>
              <TouchableOpacity
                style={styles.statCard}
                onPress={abrirInfoTotal}
              >
                <View style={styles.statLabelRow}>
                  <Text style={styles.statLabel}>Total del Mes</Text>
                  <Text style={styles.infoIcon}>ⓘ</Text>
                </View>
                <Text style={styles.statValue}>
                  ${totalMes.toLocaleString("es-AR")}
                </Text>
              </TouchableOpacity>

              <TouchableOpacity
                style={styles.statCard}
                onPress={abrirInfoPromedio}
              >
                <View style={styles.statLabelRow}>
                  <Text style={styles.statLabel}>Promedio x Gasto</Text>
                  <Text style={styles.infoIcon}>ⓘ</Text>
                </View>
                <Text style={styles.statValue}>
                  ${Math.round(promedio).toLocaleString("es-AR")}
                </Text>
              </TouchableOpacity>
              </View>
            </View>
          </View>
        ) : (
          <FlatList
            data={gastosFiltrados}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollPadding}
            ListHeaderComponent={
              <>
                <View style={styles.chartCard}>
                  <Text style={styles.cardTitle}>Últimos 6 Meses</Text>
                  <Text style={styles.chartSubtitle}>
                    Toca una barra para ver detalles
                  </Text>
                  <View style={styles.chartWrapper}>
                    {barData.length > 0 ? (
                      <BarChart
                        data={barData}
                        maxValue={chartMaxValue}
                        barWidth={26}
                        spacing={18}
                        initialSpacing={10}
                        endSpacing={10}
                        roundedTop
                        hideRules
                        xAxisThickness={0}
                        yAxisThickness={0}
                        xAxisLabelTextStyle={{ color: "#94A3B8", fontSize: 11 }}
                        yAxisTextStyle={{ color: "#94A3B8", fontSize: 10 }}
                        noOfSections={4}
                        isAnimated
                      />
                    ) : (
                      <Text style={styles.emptyChartText}>
                        No hay gastos en los últimos seis meses.
                      </Text>
                    )}
                  </View>
                </View>
                <View style={styles.statsRow}>
                  <TouchableOpacity
                    style={styles.statCard}
                    onPress={abrirInfoTotal}
                  >
                    <View style={styles.statLabelRow}>
                      <Text style={styles.statLabel}>Total del Mes</Text>
                      <Text style={styles.infoIcon}>ⓘ</Text>
                    </View>
                    <Text style={styles.statValue}>
                      ${totalMes.toLocaleString("es-AR")}
                    </Text>
                  </TouchableOpacity>
                  <TouchableOpacity
                    style={styles.statCard}
                    onPress={abrirInfoPromedio}
                  >
                    <View style={styles.statLabelRow}>
                      <Text style={styles.statLabel}>Promedio x Gasto</Text>
                      <Text style={styles.infoIcon}>ⓘ</Text>
                    </View>
                    <Text style={styles.statValue}>
                      ${Math.round(promedio).toLocaleString("es-AR")}
                    </Text>
                  </TouchableOpacity>
                </View>
                <Text style={styles.sectionTitle}>
                  {searchQuery || categoriaFiltroId
                    ? `Resultados en ${getMonthLabel(mesSeleccionado)}`
                    : `Gastos de ${getMonthLabel(mesSeleccionado)}`}
                </Text>
              </>
            }
            renderItem={renderGastoDetalle}
            ListEmptyComponent={
              <Text style={styles.emptyText}>
                {searchQuery || categoriaFiltroId
                  ? "No se encontraron gastos con estos filtros."
                  : "No registraste gastos este mes."}
              </Text>
            }
          />
        )}
      </View>

      <Modal
        visible={showMonthPicker}
        animationType="fade"
        transparent
        onRequestClose={() => setShowMonthPicker(false)}
      >
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setShowMonthPicker(false)}
        >
          <TouchableWithoutFeedback>
            <View style={styles.monthPickerModal}>
              <View style={styles.monthPickerHeader}>
                <TouchableOpacity
                  style={styles.monthPickerArrow}
                  onPress={() => {
                    const [year, month] = mesSeleccionado.split("-").map(Number);
                    cambiarMes(new Date(year - 1, month - 1, 1));
                  }}
                >
                  <Text style={styles.monthArrowText}>‹</Text>
                </TouchableOpacity>
                <Text style={styles.monthPickerYear}>
                  {mesSeleccionado.split("-")[0]}
                </Text>
                <TouchableOpacity
                  style={styles.monthPickerArrow}
                  onPress={() => {
                    const [year, month] = mesSeleccionado.split("-").map(Number);
                    cambiarMes(new Date(year + 1, month - 1, 1));
                  }}
                >
                  <Text style={styles.monthArrowText}>›</Text>
                </TouchableOpacity>
              </View>
              <View style={styles.monthGrid}>
                {MESES.map((mes, index) => {
                  const [year, month] = mesSeleccionado.split("-").map(Number);
                  const seleccionado = month === index + 1;
                  return (
                    <TouchableOpacity
                      key={mes}
                      style={[
                        styles.monthGridItem,
                        seleccionado && styles.monthGridItemActive,
                      ]}
                      onPress={() => {
                        cambiarMes(new Date(year, index, 1));
                        setShowMonthPicker(false);
                      }}
                    >
                      <Text
                        style={[
                          styles.monthGridText,
                          seleccionado && styles.monthGridTextActive,
                        ]}
                      >
                        {mes}
                      </Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>

      {/* MODAL PERSONALIZADO OSCURO (Reemplaza a los Alerts) */}
      <Modal visible={modalConfig.visible} animationType="fade" transparent>
        <TouchableOpacity
          style={styles.modalOverlay}
          activeOpacity={1}
          onPress={() => setModalConfig({ ...modalConfig, visible: false })}
        >
          <TouchableWithoutFeedback>
            <View style={styles.modalContent}>
              {/* VISTA DE INFORMACIÓN (Estadísticas) */}
              {modalConfig.tipo === "info" && (
                <>
                  <Text style={styles.modalTitle}>{modalConfig.titulo}</Text>
                  <Text style={styles.modalText}>{modalConfig.mensaje}</Text>
                </>
              )}

              {/* VISTA DE DETALLE DE GASTO */}
              {modalConfig.tipo === "detalle" && modalConfig.gasto && (
                <>
                  <Text style={styles.modalTitle}>Detalle de Transacción</Text>

                  <View style={styles.detailBox}>
                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Descripción:</Text>
                      <Text style={styles.detailValue}>
                        {modalConfig.gasto.description}
                      </Text>
                    </View>

                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Monto:</Text>
                      <Text
                        style={[
                          styles.detailValue,
                          { color: "#EF4444", fontWeight: "bold" },
                        ]}
                      >
                        $
                        {Number(modalConfig.gasto.amount).toLocaleString(
                          "es-AR",
                        )}
                      </Text>
                    </View>

                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Fecha:</Text>
                      <Text style={styles.detailValue}>
                        {new Date(
                          modalConfig.gasto.date + "T00:00:00",
                        ).toLocaleDateString("es-AR", {
                          day: "2-digit",
                          month: "long",
                          year: "numeric",
                        })}
                      </Text>
                    </View>

                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Horario:</Text>
                      <Text style={styles.detailValue}>
                        {modalConfig.gasto.created_at
                          ? new Date(
                              modalConfig.gasto.created_at,
                            ).toLocaleTimeString("es-AR", {
                              hour: "2-digit",
                              minute: "2-digit",
                            })
                          : "No disponible"}
                      </Text>
                    </View>

                    <View style={styles.detailRow}>
                      <Text style={styles.detailLabel}>Categoría:</Text>
                      <Text style={styles.detailValue}>
                        {modalConfig.gasto.categories?.icon
                          ? `${modalConfig.gasto.categories.icon} `
                          : ""}
                        {modalConfig.gasto.categories?.name || "Desconocido"}
                      </Text>
                    </View>
                    {modalConfig.gasto.card_brand && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Tipo de tarjeta:</Text>
                        <Text style={styles.detailValue}>
                          {modalConfig.gasto.card_brand}
                        </Text>
                      </View>
                    )}
                    {modalConfig.gasto.payment_due_month && (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Mes de pago:</Text>
                        <Text style={styles.detailValue}>
                          {getMonthLabel(
                            modalConfig.gasto.payment_due_month,
                          )}
                        </Text>
                      </View>
                    )}
                  </View>
                </>
              )}

              <TouchableOpacity
                style={styles.btnCerrar}
                onPress={() =>
                  setModalConfig({ ...modalConfig, visible: false })
                }
              >
                <Text style={styles.btnCerrarText}>Aceptar</Text>
              </TouchableOpacity>
            </View>
          </TouchableWithoutFeedback>
        </TouchableOpacity>
      </Modal>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0F172A" },
  centerAll: { justifyContent: "center", alignItems: "center" },
  desktopPage: {
    flex: 1,
    width: "100%",
  },
  headerBlock: {
    width: "100%",
  },
  desktopHeaderBlock: {
    maxWidth: 1180,
    alignSelf: "center",
    paddingHorizontal: 24,
  },
  desktopLayout: {
    flex: 1,
    width: "100%",
    maxWidth: 1180,
    alignSelf: "center",
    flexDirection: "row",
    gap: 24,
    paddingHorizontal: 24,
  },
  desktopLeft: {
    flex: 1.25,
    minWidth: 420,
  },
  desktopRight: {
    flex: 0.75,
    minWidth: 300,
  },
  desktopListPadding: {
    paddingBottom: 40,
  },
  scrollPadding: {
    padding: 20,
    paddingBottom: 40,
    width: "100%",
    maxWidth: DesktopMaxWidth,
    alignSelf: "center",
  },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 24,
  },
  headerTitle: { fontSize: 28, fontWeight: "bold", color: "#F8FAFC" },
  monthFilterCard: {
    backgroundColor: "#1E293B",
    borderRadius: 16,
    padding: 12,
    marginBottom: 16,
  },
  monthFilterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  monthArrow: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#0F172A",
    justifyContent: "center",
    alignItems: "center",
  },
  monthArrowText: { color: "#F8FAFC", fontSize: 30, lineHeight: 32 },
  cardSummary: {
    backgroundColor: "#1E293B",
    borderRadius: 16,
    padding: 16,
    marginHorizontal: 24,
    marginBottom: 16,
  },
  cardSummaryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginBottom: 10,
  },
  cardSummaryTitle: {
    color: "#F8FAFC",
    fontSize: 16,
    fontWeight: "700",
  },
  cardSummaryTotal: {
    color: "#60A5FA",
    fontSize: 18,
    fontWeight: "800",
  },
  cardSummaryRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    paddingVertical: 5,
  },
  cardSummaryLabel: { color: "#CBD5E1", fontSize: 14 },
  cardSummaryAmount: {
    color: "#F8FAFC",
    fontSize: 14,
    fontWeight: "700",
  },
  cardDueList: {
    borderTopWidth: 1,
    borderTopColor: "#334155",
    marginTop: 8,
    paddingTop: 10,
  },
  cardDueText: {
    color: "#FBBF24",
    fontSize: 13,
    lineHeight: 20,
  },
  monthSelector: {
    flex: 1,
    height: 44,
    marginHorizontal: 8,
    borderRadius: 12,
    backgroundColor: "#0F172A",
    justifyContent: "center",
    alignItems: "center",
  },
  monthSelectorText: {
    color: "#F8FAFC",
    fontSize: 15,
    fontWeight: "600",
  },
  searchInput: {
    backgroundColor: "#0F172A",
    color: "#F8FAFC",
    height: 48,
    borderRadius: 12,
    paddingHorizontal: 14,
    marginTop: 12,
    borderWidth: 1,
    borderColor: "#334155",
  },
  categoryTabsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginTop: 12,
  },
  categoryTab: {
    height: 38,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#0F172A",
    borderRadius: 19,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#334155",
  },
  categoryTabActive: {
    backgroundColor: "#3B82F6",
    borderColor: "#3B82F6",
  },
  categoryTabIcon: { marginRight: 6, fontSize: 15 },
  categoryTabText: {
    color: "#94A3B8",
    fontSize: 14,
    fontWeight: "600",
  },
  categoryTabTextActive: { color: "#FFFFFF" },
  monthPickerModal: {
    width: "100%",
    maxWidth: ModalMaxWidth,
    backgroundColor: "#1E293B",
    borderRadius: 24,
    padding: 20,
  },
  monthPickerHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 16,
  },
  monthPickerArrow: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#0F172A",
    justifyContent: "center",
    alignItems: "center",
  },
  monthPickerYear: {
    color: "#F8FAFC",
    fontSize: 20,
    fontWeight: "bold",
  },
  monthGrid: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  monthGridItem: {
    width: "31%",
    minHeight: 52,
    borderRadius: 12,
    backgroundColor: "#0F172A",
    justifyContent: "center",
    alignItems: "center",
  },
  monthGridItemActive: { backgroundColor: "#3B82F6" },
  monthGridText: {
    color: "#94A3B8",
    fontSize: 15,
    fontWeight: "600",
  },
  monthGridTextActive: { color: "#FFFFFF" },
  chartCard: {
    backgroundColor: "#1E293B",
    borderRadius: 24,
    padding: 20,
    marginBottom: 16,
  },
  cardTitle: { fontSize: 18, fontWeight: "600", color: "#F8FAFC" },
  chartSubtitle: { fontSize: 12, color: "#94A3B8", marginBottom: 24 },
  chartWrapper: { alignItems: "center", marginLeft: -15 },
  emptyChartText: {
    color: "#94A3B8",
    fontSize: 13,
    textAlign: "center",
    minHeight: 180,
    textAlignVertical: "center",
  },
  barTopLabel: {
    color: "#94A3B8",
    fontSize: 9,
    fontWeight: "600",
  },
  statsRow: { flexDirection: "row", gap: 16, marginBottom: 24 },
  statCard: {
    flex: 1,
    backgroundColor: "#1E293B",
    padding: 16,
    borderRadius: 16,
  },
  statLabelRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 8,
  },
  statLabel: { fontSize: 13, color: "#94A3B8" },
  infoIcon: { fontSize: 12, color: "#3B82F6", fontWeight: "bold" },
  statValue: { fontSize: 18, fontWeight: "bold", color: "#F8FAFC" },
  sectionTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#F8FAFC",
    marginBottom: 16,
  },
  emptyText: { color: "#94A3B8", textAlign: "center", marginTop: 10 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#1E293B",
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
  },
  cardLeft: { flexDirection: "row", alignItems: "center" },
  cardIcon: { fontSize: 24, marginRight: 16 },
  detailCardTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#F8FAFC",
    marginBottom: 4,
  },
  cardSubtitle: { fontSize: 13, color: "#94A3B8" },
  cardAmount: { fontSize: 16, fontWeight: "bold", color: "#EF4444" },

  /* Estilos del Modal Personalizado */
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  modalContent: {
    backgroundColor: "#1E293B",
    borderRadius: 24,
    padding: 24,
    width: "100%",
    maxWidth: ModalMaxWidth,
  },
  modalTitle: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#F8FAFC",
    marginBottom: 16,
    textAlign: "center",
  },
  modalText: {
    fontSize: 15,
    color: "#94A3B8",
    lineHeight: 22,
    textAlign: "center",
    marginBottom: 24,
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
  btnCerrar: {
    backgroundColor: "#3B82F6",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },
  btnCerrarText: { color: "#FFF", fontWeight: "bold", fontSize: 16 },
});
