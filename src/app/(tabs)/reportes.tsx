// src/app/(tabs)/reportes.tsx
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Modal,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  TouchableWithoutFeedback,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../../../supabase";
import CategoryFilter, { CategoryChips } from "../../components/CategoryFilter";
import CreditCardSummary from "../../components/CreditCardSummary";
import MonthlyBarChart from "../../components/MonthlyBarChart";
import {
  CREDIT_METHOD_ID,
  getPaymentMethodId,
  getPaymentMethodName,
  PAYMENT_METHODS,
} from "../../constants/paymentMethods";
import {
  DesktopMaxWidth,
  ModalMaxWidth,
  WideContentMaxWidth,
} from "../../constants/theme";
import { useCardPayments } from "../../hooks/useCardPayments";
import { useCardTypes } from "../../hooks/useCardTypes";
import {
  addMonthsToKey,
  buildCreditStatements,
  getFirstDueMonth,
  getInstallmentCount,
} from "../../utils/creditCardStatements";
import { showAlert } from "../../hooks/useVoiceExpense";
import { buildGastosWorkbook, guardarXlsx } from "../../utils/exportGastos";
import { getPaymentStatus } from "../../utils/paymentStatus";
import { matchesSearch } from "../../utils/expenseSearch";
import { getMonthKey, getMonthLabel } from "../../utils/month";

interface Transaction {
  id: string;
  description: string;
  amount: number;
  date: string;
  created_at: string; // <-- Agregamos este campo para extraer el horario
  category_id: string;
  payment_method?: string | null;
  installments?: number | null;
  card_brand: string | null;
  payment_due_month: string | null;
  fixed_expense_id?: string | null;
  is_paid?: boolean | null;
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
      (!!category.user_id &&
        category.user_id === userId &&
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
  const { names: tiposTarjeta } = useCardTypes();
  const {
    isPaid: resumenPago,
    setPaid: marcarResumenPago,
    available: pagosDisponibles,
  } = useCardPayments();
  const { width } = useWindowDimensions();
  const isDesktopLayout = Platform.OS === "web" && width >= 900;
  const [listaGastos, setListaGastos] = useState<Transaction[]>([]);
  const [loading, setLoading] = useState(true);
  const [mesSeleccionado, setMesSeleccionado] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState("");
  const [categoriasFiltroIds, setCategoriasFiltroIds] = useState<string[]>([]);
  const [mediosFiltroIds, setMediosFiltroIds] = useState<string[]>([]);
  const [tarjetasFiltro, setTarjetasFiltro] = useState<string[]>([]);
  const [exportando, setExportando] = useState(false);
  const [estadoPagoFiltro, setEstadoPagoFiltro] = useState<
    "todos" | "pagos" | "pendientes"
  >("todos");
  const [filtrosMovilAbiertos, setFiltrosMovilAbiertos] = useState(true);
  // El subfiltro de tipo de tarjeta solo aplica si se filtra por Tarjeta Crédito.
  const tarjetasActivas = mediosFiltroIds.includes(CREDIT_METHOD_ID)
    ? tarjetasFiltro
    : [];
  // Estado de pago: en tarjeta de crédito depende del resumen del mes en que vence cada cuota.
  const coincideEstadoPago = (gasto: Transaction) => {
    if (estadoPagoFiltro === "todos") return true;
    const estado = getPaymentStatus(gasto, resumenPago, tiposTarjeta).state;
    return estadoPagoFiltro === "pagos" ? estado === "paid" : estado !== "paid";
  };
  const excluyePorTarjeta = (gasto: Transaction) =>
    tarjetasActivas.length > 0 &&
    getPaymentMethodId(gasto) === CREDIT_METHOD_ID &&
    !tarjetasActivas.includes(gasto.card_brand ?? "");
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
          .order("date", { ascending: false })
          .order("created_at", { ascending: false }),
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
      setCategoriasFiltroIds((currentIds) =>
        currentIds.filter((id) =>
          visibleCategories.some((category) => category.id === id),
        ),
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
    // La ventana de 6 meses termina siempre en el mes actual (o en el mes
    // elegido si es futuro), así al tocar un mes anterior el actual no se pierde.
    const mesActualKey = getMonthKey(new Date());
    const finKey =
      mesSeleccionado && mesSeleccionado > mesActualKey
        ? mesSeleccionado
        : mesActualKey;
    const [year, month] = finKey.split("-").map(Number);

    const mesesOrdenados: string[] = [];
    for (let i = 5; i >= 0; i--) {
      const d = new Date(year, month - 1 - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      mesesOrdenados.push(key);
    }

    const agrupado = Object.fromEntries(
      mesesOrdenados.map((key) => [key, 0]),
    ) as Record<string, number>;

    const gastosParaGrafico = listaGastos.filter(
      (gasto) =>
        (categoriasFiltroIds.length === 0 ||
          categoriasFiltroIds.includes(gasto.category_id)) &&
        (mediosFiltroIds.length === 0 ||
          mediosFiltroIds.includes(getPaymentMethodId(gasto))) &&
        !excluyePorTarjeta(gasto) &&
        coincideEstadoPago(gasto),
    );

    gastosParaGrafico.forEach((gasto) => {
      const mesKey = gasto.date.slice(0, 7);
      if (agrupado[mesKey] !== undefined) {
        agrupado[mesKey] += Number(gasto.amount) || 0;
      }
    });

    return agrupado;
  };

  const agrupadoData = agruparPorMes();

  const chartData = Object.keys(agrupadoData).map((mesKey) => ({
    key: mesKey,
    label: MESES[parseInt(mesKey.split("-")[1]) - 1],
    value: agrupadoData[mesKey],
  }));
  const hayDatosGrafico = chartData.some((item) => item.value > 0);

  const perteneceAlMesSeleccionado = (gasto: Transaction) => {
    if (getPaymentMethodId(gasto) === CREDIT_METHOD_ID) {
      const primeraCuota = getFirstDueMonth(gasto);
      const cuotas = getInstallmentCount(gasto);
      for (let index = 0; index < cuotas; index += 1) {
        if (addMonthsToKey(primeraCuota, index) === mesSeleccionado) {
          return true;
        }
      }
      return false;
    }
    return gasto.date.startsWith(mesSeleccionado);
  };

  const gastosDelMesSeleccionado = listaGastos.filter(
    perteneceAlMesSeleccionado,
  );

  const gastosFiltrados = gastosDelMesSeleccionado.filter((gasto) => {
    if (
      categoriasFiltroIds.length > 0 &&
      !categoriasFiltroIds.includes(gasto.category_id)
    ) {
      return false;
    }
    if (
      mediosFiltroIds.length > 0 &&
      !mediosFiltroIds.includes(getPaymentMethodId(gasto))
    ) {
      return false;
    }
    if (excluyePorTarjeta(gasto)) return false;
    if (!coincideEstadoPago(gasto)) return false;
    return matchesSearch(gasto, searchQuery);
  });

  // Resumen de tarjetas de crédito: toma el mes seleccionado como "mes actual".
  const estadosTarjeta = buildCreditStatements(
    listaGastos,
    mesSeleccionado,
    tiposTarjeta,
  );

  const hayFiltros =
    searchQuery.trim() !== "" ||
    categoriasFiltroIds.length > 0 ||
    mediosFiltroIds.length > 0 ||
    tarjetasActivas.length > 0 ||
    estadoPagoFiltro !== "todos";

  const limpiarFiltros = () => {
    setSearchQuery("");
    setCategoriasFiltroIds([]);
    setMediosFiltroIds([]);
    setTarjetasFiltro([]);
    setEstadoPagoFiltro("todos");
  };

  // Cantidad de gastos del mes por categoría (se muestra en el desplegable).
  const conteoPorCategoria: Record<string, number> = {};
  gastosDelMesSeleccionado.forEach((gasto) => {
    conteoPorCategoria[gasto.category_id] =
      (conteoPorCategoria[gasto.category_id] || 0) + 1;
  });

  // Cantidad de gastos de crédito del mes por tipo de tarjeta.
  const conteoPorTarjeta: Record<string, number> = {};
  gastosDelMesSeleccionado.forEach((gasto) => {
    if (getPaymentMethodId(gasto) === CREDIT_METHOD_ID && gasto.card_brand) {
      conteoPorTarjeta[gasto.card_brand] =
        (conteoPorTarjeta[gasto.card_brand] || 0) + 1;
    }
  });
  const tarjetaOpciones = tiposTarjeta.map((nombre) => ({
    id: nombre,
    name: nombre,
    icon: "💳",
  }));

  // Cantidad de gastos del mes por medio de pago.
  const conteoPorMedio: Record<string, number> = {};
  gastosDelMesSeleccionado.forEach((gasto) => {
    const id = getPaymentMethodId(gasto);
    conteoPorMedio[id] = (conteoPorMedio[id] || 0) + 1;
  });

  const totalMes = gastosFiltrados.reduce(
    (acc, curr) => acc + Number(curr.amount),
    0,
  );
  const promedio =
    gastosFiltrados.length > 0 ? totalMes / gastosFiltrados.length : 0;

  const cambiarMes = (date: Date) => {
    setMesSeleccionado(
      getMonthKey(new Date(date.getFullYear(), date.getMonth(), 1)),
    );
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
    const medioNombre = getPaymentMethodName(getPaymentMethodId(item));
    const mesGasto = getMonthLabel(item.date.slice(0, 7)).split(" de ")[0];
    const mesPago = item.payment_due_month
      ? getMonthLabel(item.payment_due_month).split(" de ")[0]
      : "";

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => abrirDetalleGasto(item)}
      >
        <View style={styles.cardLeft}>
          <Text style={styles.cardIcon}>{item.categories?.icon || "📝"}</Text>
          <View style={styles.cardTextBox}>
            <Text style={styles.detailCardTitle} numberOfLines={1}>
              {item.description}
            </Text>
            <Text style={styles.cardSubtitle}>
              {catName}
              {medioNombre ? ` · ${medioNombre}` : ""}
              {item.card_brand ? ` · ${item.card_brand}` : ""}
            </Text>
            <Text style={styles.cardSubtitle}>
              {`Gasto de ${mesGasto}`}
              {mesPago ? ` · Pago: ${mesPago}` : ""}
              {item.fixed_expense_id
                ? item.is_paid === false
                  ? " · Pendiente de pago"
                  : " · Pagado"
                : ""}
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

  // Exporta a Excel lo que se ve en pantalla: el mes seleccionado con los filtros aplicados.
  const exportarExcel = async () => {
    if (exportando) return;
    if (gastosFiltrados.length === 0) {
      showAlert("Exportar a Excel", "No hay gastos para exportar en este mes.");
      return;
    }
    setExportando(true);
    try {
      const bytes = buildGastosWorkbook(gastosFiltrados, mesSeleccionado, {
        brandNames: tiposTarjeta,
        isStatementPaid: resumenPago,
      });
      await guardarXlsx(
        bytes,
        `Gastos_${mesSeleccionado}${hayFiltros ? "_filtrado" : ""}.xlsx`,
      );
    } catch (error: any) {
      showAlert("No se pudo exportar", error.message);
    } finally {
      setExportando(false);
    }
  };

  const botonExportar = (
    <TouchableOpacity
      style={[styles.exportButton, exportando && styles.exportButtonBusy]}
      onPress={exportarExcel}
      disabled={exportando}
      accessibilityRole="button"
      accessibilityLabel="Exportar a Excel"
    >
      <Ionicons name="download-outline" size={18} color="#FFFFFF" />
      <Text style={styles.exportButtonText}>Excel</Text>
    </TouchableOpacity>
  );

  const filtrosCard = (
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

      <View style={styles.filterRow}>
        <CategoryFilter
          categorias={categorias}
          counts={conteoPorCategoria}
          selectedIds={categoriasFiltroIds}
          onChange={setCategoriasFiltroIds}
          wide={isDesktopLayout}
        />
        <CategoryFilter
          categorias={PAYMENT_METHODS}
          counts={conteoPorMedio}
          selectedIds={mediosFiltroIds}
          onChange={setMediosFiltroIds}
          wide={isDesktopLayout}
          label="Medios de pago"
          searchable={false}
        />
        {mediosFiltroIds.includes(CREDIT_METHOD_ID) ? (
          <CategoryFilter
            categorias={tarjetaOpciones}
            counts={conteoPorTarjeta}
            selectedIds={tarjetasFiltro}
            onChange={setTarjetasFiltro}
            wide={isDesktopLayout}
            label="Tipo de tarjeta"
            searchable={false}
          />
        ) : null}
        <View style={styles.estadoPagoRow}>
          {(
            [
              ["todos", "Todos"],
              ["pagos", "Pagados"],
              ["pendientes", "Pendientes"],
            ] as const
          ).map(([valor, label]) => (
            <TouchableOpacity
              key={valor}
              style={[
                styles.estadoPagoChip,
                estadoPagoFiltro === valor && styles.estadoPagoChipActive,
              ]}
              onPress={() => setEstadoPagoFiltro(valor)}
              accessibilityRole="button"
              accessibilityState={{ selected: estadoPagoFiltro === valor }}
            >
              <Text
                style={[
                  styles.estadoPagoText,
                  estadoPagoFiltro === valor && styles.estadoPagoTextActive,
                ]}
              >
                {label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
        {hayFiltros ? (
          <TouchableOpacity
            style={styles.clearFiltersBtn}
            onPress={limpiarFiltros}
            accessibilityRole="button"
          >
            <Text style={styles.clearFiltersText}>Limpiar filtros</Text>
          </TouchableOpacity>
        ) : null}
      </View>
      <CategoryChips
        categorias={categorias}
        selectedIds={categoriasFiltroIds}
        onRemove={(id) =>
          setCategoriasFiltroIds((prev) => prev.filter((item) => item !== id))
        }
        style={styles.chipsWrap}
      />
      <CategoryChips
        categorias={PAYMENT_METHODS}
        selectedIds={mediosFiltroIds}
        onRemove={(id) =>
          setMediosFiltroIds((prev) => prev.filter((item) => item !== id))
        }
        style={styles.chipsWrap}
      />
      <CategoryChips
        categorias={tarjetaOpciones}
        selectedIds={tarjetasActivas}
        onRemove={(id) =>
          setTarjetasFiltro((prev) => prev.filter((item) => item !== id))
        }
        style={styles.chipsWrap}
      />
    </View>
  );

  const resumenTarjetas = (
    <CreditCardSummary
      statements={estadosTarjeta}
      baseMonthKey={mesSeleccionado}
      transactions={listaGastos}
      brandNames={tiposTarjeta}
      isPaid={resumenPago}
      onTogglePaid={pagosDisponibles ? marcarResumenPago : undefined}
    />
  );

  const graficoCard = (
    <View style={styles.chartCard}>
      <Text style={styles.cardTitle}>Últimos 6 Meses</Text>
      <Text style={styles.chartSubtitle}>Tocá una barra para ver ese mes</Text>
      {hayDatosGrafico ? (
        <MonthlyBarChart
          data={chartData}
          selectedKey={mesSeleccionado}
          onSelect={setMesSeleccionado}
        />
      ) : (
        <Text style={styles.emptyChartText}>
          No hay gastos en los últimos seis meses.
        </Text>
      )}
    </View>
  );

  const statsCards = (
    <View style={styles.statsRow}>
      <TouchableOpacity style={styles.statCard} onPress={abrirInfoTotal}>
        <View style={styles.statLabelRow}>
          <Text style={styles.statLabel}>Total del Mes</Text>
          <Text style={styles.infoIcon}>ⓘ</Text>
        </View>
        <Text style={styles.statValue}>
          ${totalMes.toLocaleString("es-AR")}
        </Text>
      </TouchableOpacity>

      <TouchableOpacity style={styles.statCard} onPress={abrirInfoPromedio}>
        <View style={styles.statLabelRow}>
          <Text style={styles.statLabel}>Promedio x Gasto</Text>
          <Text style={styles.infoIcon}>ⓘ</Text>
        </View>
        <Text style={styles.statValue}>
          ${Math.round(promedio).toLocaleString("es-AR")}
        </Text>
      </TouchableOpacity>
    </View>
  );

  const tituloLista = (
    <Text style={styles.sectionTitle}>
      {hayFiltros
        ? `Resultados en ${getMonthLabel(mesSeleccionado)}`
        : `Gastos de ${getMonthLabel(mesSeleccionado)}`}
    </Text>
  );

  const textoVacio = (
    <Text style={styles.emptyText}>
      {hayFiltros
        ? "No se encontraron gastos con estos filtros."
        : "No registraste gastos este mes."}
    </Text>
  );

  return (
    <SafeAreaView style={styles.container}>
      {isDesktopLayout ? (
        <ScrollView
          showsVerticalScrollIndicator
          contentContainerStyle={styles.desktopScroll}
        >
          <View style={styles.desktopContent}>
            <View style={styles.headerRow}>
              <Text style={styles.headerTitle}>Reportes</Text>
              {botonExportar}
            </View>
            <View style={styles.desktopLayout}>
              <View style={styles.desktopLeft}>
                {filtrosCard}
                {tituloLista}
                {gastosFiltrados.length === 0
                  ? textoVacio
                  : gastosFiltrados.map((item) => (
                      <View key={item.id}>{renderGastoDetalle({ item })}</View>
                    ))}
              </View>
              <View style={styles.desktopRight}>
                {graficoCard}
                {resumenTarjetas}
                {statsCards}
              </View>
            </View>
          </View>
        </ScrollView>
      ) : (
        <View style={styles.desktopPage}>
          <FlatList
            data={gastosFiltrados}
            keyExtractor={(item) => item.id}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.scrollPadding}
            ListHeaderComponent={
              <>
                <View style={styles.headerRow}>
                  <Text style={styles.headerTitle}>Reportes</Text>
                  {botonExportar}
                </View>
                <View style={styles.mobileFilterToggleRow}>
                  <View>
                    <Text style={styles.mobileFilterTitle}>
                      Calendario y búsqueda
                    </Text>
                    <Text style={styles.mobileFilterSubtitle}>
                      {getMonthLabel(mesSeleccionado)}
                    </Text>
                  </View>
                  <TouchableOpacity
                    style={styles.mobileFilterToggle}
                    onPress={() =>
                      setFiltrosMovilAbiertos((abierto) => !abierto)
                    }
                    accessibilityRole="button"
                    accessibilityState={{
                      expanded: filtrosMovilAbiertos,
                    }}
                    accessibilityLabel={
                      filtrosMovilAbiertos
                        ? "Cerrar calendario y búsqueda"
                        : "Abrir calendario y búsqueda"
                    }
                  >
                    <Ionicons
                      name={
                        filtrosMovilAbiertos ? "chevron-up" : "chevron-down"
                      }
                      size={22}
                      color="#F8FAFC"
                    />
                  </TouchableOpacity>
                </View>
                {filtrosMovilAbiertos ? filtrosCard : null}
                {graficoCard}
                {resumenTarjetas}
                {statsCards}
                {tituloLista}
              </>
            }
            renderItem={renderGastoDetalle}
            ListEmptyComponent={textoVacio}
          />
        </View>
      )}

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
                    const [year, month] = mesSeleccionado
                      .split("-")
                      .map(Number);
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
                    const [year, month] = mesSeleccionado
                      .split("-")
                      .map(Number);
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
                    {getPaymentMethodId(modalConfig.gasto) ? (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Medio de pago:</Text>
                        <Text style={styles.detailValue}>
                          {getPaymentMethodName(
                            getPaymentMethodId(modalConfig.gasto),
                          )}
                        </Text>
                      </View>
                    ) : null}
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
                          {getMonthLabel(modalConfig.gasto.payment_due_month)}
                        </Text>
                      </View>
                    )}
                    {modalConfig.gasto.installments &&
                    modalConfig.gasto.installments > 1 ? (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Cuotas:</Text>
                        <Text style={styles.detailValue}>
                          {modalConfig.gasto.installments}
                        </Text>
                      </View>
                    ) : null}
                    {modalConfig.gasto.fixed_expense_id ? (
                      <View style={styles.detailRow}>
                        <Text style={styles.detailLabel}>Gasto fijo:</Text>
                        <Text
                          style={[
                            styles.detailValue,
                            {
                              color:
                                modalConfig.gasto.is_paid === false
                                  ? "#F87171"
                                  : "#4ADE80",
                            },
                          ]}
                        >
                          {modalConfig.gasto.is_paid === false
                            ? "Pendiente de pago"
                            : "Pagado"}
                        </Text>
                      </View>
                    ) : null}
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
    paddingHorizontal: 20,
  },
  desktopScroll: {
    flexGrow: 1,
    paddingBottom: 40,
  },
  desktopContent: {
    width: "100%",
    maxWidth: WideContentMaxWidth,
    alignSelf: "center",
    paddingHorizontal: 16,
  },
  desktopLayout: {
    width: "100%",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 16,
  },
  desktopLeft: {
    flex: 1.2,
    minWidth: 360,
  },
  desktopRight: {
    flex: 0.8,
    minWidth: 280,
  },
  scrollPadding: {
    padding: 16,
    paddingBottom: 40,
    width: "100%",
    maxWidth: DesktopMaxWidth,
    alignSelf: "center",
  },
  exportButton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 6,
    height: 38,
    paddingHorizontal: 14,
    borderRadius: 12,
    backgroundColor: "#16A34A",
  },
  exportButtonBusy: { opacity: 0.5 },
  exportButtonText: { color: "#FFFFFF", fontSize: 14, fontWeight: "700" },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  headerTitle: { fontSize: 25, fontWeight: "800", color: "#F8FAFC" },
  mobileFilterToggleRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#172033",
    borderWidth: 1,
    borderColor: "#334155",
    borderRadius: 14,
    paddingVertical: 10,
    paddingHorizontal: 12,
    marginBottom: 8,
  },
  mobileFilterTitle: {
    color: "#F8FAFC",
    fontSize: 15,
    fontWeight: "700",
  },
  mobileFilterSubtitle: {
    color: "#94A3B8",
    fontSize: 12,
    marginTop: 2,
  },
  mobileFilterToggle: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#0F172A",
    alignItems: "center",
    justifyContent: "center",
  },
  monthFilterCard: {
    backgroundColor: "#172033",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#334155",
    padding: 10,
    marginBottom: 12,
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
  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginTop: 12,
  },
  estadoPagoRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
  },
  estadoPagoChip: {
    height: 44,
    paddingHorizontal: 14,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: "#334155",
    backgroundColor: "#0F172A",
    justifyContent: "center",
  },
  estadoPagoChipActive: {
    backgroundColor: "#3B82F6",
    borderColor: "#60A5FA",
  },
  estadoPagoText: {
    color: "#94A3B8",
    fontSize: 14,
    fontWeight: "600",
  },
  estadoPagoTextActive: {
    color: "#FFFFFF",
  },
  clearFiltersBtn: {
    marginLeft: "auto",
    height: 44,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  clearFiltersText: { color: "#7FB0FF", fontSize: 14, fontWeight: "600" },
  chipsWrap: { marginTop: 12 },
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
  chartSubtitle: { fontSize: 12, color: "#94A3B8", marginBottom: 16 },
  emptyChartText: {
    color: "#94A3B8",
    fontSize: 13,
    textAlign: "center",
    minHeight: 180,
    textAlignVertical: "center",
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
  cardLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    minWidth: 0,
  },
  cardTextBox: { flex: 1, minWidth: 0 },
  cardIcon: { fontSize: 24, marginRight: 16 },
  detailCardTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#F8FAFC",
    marginBottom: 4,
  },
  cardSubtitle: { fontSize: 13, color: "#94A3B8" },
  cardAmount: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#EF4444",
    marginLeft: 12,
    flexShrink: 0,
  },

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
