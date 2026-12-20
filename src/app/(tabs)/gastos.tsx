// src/app/(tabs)/gastos.tsx
import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  FlatList,
  Image,
  Keyboard,
  Platform,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { PieChart } from "react-native-gifted-charts";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../../../supabase";
import CategoryFilter, { CategoryChips } from "../../components/CategoryFilter";
import ModalConfirmarEliminacion from "../../components/ModalConfirmarEliminacion";
import ModalDetalleGasto from "../../components/ModalDetalleGasto";
import ModalNuevoGasto from "../../components/ModalNuevoGasto";
import { DesktopMaxWidth } from "../../constants/theme";
import { getMonthBounds, getMonthKey, getMonthLabel } from "../../utils/month";

// 1. IMPORTAMOS NUESTRO CUSTOM HOOK Y SUS INTERFACES
import {
  Category,
  showAlert,
  useVoiceExpense,
} from "../../hooks/useVoiceExpense";

interface Transaction {
  id: string;
  description: string;
  amount: number;
  date: string;
  created_at: string;
  category_id: string | null;
  payment_method_id: string | null;
  card_brand: string | null;
  payment_due_month: string | null;
  categories: { name: string; icon: string };
}

const COLORS = [
  "#10B981",
  "#3B82F6",
  "#F59E0B",
  "#8B5CF6",
  "#EC4899",
  "#14B8A6",
  "#F43F5E",
];
const NOMBRES_DIAS = [
  "Domingo",
  "Lunes",
  "Martes",
  "Miércoles",
  "Jueves",
  "Viernes",
  "Sábado",
];
const NOMBRES_MESES = [
  "ene",
  "feb",
  "mar",
  "abr",
  "may",
  "jun",
  "jul",
  "ago",
  "sep",
  "oct",
  "nov",
  "dic",
];

const toLocalISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

const getNextMonthKey = (date: Date) => {
  const nextMonth = new Date(date.getFullYear(), date.getMonth() + 1, 1);
  return `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, "0")}`;
};

const isCardCategory = (name: string) => {
  const normalized = normalizeCategoryName(name);
  return normalized === "tarjeta" || normalized === "tarjetas";
};

const normalizeCategoryName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

export default function GastosScreen() {
  const { width } = useWindowDimensions();
  // En escritorio ubicamos los FAB fuera de la columna centrada (60px botón + 16px margen)
  const fabRightOffset =
    width >= 900
      ? 24
      : width > DesktopMaxWidth
        ? Math.max(24, (width - DesktopMaxWidth) / 2 - 76)
        : 24;

  const [listaGastos, setListaGastos] = useState<Transaction[]>([]);
  const [mesActualKey, setMesActualKey] = useState(() =>
    getMonthKey(new Date()),
  );
  const [categorias, setCategorias] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);
  const [accountName, setAccountName] = useState("");
  const [accountAvatarUrl, setAccountAvatarUrl] = useState("");

  const [modalNuevoVisible, setModalNuevoVisible] = useState(false);
  const [modalDetalleVisible, setModalDetalleVisible] = useState(false);
  const [modalEliminarVisible, setModalEliminarVisible] = useState(false);

  const [gastoAEliminar, setGastoAEliminar] = useState<string | null>(null);
  const [gastoSeleccionado, setGastoSeleccionado] =
    useState<Transaction | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoriasFiltroIds, setCategoriasFiltroIds] = useState<string[]>([]);

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [date, setDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [cardBrand, setCardBrand] = useState("");
  const [paymentDueMonth, setPaymentDueMonth] = useState("");

  // 2. INICIALIZAMOS LA LÓGICA DE AUDIO E IA INYECTANDO LAS CATEGORÍAS
  const {
    isRecordingUI,
    isProcessingVoice,
    startRecording,
    stopRecordingAndProcess,
  } = useVoiceExpense(categorias);

  const webPressDownAt = useRef<number>(0);
  const webStartedOnPressIn = useRef(false);

  const cargarDatosIniciales = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const metadata = user.user_metadata || {};
      setAccountName(
        metadata.full_name ||
          metadata.name ||
          metadata.display_name ||
          user.email?.split("@")[0] ||
          "Usuario",
      );
      setAccountAvatarUrl(metadata.avatar_url || metadata.picture || "");

      const monthKey = getMonthKey(new Date());
      const monthBounds = getMonthBounds(monthKey);

      const [transaccionesRes, categoriasRes, hiddenRes] = await Promise.all([
        supabase
          .from("transactions")
          .select("*, categories(name, icon)")
          .eq("user_id", user.id)
          .gte("date", monthBounds.start)
          .lte("date", monthBounds.end)
          .order("date", { ascending: false }),
        supabase.from("categories").select("*"),
        supabase
          .from("hidden_categories")
          .select("category_id")
          .eq("user_id", user.id),
        // .eq("user_id", user.id),
      ]);

      if (transaccionesRes.error) throw transaccionesRes.error;
      if (categoriasRes.error) throw categoriasRes.error;
      const hiddenIds =
        hiddenRes.error?.code === "PGRST205"
          ? []
          : (hiddenRes.data || []).map((item) => item.category_id);

      setListaGastos(transaccionesRes.data || []);
      setMesActualKey(monthKey);
      const categoriasVisibles = (categoriasRes.data || []).filter(
        (categoria) => {
          const ownerId = (
            categoria as Category & {
              user_id?: string | null;
              is_active?: boolean | null;
            }
          ).user_id;
          const isActive =
            (categoria as Category & { is_active?: boolean | null })
              .is_active !== false;
          return (
            isActive &&
            (!ownerId || ownerId === user.id) &&
            !hiddenIds.includes(categoria.id)
          );
        },
      );
      const categoriasPorNombre = new Map<string, Category>();
      categoriasVisibles.forEach((categoria) => {
        const key = normalizeCategoryName(categoria.name);
        const current = categoriasPorNombre.get(key);
        const categoriaOwnerId = (
          categoria as Category & { user_id?: string | null }
        ).user_id;
        const currentOwnerId = (
          current as (Category & { user_id?: string | null }) | undefined
        )?.user_id;
        if (
          !current ||
          (!!categoriaOwnerId &&
            categoriaOwnerId === user.id &&
            (!currentOwnerId || currentOwnerId !== user.id))
        ) {
          categoriasPorNombre.set(key, categoria);
        }
      });
      const categoriasDeduplicadas = Array.from(
        categoriasPorNombre.values(),
      ).sort((a, b) => a.name.localeCompare(b.name));
      setCategorias(categoriasDeduplicadas);
      setCategoriasFiltroIds((currentIds) =>
        currentIds.filter((id) =>
          categoriasDeduplicadas.some((categoria) => categoria.id === id),
        ),
      );

      if (categoriasDeduplicadas.length > 0) {
        setSelectedCategoryId(categoriasDeduplicadas[0].id);
      } else {
        setSelectedCategoryId("");
      }
    } catch (error: any) {
      showAlert("Error cargando datos", error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const checkMonthChange = () => {
      const nextMonthKey = getMonthKey(new Date());
      setMesActualKey((currentMonthKey) => {
        if (currentMonthKey !== nextMonthKey) {
          cargarDatosIniciales();
        }
        return nextMonthKey;
      });
    };

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") checkMonthChange();
    });
    const intervalId = setInterval(checkMonthChange, 60_000);

    return () => {
      subscription.remove();
      clearInterval(intervalId);
    };
  }, [cargarDatosIniciales]);

  useFocusEffect(
    useCallback(() => {
      cargarDatosIniciales();
    }, [cargarDatosIniciales]),
  );

  // 3. FUNCIÓN PUENTE: Maneja el resultado del Hook y actualiza la UI
  const handleStopRecording = async () => {
    const result = await stopRecordingAndProcess();

    // Si Gemini devuelve datos válidos, rellenamos el formulario y abrimos el modal
    if (result) {
      setDescription(result.description);
      setAmount(result.amount);
      setDate(result.date);
      if (result.categoryId) {
        setSelectedCategoryId(result.categoryId);
        const category = categorias.find(
          (categoria) => categoria.id === result.categoryId,
        );
        if (isCardCategory(category?.name || "")) {
          setPaymentDueMonth(getNextMonthKey(result.date));
        }
      }

      setModalNuevoVisible(true);
    }
  };

  const handleVoicePressIn = () => {
    if (Platform.OS !== "web") {
      startRecording();
      return;
    }

    if (isRecordingUI) {
      webStartedOnPressIn.current = false;
      return;
    }

    webPressDownAt.current = Date.now();
    webStartedOnPressIn.current = true;
    startRecording();
  };

  const handleVoicePressOut = () => {
    if (Platform.OS !== "web") {
      handleStopRecording();
      return;
    }

    if (!webStartedOnPressIn.current) {
      handleStopRecording();
      return;
    }

    // En web soporta tanto clic para iniciar/detener como mantener presionado >= 1.5s
    if (isRecordingUI && Date.now() - webPressDownAt.current >= 1500) {
      handleStopRecording();
    }
  };

  const selectedCategory = categorias.find(
    (categoria) => categoria.id === selectedCategoryId,
  );
  const showCardFields = isCardCategory(selectedCategory?.name || "");

  const agregarGasto = async () => {
    if (!description || !amount) {
      showAlert(
        "Datos incompletos",
        "Por favor completa la descripción y el monto.",
      );
      return;
    }

    if (showCardFields && (!cardBrand || !paymentDueMonth)) {
      showAlert(
        "Datos de tarjeta incompletos",
        "Seleccioná el tipo de tarjeta y el mes de pago.",
      );
      return;
    }

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const fechaDB = toLocalISODate(date);

      if (editingExpenseId) {
        const gastoEditado = {
          description,
          amount: parseFloat(amount),
          date: fechaDB,
          category_id: selectedCategoryId || null,
          card_brand: showCardFields ? cardBrand || null : null,
          payment_due_month: showCardFields ? paymentDueMonth || null : null,
        };
        const { data, error } = await supabase
          .from("transactions")
          .update(gastoEditado)
          .eq("id", editingExpenseId)
          .eq("user_id", user.id)
          .select("*, categories(name, icon)")
          .single();

        if (error) throw error;

        setListaGastos((prev) =>
          prev
            .map((gasto) => (gasto.id === editingExpenseId ? data : gasto))
            .sort(
              (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
            ),
        );
        setEditingExpenseId(null);
        setDescription("");
        setAmount("");
        setDate(new Date());
        setCardBrand("");
        setPaymentDueMonth("");
        setModalNuevoVisible(false);
        Keyboard.dismiss();
        return;
      }

      const nuevaTransaccion = {
        user_id: user.id,
        description,
        amount: parseFloat(amount),
        date: fechaDB,
        category_id: selectedCategoryId || null,
        payment_method_id: null,
        card_brand: showCardFields ? cardBrand || null : null,
        payment_due_month: showCardFields ? paymentDueMonth || null : null,
      };

      const { data, error } = await supabase
        .from("transactions")
        .insert([nuevaTransaccion])
        .select("*, categories(name, icon)")
        .single();

      if (error) throw error;

      const nuevaLista = [data, ...listaGastos].sort(
        (a, b) => new Date(b.date).getTime() - new Date(a.date).getTime(),
      );

      setListaGastos(nuevaLista);
      setDescription("");
      setAmount("");
      setDate(new Date());
      setCardBrand("");
      setPaymentDueMonth("");
      setModalNuevoVisible(false);
      Keyboard.dismiss();
    } catch (error: any) {
      showAlert("Error al guardar", error.message);
    }
  };

  const confirmarEliminacion = (id: string) => {
    setGastoAEliminar(id);
    setModalEliminarVisible(true);
  };

  const ejecutarEliminacion = async () => {
    if (!gastoAEliminar) return;

    try {
      const { error } = await supabase
        .from("transactions")
        .delete()
        .eq("id", gastoAEliminar);
      if (error) throw error;

      setListaGastos((prev) =>
        prev.filter((gasto) => gasto.id !== gastoAEliminar),
      );
    } catch (error: any) {
      showAlert("Error al eliminar", error.message);
    } finally {
      setModalEliminarVisible(false);
      setGastoAEliminar(null);
    }
  };

  const obtenerColorCategoria = (catName: string) => {
    const index = categorias.findIndex((c) => c.name === catName);
    return index !== -1 ? COLORS[index % COLORS.length] : "#334155";
  };

  const abrirDetalleGasto = (gasto: Transaction) => {
    setGastoSeleccionado(gasto);
    setModalDetalleVisible(true);
  };

  const editarGasto = () => {
    if (!gastoSeleccionado) return;
    setEditingExpenseId(gastoSeleccionado.id);
    setDescription(gastoSeleccionado.description);
    setAmount(String(gastoSeleccionado.amount));
    setDate(new Date(`${gastoSeleccionado.date}T00:00:00`));
    setSelectedCategoryId(gastoSeleccionado.category_id || "");
    setCardBrand(gastoSeleccionado.card_brand || "");
    setPaymentDueMonth(gastoSeleccionado.payment_due_month || "");
    setModalDetalleVisible(false);
    setModalNuevoVisible(true);
  };

  const gastosFiltrados = listaGastos.filter((gasto) => {
    if (
      categoriasFiltroIds.length > 0 &&
      !categoriasFiltroIds.includes(gasto.category_id ?? "")
    ) {
      return false;
    }
    if (!searchQuery) return true;
    const query = searchQuery.toLowerCase();
    const matchDesc = gasto.description.toLowerCase().includes(query);
    const matchCat = (gasto.categories?.name || "")
      .toLowerCase()
      .includes(query);
    const fechaSplit = gasto.date.split("-");
    const fechaLocal = new Date(
      Number(fechaSplit[0]),
      Number(fechaSplit[1]) - 1,
      Number(fechaSplit[2]),
    );
    const fechaFormat = `${String(fechaLocal.getDate()).padStart(2, "0")}/${String(fechaLocal.getMonth() + 1).padStart(2, "0")}`;
    return (
      matchDesc ||
      matchCat ||
      fechaFormat.includes(query) ||
      gasto.date.includes(query)
    );
  });

  // Con selección múltiple, el resumen de tarjetas solo suma los gastos de la
  // categoría "Tarjeta" aunque haya otras categorías elegidas.
  const idsCategoriasTarjeta = categorias
    .filter(
      (categoria) =>
        categoriasFiltroIds.includes(categoria.id) &&
        isCardCategory(categoria.name),
    )
    .map((categoria) => categoria.id);
  const tarjetaSeleccionada = idsCategoriasTarjeta.length > 0;
  const gastosTarjeta = gastosFiltrados.filter((gasto) =>
    idsCategoriasTarjeta.includes(gasto.category_id ?? ""),
  );

  const hayFiltros =
    searchQuery.trim() !== "" || categoriasFiltroIds.length > 0;

  const limpiarFiltros = () => {
    setSearchQuery("");
    setCategoriasFiltroIds([]);
  };

  // Cantidad de gastos por categoría (se muestra en el desplegable).
  const conteoPorCategoria: Record<string, number> = {};
  listaGastos.forEach((gasto) => {
    const id = gasto.category_id ?? "";
    conteoPorCategoria[id] = (conteoPorCategoria[id] || 0) + 1;
  });

  const tarjetasPorMarca = tarjetaSeleccionada
    ? gastosTarjeta.reduce(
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

  const mesesPagoTarjetas = tarjetaSeleccionada
    ? gastosTarjeta.reduce(
        (totales, gasto) => {
          const month =
            gasto.payment_due_month ||
            getNextMonthKey(new Date(`${gasto.date}T00:00:00`));
          totales[month] = (totales[month] || 0) + Number(gasto.amount);
          return totales;
        },
        {} as Record<string, number>,
      )
    : {};

  const gastosAgrupados = gastosFiltrados.reduce(
    (acc, curr) => {
      const catName = curr.categories?.name || "Sin Categoría";
      acc[catName] = (acc[catName] || 0) + Number(curr.amount);
      return acc;
    },
    {} as Record<string, number>,
  );

  const pieData =
    Object.keys(gastosAgrupados).length > 0
      ? Object.keys(gastosAgrupados).map((catName) => ({
          value: gastosAgrupados[catName],
          color: obtenerColorCategoria(catName),
        }))
      : [{ value: 1, color: "#334155" }];

  const totalFiltrado = gastosFiltrados.reduce(
    (acc, curr) => acc + Number(curr.amount),
    0,
  );

  const renderItem = ({ item }: { item: Transaction }) => {
    const catName = item.categories?.name || "Desconocido";
    const cardColor = obtenerColorCategoria(catName);

    const fechaSplit = item.date.split("-");
    const fechaLocal = new Date(
      Number(fechaSplit[0]),
      Number(fechaSplit[1]) - 1,
      Number(fechaSplit[2]),
    );
    const nombreDia = NOMBRES_DIAS[fechaLocal.getDay()];
    const diaNum = String(fechaLocal.getDate()).padStart(2, "0");
    const mesNombre = NOMBRES_MESES[fechaLocal.getMonth()];
    const anio = fechaLocal.getFullYear();
    const fechaFormat = `${nombreDia} ${diaNum}-${mesNombre} ${anio}`;

    return (
      <TouchableOpacity
        style={styles.card}
        onPress={() => abrirDetalleGasto(item)}
      >
        <View style={styles.cardLeft}>
          <View
            style={[styles.colorIndicator, { backgroundColor: cardColor }]}
          />
          <View style={styles.cardTextContainer}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {item.description}
            </Text>
            <Text style={styles.cardSubtitle}>
              {item.categories?.icon ? `${item.categories.icon} ` : ""}
              {catName} • {fechaFormat}
            </Text>
          </View>
        </View>
        <View style={styles.cardRight}>
          <Text style={styles.cardAmount}>
            ${Number(item.amount).toLocaleString("es-AR")}
          </Text>
          <TouchableOpacity
            onPress={() => confirmarEliminacion(item.id)}
            style={styles.deleteBtn}
          >
            <Ionicons name="trash-outline" size={18} color="#EF4444" />
          </TouchableOpacity>
        </View>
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

  const isDesktopLayout = Platform.OS === "web" && width >= 900;

  const profileHeader = (
    <View style={styles.headerRow}>
      <View style={styles.profileIdentity}>
        {accountAvatarUrl ? (
          <Image
            source={{ uri: accountAvatarUrl }}
            style={styles.profileAvatar}
          />
        ) : (
          <View style={styles.profileAvatarFallback}>
            <Text style={styles.profileAvatarInitial}>
              {accountName.charAt(0).toUpperCase() || "U"}
            </Text>
          </View>
        )}
        <View style={styles.profileText}>
          <Text style={styles.profileName} numberOfLines={1}>
            {accountName}
          </Text>
          <Text style={styles.profileSubtitle}>Gastos</Text>
        </View>
      </View>
      <Text style={styles.headerMonth}>{getMonthLabel(mesActualKey)}</Text>
    </View>
  );

  const chartPanel = (
    <View style={styles.chartContainer}>
      <PieChart
        data={pieData}
        donut
        showGradient
        sectionAutoFocus
        radius={isDesktopLayout ? 110 : 90}
        innerRadius={isDesktopLayout ? 76 : 60}
        innerCircleColor={"#1E293B"}
        centerLabelComponent={() => (
          <View style={styles.centerLabel}>
            <Text style={styles.centerLabelValue}>
              ${totalFiltrado.toLocaleString("es-AR")}
            </Text>
            <Text style={styles.centerLabelText}>Total</Text>
          </View>
        )}
      />
      {Object.keys(gastosAgrupados).length > 0 && (
        <View style={styles.leyendaContainer}>
          {Object.keys(gastosAgrupados).map((catName) => (
            <View key={catName} style={styles.leyendaItem}>
              <View
                style={[
                  styles.colorIndicatorSmall,
                  { backgroundColor: obtenerColorCategoria(catName) },
                ]}
              />
              <Text style={styles.leyendaText}>{catName}</Text>
            </View>
          ))}
        </View>
      )}
    </View>
  );

  const categoryFilters = (
    <>
      <TextInput
        style={styles.searchInput}
        placeholder="Buscar"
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
          style={styles.filterTrigger}
        />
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
      {tarjetaSeleccionada && (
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
          {Object.keys(mesesPagoTarjetas).length > 0 && (
            <View style={styles.cardDueList}>
              {Object.entries(mesesPagoTarjetas)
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
      <Text style={styles.sectionTitle}>
        {hayFiltros ? "Resultados de la búsqueda" : "Transacciones Recientes"}
      </Text>
    </>
  );

  return (
    <SafeAreaView style={styles.container}>
      {isDesktopLayout ? (
        <View style={styles.desktopLayout}>
          <View style={styles.desktopLeft}>
            {profileHeader}
            {categoryFilters}
            <FlatList
              data={gastosFiltrados}
              keyExtractor={(item) => item.id}
              showsVerticalScrollIndicator
              contentContainerStyle={styles.desktopListPadding}
              renderItem={renderItem}
              ListEmptyComponent={
                <Text style={styles.emptyText}>
                  No se encontraron transacciones.
                </Text>
              }
            />
          </View>
          <View style={styles.desktopRight}>{chartPanel}</View>
        </View>
      ) : (
        <FlatList
          data={gastosFiltrados}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listPadding}
          ListHeaderComponent={
            <View style={styles.headerContainer}>
              {profileHeader}
              {chartPanel}
              {categoryFilters}
            </View>
          }
          renderItem={renderItem}
          ListEmptyComponent={
            <Text style={styles.emptyText}>
              No se encontraron transacciones.
            </Text>
          }
        />
      )}

      <View style={[styles.fabContainer, { right: fabRightOffset }]}>
        {(isRecordingUI || isProcessingVoice) && (
          <View
            pointerEvents="none"
            style={[
              styles.voiceStatusBadge,
              isRecordingUI && styles.voiceStatusBadgeRecording,
            ]}
          >
            <Text style={styles.voiceStatusText} numberOfLines={1}>
              {isProcessingVoice
                ? "Procesando audio..."
                : Platform.OS === "web"
                  ? "Grabando... Tocá ■ para enviar"
                  : "Grabando..."}
            </Text>
          </View>
        )}

        <TouchableOpacity
          style={[styles.fabVoice, isRecordingUI && styles.fabRecording]}
          onPressIn={handleVoicePressIn}
          onPressOut={handleVoicePressOut}
          disabled={isProcessingVoice}
          activeOpacity={0.8}
        >
          {isProcessingVoice ? (
            <ActivityIndicator color="#FFF" size="small" />
          ) : (
            <Ionicons
              name={isRecordingUI ? "stop" : "mic"}
              size={28}
              color="#FFF"
            />
          )}
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.fab}
          onPress={() => {
            setCardBrand("");
            const category = categorias.find(
              (categoria) => categoria.id === selectedCategoryId,
            );
            setPaymentDueMonth(
              isCardCategory(category?.name || "") ? getNextMonthKey(date) : "",
            );
            setModalNuevoVisible(true);
          }}
        >
          <Text style={styles.fabIcon}>+</Text>
        </TouchableOpacity>
      </View>

      <ModalNuevoGasto
        visible={modalNuevoVisible}
        onClose={() => {
          setModalNuevoVisible(false);
          setEditingExpenseId(null);
          setDescription("");
          setAmount("");
          setDate(new Date());
          setCardBrand("");
          setPaymentDueMonth("");
        }}
        onSave={agregarGasto}
        title={editingExpenseId ? "Editar Gasto" : "Nuevo Gasto"}
        saveLabel={editingExpenseId ? "Actualizar" : "Guardar"}
        description={description}
        setDescription={setDescription}
        amount={amount}
        setAmount={setAmount}
        date={date}
        setDate={setDate}
        categorias={categorias}
        selectedCategoryId={selectedCategoryId}
        setSelectedCategoryId={setSelectedCategoryId}
        showDatePicker={showDatePicker}
        setShowDatePicker={setShowDatePicker}
        showCardFields={showCardFields}
        cardBrand={cardBrand}
        setCardBrand={setCardBrand}
        paymentDueMonth={paymentDueMonth}
        setPaymentDueMonth={setPaymentDueMonth}
      />

      <ModalDetalleGasto
        visible={modalDetalleVisible}
        onClose={() => setModalDetalleVisible(false)}
        onEdit={editarGasto}
        gasto={gastoSeleccionado}
      />

      <ModalConfirmarEliminacion
        visible={modalEliminarVisible}
        onClose={() => setModalEliminarVisible(false)}
        onConfirm={ejecutarEliminacion}
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#0F172A" },
  centerAll: { justifyContent: "center", alignItems: "center" },
  listPadding: {
    padding: 20,
    paddingBottom: 100,
    width: "100%",
    maxWidth: DesktopMaxWidth,
    alignSelf: "center",
  },
  desktopLayout: {
    width: "100%",
    maxWidth: 1180,
    alignSelf: "center",
    flex: 1,
    flexDirection: "row",
    gap: 24,
    paddingHorizontal: 24,
    paddingTop: 20,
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
    paddingBottom: 100,
  },
  headerContainer: { marginBottom: 10 },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 16,
  },
  profileIdentity: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  profileAvatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
  },
  profileAvatarFallback: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: "#334155",
    justifyContent: "center",
    alignItems: "center",
  },
  profileAvatarInitial: {
    color: "#F8FAFC",
    fontSize: 18,
    fontWeight: "bold",
  },
  profileText: {
    marginLeft: 10,
    flexShrink: 1,
  },
  profileName: {
    color: "#F8FAFC",
    fontSize: 15,
    fontWeight: "700",
  },
  profileSubtitle: {
    color: "#94A3B8",
    fontSize: 12,
    marginTop: 2,
  },
  headerMonth: {
    color: "#94A3B8",
    fontSize: 13,
    fontWeight: "600",
    textTransform: "capitalize",
    marginLeft: 12,
  },
  chartContainer: {
    backgroundColor: "#1E293B",
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 10 },
    shadowOpacity: 0.3,
    shadowRadius: 15,
    elevation: 8,
  },
  centerLabel: { justifyContent: "center", alignItems: "center" },
  centerLabelValue: { fontSize: 22, fontWeight: "bold", color: "#F8FAFC" },
  centerLabelText: { fontSize: 14, color: "#94A3B8" },
  leyendaContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "center",
    marginTop: 24,
    gap: 12,
  },
  leyendaItem: { flexDirection: "row", alignItems: "center" },
  colorIndicatorSmall: { width: 8, height: 8, borderRadius: 4, marginRight: 6 },
  leyendaText: { color: "#94A3B8", fontSize: 13 },
  searchInput: {
    backgroundColor: "#1E293B",
    color: "#F8FAFC",
    padding: 16,
    borderRadius: 16,
    fontSize: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "#334155",
  },
  filterRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  filterTrigger: { backgroundColor: "#1E293B" },
  clearFiltersBtn: {
    height: 44,
    justifyContent: "center",
    paddingHorizontal: 8,
  },
  clearFiltersText: { color: "#7FB0FF", fontSize: 14, fontWeight: "600" },
  chipsWrap: { marginBottom: 16 },
  cardSummary: {
    backgroundColor: "#1E293B",
    borderRadius: 16,
    padding: 16,
    marginBottom: 16,
  },
  cardSummaryHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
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
    paddingVertical: 6,
  },
  cardSummaryLabel: {
    color: "#CBD5E1",
    fontSize: 14,
  },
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
  sectionTitle: {
    fontSize: 20,
    fontWeight: "600",
    color: "#F8FAFC",
    marginBottom: 16,
  },
  emptyText: { color: "#94A3B8", textAlign: "center", marginTop: 20 },
  card: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#1E293B",
    padding: 16,
    borderRadius: 16,
    marginBottom: 12,
  },
  cardLeft: { flexDirection: "row", alignItems: "center", flex: 1 },
  cardTextContainer: { flex: 1, paddingRight: 8 },
  colorIndicator: { width: 12, height: 12, borderRadius: 6, marginRight: 16 },
  cardTitle: {
    fontSize: 16,
    fontWeight: "600",
    color: "#F8FAFC",
    marginBottom: 4,
  },
  cardSubtitle: { fontSize: 13, color: "#94A3B8", textTransform: "capitalize" },
  cardRight: { flexDirection: "row", alignItems: "center" },
  cardAmount: {
    fontSize: 16,
    fontWeight: "bold",
    color: "#EF4444",
    marginRight: 12,
  },
  deleteBtn: {
    backgroundColor: "#EF444420",
    width: 34,
    height: 34,
    borderRadius: 17,
    justifyContent: "center",
    alignItems: "center",
  },
  fabContainer: {
    position: "absolute",
    bottom: 24,
    right: 24,
    gap: 16,
    alignItems: "center",
  },
  fab: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#3B82F6",
    justifyContent: "center",
    alignItems: "center",
    elevation: 5,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  fabIcon: { fontSize: 32, color: "#FFF", lineHeight: 36 },
  fabVoice: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: "#8B5CF6",
    justifyContent: "center",
    alignItems: "center",
    elevation: 5,
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.3,
    shadowRadius: 4,
  },
  fabRecording: { backgroundColor: "#EF4444", transform: [{ scale: 1.1 }] },
  voiceStatusBadge: {
    position: "absolute",
    right: 72,
    top: 12,
    backgroundColor: "#1E293B",
    borderWidth: 1,
    borderColor: "#334155",
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 12,
  },
  voiceStatusBadgeRecording: {
    borderColor: "#EF4444",
  },
  voiceStatusText: {
    color: "#F8FAFC",
    fontSize: 13,
    fontWeight: "600",
  },
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    padding: 20,
  },
  keyboardAvoiding: { width: "100%", alignItems: "center" },
  modalContent: {
    backgroundColor: "#1E293B",
    width: "100%",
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
  modalText: {
    fontSize: 15,
    color: "#94A3B8",
    lineHeight: 22,
    textAlign: "center",
    marginBottom: 24,
  },
  input: {
    backgroundColor: "#0F172A",
    color: "#F8FAFC",
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    fontSize: 16,
  },
  datePickerBtn: {
    backgroundColor: "#0F172A",
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#334155",
  },
  datePickerText: { color: "#F8FAFC", fontSize: 16, fontWeight: "500" },
  labelCategoria: {
    color: "#94A3B8",
    fontSize: 14,
    marginBottom: 8,
    marginTop: 4,
  },
  categoriasContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    marginBottom: 20,
  },
  chip: {
    backgroundColor: "#0F172A",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#334155",
  },
  chipActive: { backgroundColor: "#3B82F6", borderColor: "#3B82F6" },
  chipText: { color: "#94A3B8", fontSize: 14, fontWeight: "500" },
  chipTextActive: { color: "#FFF", fontWeight: "bold" },
  modalButtons: { flexDirection: "row", gap: 12, marginTop: 8 },
  btn: { flex: 1, padding: 16, borderRadius: 12, alignItems: "center" },
  btnCancel: { backgroundColor: "#334155" },
  btnSave: { backgroundColor: "#3B82F6" },
  btnTextCancel: { color: "#F8FAFC", fontWeight: "600" },
  btnTextSave: { color: "#FFF", fontWeight: "bold" },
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
