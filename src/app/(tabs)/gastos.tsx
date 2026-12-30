// src/app/(tabs)/gastos.tsx
import { Ionicons } from "@expo/vector-icons";
import AsyncStorage from "@react-native-async-storage/async-storage";
import { useFocusEffect } from "@react-navigation/native";
import { LinearGradient } from "expo-linear-gradient";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  Animated,
  AppState,
  Easing,
  FlatList,
  Image,
  Keyboard,
  Platform,
  ScrollView,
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
import CreditCardSummary from "../../components/CreditCardSummary";
import FixedExpensesCard, {
  FixedExpenseItem,
} from "../../components/FixedExpensesCard";
import ModalConfirmarEliminacion from "../../components/ModalConfirmarEliminacion";
import ModalDetalleGasto from "../../components/ModalDetalleGasto";
import ModalGastosFijos from "../../components/ModalGastosFijos";
import ModalNuevoGasto from "../../components/ModalNuevoGasto";
import MonthlyBarChart from "../../components/MonthlyBarChart";
import {
  CREDIT_METHOD_ID,
  getPaymentMethodId,
  getPaymentMethodName,
  PAYMENT_METHODS,
} from "../../constants/paymentMethods";
import { DesktopMaxWidth } from "../../constants/theme";
import { useCardPayments } from "../../hooks/useCardPayments";
import { useCardTypes } from "../../hooks/useCardTypes";
import { syncCardPaymentReminders } from "../../utils/cardPaymentReminders";
import {
  addMonthsToKey,
  buildCreditStatements,
} from "../../utils/creditCardStatements";
import { matchesSearch } from "../../utils/expenseSearch";
import { getMonthBounds, getMonthKey, getMonthLabel } from "../../utils/month";

// 1. IMPORTAMOS NUESTRO CUSTOM HOOK Y SUS INTERFACES
import {
  Category,
  showAlert,
  useVoiceExpense,
} from "../../hooks/useVoiceExpense";

// Más reciente primero: por fecha y, a igual fecha, el último cargado arriba.
const ordenarRecientes = (
  a: { date: string; created_at?: string },
  b: { date: string; created_at?: string },
) =>
  b.date.localeCompare(a.date) ||
  (b.created_at ?? "").localeCompare(a.created_at ?? "");

interface FixedExpense {
  id: string;
  description: string;
  category_id: string | null;
  sort_order: number;
}

interface Transaction {
  id: string;
  description: string;
  amount: number;
  date: string;
  created_at: string;
  category_id: string | null;
  payment_method_id: string | null;
  payment_method: string | null;
  installments?: number | null;
  fixed_expense_id?: string | null;
  is_paid?: boolean | null;
  card_brand: string | null;
  payment_due_month: string | null;
  categories: { name: string; icon: string };
}

// Colores bien distintos entre sí (tonos separados) para que las categorías
// se distingan en la torta y en la leyenda.
const COLORS = [
  "#19C8E6",
  "#FF8A14",
  "#9B5CF6",
  "#13D67A",
  "#F43F6E",
  "#FACC15",
  "#C45BD6",
  "#84CC16",
  "#60A5FA",
  "#F87171",
];

const toLocalISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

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
        ? Math.max(24, (width - DesktopMaxWidth) / 2 - 140)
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
  const [mediosFiltroIds, setMediosFiltroIds] = useState<string[]>([]);
  // Historial: gastos de meses anteriores (se muestran en secciones desplegables)
  const [historial, setHistorial] = useState<Transaction[]>([]);
  const [mesesAbiertos, setMesesAbiertos] = useState<string[]>([]);
  const [mesActualAbierto, setMesActualAbierto] = useState(true);
  const [distribucionAbierta, setDistribucionAbierta] = useState(
    Platform.OS !== "web",
  );

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [date, setDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [cardBrand, setCardBrand] = useState("");
  const [paymentDueMonth, setPaymentDueMonth] = useState("");
  const [paymentMethod, setPaymentMethod] = useState("");
  const [installments, setInstallments] = useState(1);
  const [fixedExpenses, setFixedExpenses] = useState<FixedExpense[]>([]);
  const [fixedExpenseSeleccionado, setFixedExpenseSeleccionado] =
    useState<FixedExpense | null>(null);
  const [modalFijosVisible, setModalFijosVisible] = useState(false);
  const [gastosFuturos, setGastosFuturos] = useState<Transaction[]>([]);
  const [fixedMonthKey, setFixedMonthKey] = useState("");
  const [ocultarTotal, setOcultarTotal] = useState(false);
  const [actualizando, setActualizando] = useState(false);
  const [waveOne] = useState(() => new Animated.Value(-70));
  const [waveTwo] = useState(() => new Animated.Value(40));
  const [waveThree] = useState(() => new Animated.Value(-20));
  const [waveFour] = useState(() => new Animated.Value(0));
  const [shimmer] = useState(() => new Animated.Value(-260));
  const [glowOpacity] = useState(() => new Animated.Value(0.16));

  useEffect(() => {
    if (Platform.OS !== "web") return;

    const animations = [
      { value: waveOne, distance: -105, duration: 5200, delay: 0 },
      { value: waveTwo, distance: 105, duration: 6200, delay: 500 },
      { value: waveThree, distance: -85, duration: 4600, delay: 900 },
      { value: waveFour, distance: 75, duration: 5800, delay: 1300 },
    ];

    const loops = animations.map(({ value, distance, duration, delay }) =>
      Animated.loop(
        Animated.sequence([
          Animated.delay(delay),
          Animated.timing(value, {
            toValue: distance,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
          Animated.timing(value, {
            toValue: -distance,
            duration,
            easing: Easing.inOut(Easing.sin),
            useNativeDriver: true,
          }),
        ]),
      ),
    );

    loops.forEach((loop) => loop.start());

    const shimmerLoop = Animated.loop(
      Animated.sequence([
        Animated.delay(500),
        Animated.timing(shimmer, {
          toValue: 260,
          duration: 4200,
          easing: Easing.inOut(Easing.cubic),
          useNativeDriver: true,
        }),
        Animated.timing(shimmer, {
          toValue: -260,
          duration: 1200,
          easing: Easing.linear,
          useNativeDriver: true,
        }),
      ]),
    );

    const glowLoop = Animated.loop(
      Animated.sequence([
        Animated.timing(glowOpacity, {
          toValue: 0.38,
          duration: 1800,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
        Animated.timing(glowOpacity, {
          toValue: 0.16,
          duration: 2200,
          easing: Easing.inOut(Easing.sin),
          useNativeDriver: true,
        }),
      ]),
    );

    shimmerLoop.start();
    glowLoop.start();

    return () => {
      loops.forEach((loop) => loop.stop());
      shimmerLoop.stop();
      glowLoop.stop();
    };
  }, [waveOne, waveTwo, waveThree, waveFour, shimmer, glowOpacity]);
  const {
    names: tiposTarjeta,
    paymentDueDays,
    reload: recargarTipos,
  } = useCardTypes();
  const {
    isPaid: resumenPago,
    setPaid: marcarResumenPago,
    payments: pagosResumen,
    available: pagosDisponibles,
    reload: recargarPagos,
  } = useCardPayments();

  useEffect(() => {
    if (Platform.OS === "web" || Object.keys(paymentDueDays).length === 0)
      return;
    syncCardPaymentReminders(paymentDueDays, resumenPago).catch(() => {});
  }, [paymentDueDays, pagosResumen]);

  useEffect(() => {
    AsyncStorage.getItem("ocultar_total")
      .then((valor) => setOcultarTotal(valor === "1"))
      .catch(() => {});
  }, []);

  const toggleOcultarTotal = () => {
    setOcultarTotal((actual) => {
      AsyncStorage.setItem("ocultar_total", actual ? "0" : "1").catch(() => {});
      return !actual;
    });
  };
  // "Tarjeta" ahora es un medio de pago, no una categoría.
  const categoriasFormulario = categorias.filter(
    (categoria) => !isCardCategory(categoria.name),
  );

  // 2. INICIALIZAMOS LA LÓGICA DE AUDIO E IA INYECTANDO LAS CATEGORÍAS
  const {
    isRecordingUI,
    isProcessingVoice,
    startRecording,
    stopRecordingAndProcess,
  } = useVoiceExpense(categoriasFormulario);

  const webPressDownAt = useRef<number>(0);
  const webStartedOnPressIn = useRef(false);

  const cargarHistorial = useCallback(
    async (userId: string, monthKey: string) => {
      const { start } = getMonthBounds(monthKey);
      const pagina = 1000;
      const acumulado: Transaction[] = [];
      let desde = 0;
      while (true) {
        const { data, error } = await supabase
          .from("transactions")
          .select("*, categories(name, icon)")
          .eq("user_id", userId)
          .lt("date", start)
          .order("date", { ascending: false })
          .order("created_at", { ascending: false })
          .range(desde, desde + pagina - 1);
        if (error) throw error;
        acumulado.push(...(data || []));
        if (!data || data.length < pagina) break;
        desde += pagina;
      }
      setHistorial(acumulado);
    },
    [],
  );

  const cargarGastosFijos = useCallback(async (userId: string) => {
    const { data, error } = await supabase
      .from("fixed_expenses")
      .select("*")
      .eq("user_id", userId)
      .order("sort_order", { ascending: true })
      .order("created_at", { ascending: true });
    // Si la tabla todavía no existe (falta correr la migración) no rompemos la pantalla.
    setFixedExpenses(error ? [] : data || []);
  }, []);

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

      const [transaccionesRes, categoriasRes, hiddenRes, futurosRes] =
        await Promise.all([
          supabase
            .from("transactions")
            .select("*, categories(name, icon)")
            .eq("user_id", user.id)
            .gte("date", monthBounds.start)
            .lte("date", monthBounds.end)
            .order("date", { ascending: false })
            .order("created_at", { ascending: false }),
          supabase.from("categories").select("*"),
          supabase
            .from("hidden_categories")
            .select("category_id")
            .eq("user_id", user.id),
          supabase
            .from("transactions")
            .select("*, categories(name, icon)")
            .eq("user_id", user.id)
            .gt("date", monthBounds.end)
            .order("date", { ascending: false })
            .order("created_at", { ascending: false }),
        ]);

      if (transaccionesRes.error) throw transaccionesRes.error;
      if (categoriasRes.error) throw categoriasRes.error;
      const hiddenIds =
        hiddenRes.error?.code === "PGRST205"
          ? []
          : (hiddenRes.data || []).map((item) => item.category_id);

      setListaGastos(transaccionesRes.data || []);
      setGastosFuturos(futurosRes.error ? [] : futurosRes.data || []);
      setMesActualKey(monthKey);
      cargarGastosFijos(user.id);
      cargarHistorial(user.id, monthKey).catch((error: any) =>
        showAlert("Error cargando historial", error.message),
      );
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
  }, [cargarHistorial, cargarGastosFijos]);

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
      }
      setPaymentMethod("");
      setInstallments(1);
      setFixedExpenseSeleccionado(null);
      setCardBrand("");
      setPaymentDueMonth("");
      setInstallments(1);
      setFixedExpenseSeleccionado(null);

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

  const showCardFields = paymentMethod === CREDIT_METHOD_ID;

  const agregarGasto = async () => {
    if (!description || !amount) {
      showAlert(
        "Datos incompletos",
        "Por favor completa la descripción y el monto.",
      );
      return;
    }

    if (!paymentMethod) {
      showAlert("Medio de pago", "Elegí el medio de pago del gasto.");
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
          payment_method: paymentMethod || null,
          installments: showCardFields ? installments : 1,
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

        colocarGasto(data);
        setEditingExpenseId(null);
        setDescription("");
        setAmount("");
        setDate(new Date());
        setCardBrand("");
        setPaymentDueMonth("");
        setPaymentMethod("");
        setInstallments(1);
        setFixedExpenseSeleccionado(null);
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
        payment_method: paymentMethod || null,
        installments: showCardFields ? installments : 1,
        fixed_expense_id: fixedExpenseSeleccionado?.id ?? null,
        // Los gastos fijos se cargan al llegar la factura: quedan pendientes de pago.
        is_paid: fixedExpenseSeleccionado ? false : true,
        card_brand: showCardFields ? cardBrand || null : null,
        payment_due_month: showCardFields ? paymentDueMonth || null : null,
      };

      const { data, error } = await supabase
        .from("transactions")
        .insert([nuevaTransaccion])
        .select("*, categories(name, icon)")
        .single();

      if (error) throw error;

      colocarGasto(data);
      setDescription("");
      setAmount("");
      setDate(new Date());
      setCardBrand("");
      setPaymentDueMonth("");
      setPaymentMethod("");
      setInstallments(1);
      setFixedExpenseSeleccionado(null);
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
      setHistorial((prev) =>
        prev.filter((gasto) => gasto.id !== gastoAEliminar),
      );
      setGastosFuturos((prev) =>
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
    return index !== -1 ? COLORS[index % COLORS.length] : "#2A3445";
  };

  const abrirDetalleGasto = (gasto: Transaction) => {
    setGastoSeleccionado(gasto);
    setModalDetalleVisible(true);
  };

  const editarGasto = () => {
    if (!gastoSeleccionado) return;
    const fijoSeleccionado = fixedExpenses.find(
      (item) => item.id === gastoSeleccionado.fixed_expense_id,
    );
    setEditingExpenseId(gastoSeleccionado.id);
    setDescription(gastoSeleccionado.description);
    setAmount(String(gastoSeleccionado.amount));
    setDate(new Date(`${gastoSeleccionado.date}T00:00:00`));
    // Los gastos viejos de la categoría "Tarjeta" deben elegir una categoría real.
    setSelectedCategoryId(
      isCardCategory(gastoSeleccionado.categories?.name || "")
        ? ""
        : gastoSeleccionado.category_id || "",
    );
    setPaymentMethod(getPaymentMethodId(gastoSeleccionado));
    setInstallments(Number(gastoSeleccionado.installments) || 1);
    setFixedExpenseSeleccionado(fijoSeleccionado ?? null);
    setCardBrand(gastoSeleccionado.card_brand || "");
    setPaymentDueMonth(gastoSeleccionado.payment_due_month || "");
    setModalDetalleVisible(false);
    setModalNuevoVisible(true);
  };

  const coincideFiltros = (gasto: Transaction) => {
    if (
      mediosFiltroIds.length > 0 &&
      !mediosFiltroIds.includes(getPaymentMethodId(gasto))
    ) {
      return false;
    }
    if (
      categoriasFiltroIds.length > 0 &&
      !categoriasFiltroIds.includes(gasto.category_id ?? "")
    ) {
      return false;
    }
    return matchesSearch(gasto, searchQuery);
  };

  const gastosFiltrados = listaGastos.filter(coincideFiltros);

  const hayFiltros =
    searchQuery.trim() !== "" ||
    categoriasFiltroIds.length > 0 ||
    mediosFiltroIds.length > 0;

  const limpiarFiltros = () => {
    setSearchQuery("");
    setCategoriasFiltroIds([]);
    setMediosFiltroIds([]);
  };

  // Cantidad de gastos por categoría (se muestra en el desplegable).
  const conteoPorCategoria: Record<string, number> = {};
  listaGastos.forEach((gasto) => {
    const id = gasto.category_id ?? "";
    conteoPorCategoria[id] = (conteoPorCategoria[id] || 0) + 1;
  });

  // Cantidad de gastos por medio de pago.
  const conteoPorMedio: Record<string, number> = {};
  listaGastos.forEach((gasto) => {
    const id = getPaymentMethodId(gasto);
    conteoPorMedio[id] = (conteoPorMedio[id] || 0) + 1;
  });

  // Resumen de tarjetas de crédito: siempre del mes actual (VISA y American Express).
  const resumenTarjetas = buildCreditStatements(
    [...listaGastos, ...gastosFuturos, ...historial],
    mesActualKey,
    tiposTarjeta,
  );

  // Gastos fijos: se pueden cargar para el mes actual y para el siguiente.
  const mesSiguienteKey = mesActualKey ? addMonthsToKey(mesActualKey, 1) : "";
  const mesFijosKey = fixedMonthKey || mesActualKey;
  const mesesFijos = [mesActualKey, mesSiguienteKey]
    .filter(Boolean)
    .map((key) => {
      const label = getMonthLabel(key);
      return { key, label: label.charAt(0).toUpperCase() + label.slice(1) };
    });

  // Actualiza un gasto en las listas locales (mes actual, anteriores o siguientes).
  const colocarGasto = (gasto: Transaction) => {
    const mes = gasto.date.slice(0, 7);
    const sinEste = (lista: Transaction[]) =>
      lista.filter((item) => item.id !== gasto.id);
    setListaGastos((prev) =>
      mes === mesActualKey
        ? [...sinEste(prev), gasto].sort(ordenarRecientes)
        : sinEste(prev),
    );
    setHistorial((prev) =>
      mes < mesActualKey
        ? [...sinEste(prev), gasto].sort(ordenarRecientes)
        : sinEste(prev),
    );
    setGastosFuturos((prev) =>
      mes > mesActualKey
        ? [...sinEste(prev), gasto].sort(ordenarRecientes)
        : sinEste(prev),
    );
  };

  const togglePagado = async (transactionId: string, pagado: boolean) => {
    try {
      const { data, error } = await supabase
        .from("transactions")
        .update({ is_paid: pagado })
        .eq("id", transactionId)
        .select("*, categories(name, icon)")
        .single();
      if (error) throw error;
      colocarGasto(data);
    } catch (error: any) {
      showAlert("No se pudo actualizar el pago", error.message);
    }
  };

  // Gastos fijos del mes y su estado (cargado / pendiente).
  const fixedItems: FixedExpenseItem[] = fixedExpenses.map((fijo) => {
    const cargados = [...listaGastos, ...gastosFuturos, ...historial].filter(
      (gasto) =>
        gasto.fixed_expense_id === fijo.id &&
        gasto.date.slice(0, 7) === mesFijosKey,
    );
    const categoria = categorias.find((c) => c.id === fijo.category_id);
    return {
      id: fijo.id,
      description: fijo.description,
      categoryLabel: categoria
        ? `${categoria.icon ? `${categoria.icon} ` : ""}${categoria.name}`
        : "Sin categoría",
      loadedAmount:
        cargados.length > 0
          ? cargados.reduce((acc, gasto) => acc + Number(gasto.amount), 0)
          : null,
      transactionId: cargados.length > 0 ? cargados[0].id : null,
      paid:
        cargados.length > 0 &&
        cargados.every((gasto) => gasto.is_paid !== false),
    };
  });

  const cargarGastoFijo = (id: string) => {
    const fijo = fixedExpenses.find((item) => item.id === id);
    if (!fijo) return;
    setEditingExpenseId(null);
    setFixedExpenseSeleccionado(fijo);
    setDescription(fijo.description);
    setSelectedCategoryId(fijo.category_id || "");
    setAmount("");
    if (mesFijosKey && mesFijosKey !== mesActualKey) {
      const [anio, mes] = mesFijosKey.split("-").map(Number);
      setDate(new Date(anio, mes - 1, 1));
    } else {
      setDate(new Date());
    }
    setPaymentMethod("");
    setCardBrand("");
    setPaymentDueMonth("");
    setInstallments(1);
    setModalNuevoVisible(true);
  };

  const abrirDetalleGastoFijo = (transactionId: string) => {
    const gasto = [...listaGastos, ...gastosFuturos, ...historial].find(
      (item) => item.id === transactionId,
    );
    if (gasto) abrirDetalleGasto(gasto);
  };

  const agregarGastoFijo = async (
    descripcion: string,
    categoryId: string | null,
  ) => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const { data, error } = await supabase
        .from("fixed_expenses")
        .insert([
          {
            user_id: user.id,
            description: descripcion,
            category_id: categoryId,
            sort_order: fixedExpenses.length,
          },
        ])
        .select("*")
        .single();
      if (error) throw error;
      setFixedExpenses((prev) => [...prev, data]);
    } catch (error: any) {
      showAlert("No se pudo guardar el gasto fijo", error.message);
    }
  };

  const quitarGastoFijo = async (id: string) => {
    try {
      const { error } = await supabase
        .from("fixed_expenses")
        .delete()
        .eq("id", id);
      if (error) throw error;
      setFixedExpenses((prev) => prev.filter((item) => item.id !== id));
    } catch (error: any) {
      showAlert("No se pudo quitar el gasto fijo", error.message);
    }
  };

  const agregarGastosFijosSugeridos = async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;
      const categoriaServicios = categoriasFormulario.find(
        (categoria) => normalizeCategoryName(categoria.name) === "servicios",
      );
      const sugeridos = [
        "Alquiler",
        "Expensas",
        "Luz",
        "Gas",
        "Internet",
        "Telefonía",
      ].map((nombre, index) => ({
        user_id: user.id,
        description: nombre,
        category_id: categoriaServicios?.id ?? null,
        sort_order: index,
      }));
      const { data, error } = await supabase
        .from("fixed_expenses")
        .insert(sugeridos)
        .select("*");
      if (error) throw error;
      setFixedExpenses(data || []);
    } catch (error: any) {
      showAlert("No se pudieron crear los gastos fijos", error.message);
    }
  };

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
      : [{ value: 1, color: "#2A3445" }];

  const totalFiltrado = gastosFiltrados.reduce(
    (acc, curr) => acc + Number(curr.amount),
    0,
  );

  const renderItem = ({ item }: { item: Transaction }) => {
    const catName = item.categories?.name || "Desconocido";
    const cardColor = obtenerColorCategoria(catName);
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
          <View
            style={[styles.colorIndicator, { backgroundColor: cardColor }]}
          />
          <View style={styles.cardTextContainer}>
            <Text style={styles.cardTitle} numberOfLines={1}>
              {item.description}
            </Text>
            <Text style={styles.cardSubtitle}>
              {item.categories?.icon ? `${item.categories.icon} ` : ""}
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
        <ActivityIndicator size="large" color="#0891B2" />
      </View>
    );
  }

  const isDesktopLayout = Platform.OS === "web" && width >= 900;

  const fixedCard = (
    <FixedExpensesCard
      items={fixedItems}
      months={mesesFijos}
      selectedMonthKey={mesFijosKey}
      onSelectMonth={setFixedMonthKey}
      onTogglePaid={togglePagado}
      onLoad={cargarGastoFijo}
      onOpenDetail={abrirDetalleGastoFijo}
      onManage={() => setModalFijosVisible(true)}
      initialExpanded={Platform.OS !== "web"}
    />
  );

  const creditSummary = (
    <CreditCardSummary
      statements={resumenTarjetas}
      baseMonthKey={mesActualKey}
      transactions={[...listaGastos, ...gastosFuturos, ...historial]}
      brandNames={tiposTarjeta}
      paymentDueDays={paymentDueDays}
      isPaid={resumenPago}
      onTogglePaid={pagosDisponibles ? marcarResumenPago : undefined}
      initialExpanded={Platform.OS !== "web"}
    />
  );

  // Actualizar: en la web recarga la app completa; en el celular vuelve a pedir los datos.
  const actualizarApp = async () => {
    if (actualizando) return;
    if (Platform.OS === "web" && typeof window !== "undefined") {
      window.location.reload();
      return;
    }
    setActualizando(true);
    try {
      await Promise.all([
        cargarDatosIniciales(),
        recargarTipos(),
        recargarPagos(),
      ]);
    } finally {
      setActualizando(false);
    }
  };

  // Variación contra el mes anterior (con los mismos filtros): positivo = gasté menos.
  const mesAnteriorKey = mesActualKey ? addMonthsToKey(mesActualKey, -1) : "";
  const gastosMesAnterior = historial.filter(
    (gasto) => gasto.date.slice(0, 7) === mesAnteriorKey,
  );
  const totalMesAnterior = gastosMesAnterior
    .filter(coincideFiltros)
    .reduce((acc, gasto) => acc + Number(gasto.amount), 0);
  const hayMesAnterior = gastosMesAnterior.length > 0;
  const variacion = totalMesAnterior - totalFiltrado;
  const variacionColor =
    variacion > 0 ? "#2EE59D" : variacion < 0 ? "#F87171" : "#FFFFFF";
  const variacionTexto = `${variacion > 0 ? "+" : variacion < 0 ? "-" : ""}$${Math.abs(
    Math.round(variacion),
  ).toLocaleString("es-AR")}`;
  const mesAnteriorNombre = mesAnteriorKey
    ? getMonthLabel(mesAnteriorKey).split(" ")[0]
    : "";

  const profileHeader = (
    <View style={styles.headerRow}>
      {!isDesktopLayout && (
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
      )}
    </View>
  );

  const chartPanel = (
    <View
      style={[
        styles.chartContainer,
        Platform.OS !== "web" && styles.chartContainerMobile,
      ]}
    >
      <TouchableOpacity
        style={styles.chartHeader}
        onPress={() => setDistribucionAbierta((abierta) => !abierta)}
        accessibilityRole="button"
        accessibilityState={{ expanded: distribucionAbierta }}
      >
        <View style={styles.chartHeaderText}>
          <Text style={styles.chartTitle}>Distribución de gastos</Text>
          <Text style={styles.chartSubtitle}>
            Por categoría · {getMonthLabel(mesActualKey)}
          </Text>
        </View>
        <Ionicons
          name={distribucionAbierta ? "chevron-up" : "chevron-down"}
          size={20}
          color="#94A3B8"
        />
      </TouchableOpacity>

      {distribucionAbierta ? (
        <View
          style={[
            styles.donutRow,
            Platform.OS !== "web" && styles.donutRowMobile,
            isDesktopLayout && styles.donutRowDesktop,
          ]}
        >
          <PieChart
            data={pieData}
            donut
            sectionAutoFocus
            strokeWidth={3}
            strokeColor="#171E2B"
            radius={isDesktopLayout ? 110 : 90}
            innerRadius={isDesktopLayout ? 76 : 60}
            innerCircleColor={"#171E2B"}
            centerLabelComponent={() => {
              const texto = ocultarTotal
                ? "••••••"
                : `$${totalFiltrado.toLocaleString("es-AR")}`;
              const diametroInterior = (isDesktopLayout ? 76 : 60) * 2 - 24;
              const fontSize = Math.max(
                11,
                Math.min(
                  22,
                  Math.floor(
                    diametroInterior / (Math.max(texto.length, 6) * 0.62),
                  ),
                ),
              );
              return (
                <View style={styles.centerLabel}>
                  <Text
                    style={[styles.centerLabelValue, { fontSize }]}
                    numberOfLines={1}
                  >
                    {texto}
                  </Text>
                  <Text style={styles.centerLabelText}>Total</Text>
                </View>
              );
            }}
          />
          {Object.keys(gastosAgrupados).length > 0 && (
            <View
              style={[
                styles.leyendaContainer,
                Platform.OS !== "web" && styles.leyendaContainerMobile,
              ]}
            >
              {Object.keys(gastosAgrupados).map((catName) => (
                <View
                  key={catName}
                  style={[
                    styles.leyendaItem,
                    Platform.OS !== "web" && styles.leyendaItemMobile,
                  ]}
                >
                  <View
                    style={[
                      styles.colorIndicatorSmall,
                      { backgroundColor: obtenerColorCategoria(catName) },
                    ]}
                  />
                  <Text style={styles.leyendaText}>{catName}</Text>
                  <Text style={styles.leyendaPct}>
                    {totalFiltrado > 0
                      ? Math.round(
                          (gastosAgrupados[catName] / totalFiltrado) * 100,
                        )
                      : 0}
                    %
                  </Text>
                </View>
              ))}
            </View>
          )}
        </View>
      ) : null}
    </View>
  );

  const summaryCard = (
    <LinearGradient
      colors={["#1B2433", "#151C29"]}
      start={{ x: 0, y: 0 }}
      end={{ x: 1, y: 1 }}
      style={styles.summaryCard}
    >
      {Platform.OS === "web" ? (
        <>
          <Animated.View
            pointerEvents="none"
            style={[
              styles.summaryGlow,
              {
                opacity: glowOpacity,
              },
            ]}
          />
          <Animated.View
            pointerEvents="none"
            style={[
              styles.summaryShimmer,
              {
                transform: [
                  { translateX: shimmer },
                  { rotate: "-18deg" },
                ],
              },
            ]}
          />
          <Animated.View
            style={[
              styles.summaryWave,
              styles.summaryWaveOne,
              { transform: [{ translateX: waveOne }] },
            ]}
          >
            <LinearGradient
              colors={[
                "rgba(34,211,238,0)",
                "rgba(34,211,238,0.12)",
                "rgba(79,140,255,0)",
              ]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.summaryWaveGradient}
            />
          </Animated.View>
          <Animated.View
            style={[
              styles.summaryWave,
              styles.summaryWaveTwo,
              { transform: [{ translateX: waveTwo }] },
            ]}
          >
            <LinearGradient
              colors={[
                "rgba(79,140,255,0)",
                "rgba(79,140,255,0.10)",
                "rgba(139,92,246,0)",
              ]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.summaryWaveGradient}
            />
          </Animated.View>
          <Animated.View
            style={[
              styles.summaryWave,
              styles.summaryWaveThree,
              { transform: [{ translateX: waveThree }] },
            ]}
          >
            <LinearGradient
              colors={[
                "rgba(139,92,246,0)",
                "rgba(139,92,246,0.08)",
                "rgba(34,211,238,0)",
              ]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.summaryWaveGradient}
            />
          </Animated.View>
          <Animated.View
            style={[
              styles.summaryWave,
              styles.summaryWaveFour,
              { transform: [{ translateX: waveFour }] },
            ]}
          >
            <LinearGradient
              colors={[
                "rgba(34,211,238,0)",
                "rgba(34,211,238,0.07)",
                "rgba(79,140,255,0)",
              ]}
              start={{ x: 0, y: 0.5 }}
              end={{ x: 1, y: 0.5 }}
              style={styles.summaryWaveGradient}
            />
          </Animated.View>
        </>
      ) : null}

      <View style={[styles.summaryTop, styles.summaryContent]}>
        <View>
          <Text style={styles.summaryEyebrow}>RESUMEN DEL MES</Text>
          <Text style={styles.summaryMonth}>{getMonthLabel(mesActualKey)}</Text>
        </View>

        <View style={styles.variationBox}>
          <Text
            style={[
              styles.variationAmount,
              {
                color:
                  ocultarTotal || !hayMesAnterior ? "#FFFFFF" : variacionColor,
              },
            ]}
            numberOfLines={1}
          >
            {ocultarTotal ? "$ ••••" : hayMesAnterior ? variacionTexto : "—"}
          </Text>
          <Text style={styles.variationCaption} numberOfLines={1}>
            {hayMesAnterior ? `vs. ${mesAnteriorNombre}` : "sin mes anterior"}
          </Text>
        </View>
      </View>

      <Text style={[styles.summaryLabel, styles.summaryContent]}>
        Total de gastos registrados
      </Text>

      <View style={[styles.summaryAmountRow, styles.summaryContent]}>
        <Text style={styles.summaryAmountValue} numberOfLines={1}>
          {ocultarTotal
            ? "$ ••••••"
            : `$${totalFiltrado.toLocaleString("es-AR", {
                minimumFractionDigits: 2,
                maximumFractionDigits: 2,
              })}`}
        </Text>
        <TouchableOpacity
          style={[styles.summaryIcon, actualizando && styles.refreshButtonBusy]}
          onPress={actualizarApp}
          disabled={actualizando}
          accessibilityRole="button"
          accessibilityLabel="Actualizar"
        >
          <Ionicons name="refresh-outline" size={20} color="#FFFFFF" />
        </TouchableOpacity>
        <TouchableOpacity
          style={styles.summaryIcon}
          onPress={toggleOcultarTotal}
          accessibilityRole="button"
          accessibilityLabel={ocultarTotal ? "Mostrar total" : "Ocultar total"}
        >
          <Ionicons
            name={ocultarTotal ? "eye-off-outline" : "eye-outline"}
            size={23}
            color="#FFFFFF"
          />
        </TouchableOpacity>
      </View>
    </LinearGradient>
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
        <CategoryFilter
          categorias={PAYMENT_METHODS}
          counts={conteoPorMedio}
          selectedIds={mediosFiltroIds}
          onChange={setMediosFiltroIds}
          wide={isDesktopLayout}
          style={styles.filterTrigger}
          label="Medios de pago"
          searchable={false}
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
      <CategoryChips
        categorias={PAYMENT_METHODS}
        selectedIds={mediosFiltroIds}
        onRemove={(id) =>
          setMediosFiltroIds((prev) => prev.filter((item) => item !== id))
        }
        style={styles.chipsWrap}
      />
      <TouchableOpacity
        style={styles.sectionHeader}
        onPress={() => setMesActualAbierto((abierto) => !abierto)}
        accessibilityRole="button"
        accessibilityState={{ expanded: mesActualAbierto }}
      >
        <View style={styles.sectionHeaderText}>
          <Text style={styles.sectionHeaderTitle} numberOfLines={1}>
            {hayFiltros
              ? `Resultados en ${getMonthLabel(mesActualKey)}`
              : `Gastos de ${getMonthLabel(mesActualKey)}`}
          </Text>
          <Text style={styles.sectionHeaderMeta}>
            {gastosFiltrados.length}{" "}
            {gastosFiltrados.length === 1 ? "gasto" : "gastos"}
          </Text>
        </View>
        <Ionicons
          name={mesActualAbierto ? "chevron-up" : "chevron-down"}
          size={20}
          color="#94A3B8"
        />
      </TouchableOpacity>
    </>
  );

  const toggleMes = (key: string) =>
    setMesesAbiertos((prev) =>
      prev.includes(key) ? prev.filter((item) => item !== key) : [...prev, key],
    );

  // Meses anteriores agrupados; respetan la búsqueda y el filtro de categorías.
  const mesesHistorial = (() => {
    const grupos: Record<string, Transaction[]> = {};
    [...gastosFuturos, ...historial]
      .filter(coincideFiltros)
      .forEach((gasto) => {
        const key = gasto.date.slice(0, 7);
        if (!grupos[key]) grupos[key] = [];
        grupos[key].push(gasto);
      });
    return Object.keys(grupos)
      .sort()
      .reverse()
      .map((key) => ({
        key,
        items: grupos[key],
        total: grupos[key].reduce((acc, g) => acc + Number(g.amount), 0),
      }));
  })();

  const totalesPorMes: Record<string, number> = {};
  historial.forEach((g) => {
    const key = g.date.slice(0, 7);
    if (key < mesActualKey)
      totalesPorMes[key] = (totalesPorMes[key] || 0) + Number(g.amount);
  });
  totalesPorMes[mesActualKey] = listaGastos.reduce(
    (acc, g) => acc + Number(g.amount),
    0,
  );
  const ultimosMeses = Object.keys(totalesPorMes)
    .sort()
    .slice(-6)
    .map((key) => ({
      key,
      label: [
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
      ][Number(key.slice(5, 7)) - 1],
      value: totalesPorMes[key],
    }));

  const historialSection =
    mesesHistorial.length === 0 ? null : (
      <View style={styles.historyContainer}>
        <Text style={styles.historyTitle}>Otros meses</Text>
        {mesesHistorial.map(({ key, items, total }) => {
          const abierto = hayFiltros || mesesAbiertos.includes(key);
          return (
            <View key={key} style={styles.monthGroup}>
              <TouchableOpacity
                style={styles.monthGroupHeader}
                onPress={() => toggleMes(key)}
                accessibilityRole="button"
                accessibilityState={{ expanded: abierto }}
              >
                <View style={styles.sectionHeaderText}>
                  <Text style={styles.monthGroupTitle}>
                    {getMonthLabel(key)}
                  </Text>
                  <Text style={styles.sectionHeaderMeta}>
                    {items.length} {items.length === 1 ? "gasto" : "gastos"}
                  </Text>
                </View>
                <Text style={styles.monthGroupTotal}>
                  ${total.toLocaleString("es-AR")}
                </Text>
                <Ionicons
                  name={abierto ? "chevron-up" : "chevron-down"}
                  size={20}
                  color="#94A3B8"
                />
              </TouchableOpacity>
              {abierto
                ? items.map((item) => (
                    <View key={item.id}>{renderItem({ item })}</View>
                  ))
                : null}
            </View>
          );
        })}
      </View>
    );

  return (
    <SafeAreaView style={styles.container}>
      {isDesktopLayout ? (
        <ScrollView
          showsVerticalScrollIndicator
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.desktopScroll}
        >
          <View style={styles.desktopLayout}>
            {summaryCard}
            <View style={styles.desktopRow}>
              <View style={styles.desktopLeft}>
                {chartPanel}
                <View>
                  {categoryFilters}
                  {mesActualAbierto ? (
                    gastosFiltrados.length === 0 ? (
                      <Text style={styles.emptyText}>
                        No se encontraron transacciones.
                      </Text>
                    ) : (
                      gastosFiltrados.map((item) => (
                        <View key={item.id}>{renderItem({ item })}</View>
                      ))
                    )
                  ) : null}
                  {historialSection}
                </View>
              </View>
              <View style={styles.desktopRight}>
                {fixedCard}
                {creditSummary}
                <View style={styles.chartContainer}>
                  <Text style={styles.chartTitle}>Últimos meses</Text>
                  <View style={styles.fullWidth}>
                    <MonthlyBarChart
                      data={ultimosMeses}
                      selectedKey={mesActualKey}
                      onSelect={() => {}}
                    />
                  </View>
                </View>
              </View>
            </View>
          </View>
        </ScrollView>
      ) : (
        <FlatList
          data={mesActualAbierto ? gastosFiltrados : []}
          keyExtractor={(item) => item.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listPadding}
          ListHeaderComponent={
            <View style={styles.headerContainer}>
              {profileHeader}
              {summaryCard}
              {fixedCard}
              {chartPanel}
              {creditSummary}
              {categoryFilters}
            </View>
          }
          renderItem={renderItem}
          ListEmptyComponent={
            mesActualAbierto ? (
              <Text style={styles.emptyText}>
                No se encontraron transacciones.
              </Text>
            ) : null
          }
          ListFooterComponent={historialSection}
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
            setPaymentDueMonth("");
            setPaymentMethod("");
            setInstallments(1);
            setFixedExpenseSeleccionado(null);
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
          setPaymentMethod("");
          setInstallments(1);
          setFixedExpenseSeleccionado(null);
        }}
        onSave={agregarGasto}
        title={
          editingExpenseId
            ? "Editar Gasto"
            : fixedExpenseSeleccionado
              ? "Cargar gasto fijo"
              : "Nuevo Gasto"
        }
        saveLabel={editingExpenseId ? "Actualizar" : "Guardar"}
        description={description}
        setDescription={setDescription}
        amount={amount}
        setAmount={setAmount}
        date={date}
        setDate={setDate}
        categorias={categoriasFormulario}
        selectedCategoryId={selectedCategoryId}
        setSelectedCategoryId={setSelectedCategoryId}
        showDatePicker={showDatePicker}
        setShowDatePicker={setShowDatePicker}
        paymentMethod={paymentMethod}
        setPaymentMethod={setPaymentMethod}
        installments={installments}
        setInstallments={setInstallments}
        cardBrands={tiposTarjeta}
        fixedLabel={fixedExpenseSeleccionado?.description}
        fixedCategoryLabel={
          fixedExpenseSeleccionado
            ? fixedItems.find((item) => item.id === fixedExpenseSeleccionado.id)
                ?.categoryLabel
            : undefined
        }
        showCardFields={showCardFields}
        cardBrand={cardBrand}
        setCardBrand={setCardBrand}
        paymentDueMonth={paymentDueMonth}
        setPaymentDueMonth={setPaymentDueMonth}
      />

      <ModalGastosFijos
        visible={modalFijosVisible}
        onClose={() => setModalFijosVisible(false)}
        items={fixedItems.map((item) => ({
          id: item.id,
          description: item.description,
          categoryLabel: item.categoryLabel,
        }))}
        categorias={categoriasFormulario}
        onAdd={agregarGastoFijo}
        onDelete={quitarGastoFijo}
        onAddSuggested={agregarGastosFijosSugeridos}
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
  container: {
    flex: 1,
    backgroundColor: "#0B1019",
  },

  centerAll: {
    justifyContent: "center",
    alignItems: "center",
  },

  listPadding: {
    padding: 20,
    paddingBottom: 100,
    width: "100%",
    maxWidth: DesktopMaxWidth,
    alignSelf: "center",
  },

  desktopLayout: {
    width: "100%",
    maxWidth: "100%",
    alignSelf: "center",
    gap: 16,
    paddingHorizontal: 24,
    paddingTop: 16,
  },
  desktopRow: { flexDirection: "row", alignItems: "flex-start", gap: 16 },
  desktopLeft: { flex: 1.5, minWidth: 0, gap: 16 },
  desktopRight: { flex: 1, minWidth: 0, gap: 16 },
  donutRow: {
    width: "100%",
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "center",
    gap: 20,
  },
  donutRowMobile: {
    gap: 12,
  },
  donutRowDesktop: {
    justifyContent: "flex-start",
    gap: 28,
  },
  leyendaPct: {
    color: "#F8FAFC",
    fontWeight: "700",
    marginLeft: "auto",
    paddingLeft: 6,
  },
  fullWidth: { width: "100%" },

  desktopScroll: {
    flexGrow: 1,
    paddingBottom: 100,
  },

  headerContainer: {
    marginBottom: 10,
  },

  // HEADER
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },

  profileIdentity: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },

  profileAvatar: {
    width: 46,
    height: 46,
    borderRadius: 23,
  },

  profileAvatarFallback: {
    width: 46,
    height: 46,
    borderRadius: 23,
    backgroundColor: "#2A3445",
    justifyContent: "center",
    alignItems: "center",
  },

  profileAvatarInitial: {
    color: "#F8FAFC",
    fontSize: 18,
    fontWeight: "bold",
  },

  profileText: {
    marginLeft: 12,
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
    marginTop: 3,
  },

  headerMonth: {
    color: "#94A3B8",
    fontSize: 13,
    fontWeight: "600",
    textTransform: "capitalize",
    marginLeft: 12,
  },

  // TARJETA DE RESUMEN
  summaryCard: {
    borderRadius: 22,
    padding: 16,
    marginBottom: 16,
    overflow: "hidden",
    shadowColor: "#0E7490",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.22,
    shadowRadius: 16,
    elevation: 6,
    borderWidth: 1,
    borderColor: "#2A3445",
  },
  summaryContent: {
    zIndex: 2,
  },
  summaryWave: {
    position: "absolute",
    left: "-20%",
    width: "140%",
    height: 90,
    borderRadius: 999,
  },
  summaryWaveGradient: {
    flex: 1,
    borderRadius: 999,
  },
  summaryWaveOne: {
    top: 22,
    transform: [{ rotate: "-7deg" }],
  },
  summaryWaveTwo: {
    top: 58,
    transform: [{ rotate: "5deg" }],
  },
  summaryWaveThree: {
    top: 96,
    transform: [{ rotate: "-3deg" }],
  },
  summaryWaveFour: {
    top: 118,
    transform: [{ rotate: "8deg" }],
  },
  summaryGlow: {
    position: "absolute",
    width: 220,
    height: 220,
    borderRadius: 110,
    top: -150,
    right: -70,
    backgroundColor: "#4F8CFF",
  },
  summaryShimmer: {
    position: "absolute",
    width: 55,
    height: 260,
    top: -70,
    left: "42%",
    borderRadius: 40,
    backgroundColor: "rgba(207,250,254,0.10)",
  },

  summaryTop: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
  },

  summaryEyebrow: {
    color: "#CFFAFE",
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 1.4,
  },

  summaryMonth: {
    color: "#FFFFFF",
    fontSize: 14,
    fontWeight: "600",
    marginTop: 5,
    textTransform: "capitalize",
  },

  summaryIcon: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "rgba(255,255,255,0.16)",
    alignItems: "center",
    justifyContent: "center",
  },

  summaryLabel: {
    color: "#CFFAFE",
    fontSize: 13,
    marginTop: 8,
  },

  summaryAmount: {
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "800",
    marginTop: 5,
  },

  // GRÁFICO
  chartContainer: {
    backgroundColor: "#171E2B",
    borderRadius: 24,
    padding: 24,
    alignItems: "center",
    justifyContent: "center",
    marginBottom: 24,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.10)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 8 },
    shadowOpacity: 0.16,
    shadowRadius: 14,
    elevation: 4,
  },
  chartContainerMobile: {
    paddingHorizontal: 16,
    paddingVertical: 20,
  },
  chartHeader: {
    width: "100%",
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
  },
  chartHeaderText: {
    flex: 1,
  },

  refreshButtonBusy: { opacity: 0.5 },

  variationBox: {
    minHeight: 44,
    maxWidth: 150,
    borderRadius: 14,
    paddingHorizontal: 12,
    paddingVertical: 6,
    backgroundColor: "rgba(15,23,42,0.4)",
    alignItems: "flex-end",
    justifyContent: "center",
  },
  variationAmount: { fontSize: 16, fontWeight: "800" },
  variationCaption: {
    color: "#CFFAFE",
    fontSize: 10,
    fontWeight: "600",
    marginTop: 1,
    textTransform: "capitalize",
  },

  summaryAmountRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 8,
    marginTop: 2,
  },
  summaryAmountValue: {
    flex: 1,
    minWidth: 0,
    color: "#FFFFFF",
    fontSize: 30,
    fontWeight: "800",
  },

  summaryLabelRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: 10,
  },

  centerLabel: {
    justifyContent: "center",
    alignItems: "center",
  },

  centerLabelValue: {
    fontSize: 22,
    fontWeight: "bold",
    color: "#F8FAFC",
  },

  centerLabelText: {
    fontSize: 14,
    color: "#94A3B8",
  },

  leyendaContainer: {
    justifyContent: "center",
    gap: 12,
    flexDirection: "column",
    flexWrap: "nowrap",
    minWidth: 150,
    marginTop: 0,
  },
  leyendaContainerMobile: {
    width: "100%",
    minWidth: 0,
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    justifyContent: "space-between",
    columnGap: 8,
    rowGap: 10,
    marginTop: 4,
  },

  leyendaItem: {
    flexDirection: "row",
    alignItems: "center",
  },
  leyendaItemMobile: {
    width: "48%",
  },

  colorIndicatorSmall: {
    width: 8,
    height: 8,
    borderRadius: 4,
    marginRight: 6,
  },

  leyendaText: {
    color: "#94A3B8",
    fontSize: 12,
    flexShrink: 1,
  },

  // BUSCADOR Y FILTROS
  searchInput: {
    backgroundColor: "#171E2B",
    color: "#F8FAFC",
    padding: 16,
    borderRadius: 15,
    fontSize: 15,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.15)",
  },

  filterRow: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    gap: 8,
    marginBottom: 12,
  },

  filterTrigger: {
    backgroundColor: "#1E2736",
  },

  clearFiltersBtn: {
    marginLeft: "auto",
    height: 44,
    justifyContent: "center",
    paddingHorizontal: 8,
  },

  clearFiltersText: {
    color: "#22D3EE",
    fontSize: 14,
    fontWeight: "600",
  },

  chipsWrap: {
    marginBottom: 16,
  },

  // RESUMEN DE TARJETAS
  cardSummary: {
    backgroundColor: "#171E2B",
    borderRadius: 18,
    padding: 18,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.10)",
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
    color: "#22D3EE",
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
    borderTopColor: "#2A3445",
    marginTop: 8,
    paddingTop: 10,
  },

  cardDueText: {
    color: "#FBBF24",
    fontSize: 13,
    lineHeight: 20,
  },

  // TÍTULOS Y TRANSACCIONES
  sectionTitle: {
    fontSize: 20,
    fontWeight: "700",
    color: "#F8FAFC",
    marginBottom: 16,
  },

  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: 12,
    marginBottom: 16,
  },
  sectionHeaderText: { flex: 1 },
  sectionHeaderTitle: { fontSize: 20, fontWeight: "700", color: "#F8FAFC" },
  sectionHeaderMeta: { fontSize: 13, color: "#94A3B8", marginTop: 2 },
  historyContainer: { marginTop: 12 },
  historyTitle: {
    fontSize: 14,
    fontWeight: "700",
    color: "#94A3B8",
    textTransform: "uppercase",
    letterSpacing: 0.6,
    marginBottom: 12,
  },
  monthGroup: { marginBottom: 8 },
  monthGroupHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    backgroundColor: "#171E2B",
    borderRadius: 16,
    paddingVertical: 14,
    paddingHorizontal: 16,
    marginBottom: 12,
  },
  monthGroupTitle: { fontSize: 16, fontWeight: "700", color: "#F8FAFC" },
  monthGroupTotal: { fontSize: 15, fontWeight: "700", color: "#F8FAFC" },
  emptyText: {
    color: "#94A3B8",
    textAlign: "center",
    marginTop: 20,
  },

  card: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#171E2B",
    padding: 18,
    borderRadius: 18,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: "rgba(148,163,184,0.10)",
    shadowColor: "#000",
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.12,
    shadowRadius: 8,
    elevation: 2,
  },

  cardLeft: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
    // Permite que el texto se achique o se corte en vez de empujar el monto fuera de la tarjeta.
    minWidth: 0,
  },

  cardTextContainer: {
    flex: 1,
    minWidth: 0,
    paddingRight: 8,
  },

  colorIndicator: {
    width: 11,
    height: 34,
    borderRadius: 8,
    marginRight: 14,
  },

  cardTitle: {
    fontSize: 15,
    fontWeight: "700",
    color: "#F8FAFC",
    marginBottom: 6,
  },

  cardSubtitle: {
    fontSize: 12,
    color: "#94A3B8",
    textTransform: "capitalize",
  },

  cardRight: {
    flexDirection: "row",
    alignItems: "center",
    flexShrink: 0,
  },

  cardAmount: {
    fontSize: 15,
    fontWeight: "800",
    color: "#FB7185",
    marginRight: 12,
  },

  deleteBtn: {
    backgroundColor: "rgba(251,113,133,0.12)",
    width: 36,
    height: 36,
    borderRadius: 12,
    justifyContent: "center",
    alignItems: "center",
  },

  // BOTONES FLOTANTES
  fabContainer: {
    position: "absolute",
    bottom: 24,
    right: 24,
    alignItems: "center",
    flexDirection: "row-reverse",
    gap: 2,
    padding: 4,
    borderRadius: 40,
    backgroundColor: "#13C7C1",
  },

  fab: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#0891B2",
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    backgroundColor: "#13C7C1",
    elevation: 0,
    shadowOpacity: 0,
  },

  fabIcon: {
    fontSize: 32,
    color: "#FFF",
    lineHeight: 36,
  },

  fabVoice: {
    width: 60,
    height: 60,
    borderRadius: 30,
    justifyContent: "center",
    alignItems: "center",
    shadowColor: "#8B5CF6",
    shadowOffset: { width: 0, height: 4 },
    shadowRadius: 8,
    backgroundColor: "#1FCF9B",
    elevation: 0,
    shadowOpacity: 0,
  },

  fabRecording: {
    backgroundColor: "#EF4444",
    transform: [{ scale: 1.1 }],
  },

  voiceStatusBadge: {
    position: "absolute",
    right: 0,
    bottom: 76,
    backgroundColor: "#1E2736",
    borderWidth: 1,
    borderColor: "#2A3445",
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

  // MODALES
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    padding: 20,
  },

  keyboardAvoiding: {
    width: "100%",
    alignItems: "center",
  },

  modalContent: {
    backgroundColor: "#171E2B",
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
    backgroundColor: "#0B1019",
    color: "#F8FAFC",
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    fontSize: 16,
  },

  datePickerBtn: {
    backgroundColor: "#0B1019",
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#2A3445",
  },

  datePickerText: {
    color: "#F8FAFC",
    fontSize: 16,
    fontWeight: "500",
  },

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
    backgroundColor: "#0B1019",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#2A3445",
  },

  chipActive: {
    backgroundColor: "#0891B2",
    borderColor: "#0891B2",
  },

  chipText: {
    color: "#94A3B8",
    fontSize: 14,
    fontWeight: "500",
  },

  chipTextActive: {
    color: "#FFF",
    fontWeight: "bold",
  },

  modalButtons: {
    flexDirection: "row",
    gap: 12,
    marginTop: 8,
  },

  btn: {
    flex: 1,
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },

  btnCancel: {
    backgroundColor: "#2A3445",
  },

  btnSave: {
    backgroundColor: "#0891B2",
  },

  btnTextCancel: {
    color: "#F8FAFC",
    fontWeight: "600",
  },

  btnTextSave: {
    color: "#FFF",
    fontWeight: "bold",
  },

  // DETALLE DEL GASTO
  detailBox: {
    backgroundColor: "#0B1019",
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
    borderBottomColor: "#1E2736",
  },

  detailLabel: {
    fontSize: 14,
    color: "#94A3B8",
    fontWeight: "500",
  },

  detailValue: {
    fontSize: 15,
    color: "#F8FAFC",
    fontWeight: "600",
    maxWidth: "65%",
    textAlign: "right",
  },

  btnCerrar: {
    backgroundColor: "#0891B2",
    padding: 16,
    borderRadius: 12,
    alignItems: "center",
  },

  btnCerrarText: {
    color: "#FFF",
    fontWeight: "bold",
    fontSize: 16,
  },
  chartTitle: {
    color: "#F8FAFC",
    fontSize: 17,
    fontWeight: "700",
    alignSelf: "flex-start",
    marginBottom: 5,
  },

  chartSubtitle: {
    color: "#94A3B8",
    fontSize: 12,
    alignSelf: "flex-start",
    marginBottom: 18,
  },
});
