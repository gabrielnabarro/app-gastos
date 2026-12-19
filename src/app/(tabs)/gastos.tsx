// src/app/(tabs)/gastos.tsx
import { Ionicons } from "@expo/vector-icons";
import { router } from "expo-router";
import { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  AppState,
  FlatList,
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
import ModalConfirmarEliminacion from "../../components/ModalConfirmarEliminacion";
import ModalDetalleGasto from "../../components/ModalDetalleGasto";
import ModalNuevoGasto from "../../components/ModalNuevoGasto";
import ModalCategoria, {
  CategoryFormValue,
} from "../../components/ModalCategoria";
import { DesktopMaxWidth } from "../../constants/theme";
import {
  getMonthBounds,
  getMonthKey,
  getMonthLabel,
} from "../../utils/month";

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
  category_id: string;
  payment_method_id: string | null;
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

export default function GastosScreen() {
  const { width } = useWindowDimensions();
  // En escritorio ubicamos los FAB fuera de la columna centrada (60px botón + 16px margen)
  const fabRightOffset =
    width > DesktopMaxWidth
      ? Math.max(24, (width - DesktopMaxWidth) / 2 - 76)
      : 24;

  const [listaGastos, setListaGastos] = useState<Transaction[]>([]);
  const [mesActualKey, setMesActualKey] = useState(() =>
    getMonthKey(new Date()),
  );
  const [categorias, setCategorias] = useState<Category[]>([]);
  const [loading, setLoading] = useState(true);

  const [modalNuevoVisible, setModalNuevoVisible] = useState(false);
  const [modalDetalleVisible, setModalDetalleVisible] = useState(false);
  const [modalEliminarVisible, setModalEliminarVisible] = useState(false);

  const [gastoAEliminar, setGastoAEliminar] = useState<string | null>(null);
  const [gastoSeleccionado, setGastoSeleccionado] =
    useState<Transaction | null>(null);
  const [searchQuery, setSearchQuery] = useState("");
  const [categoriaFiltroId, setCategoriaFiltroId] = useState("");

  const [description, setDescription] = useState("");
  const [amount, setAmount] = useState("");
  const [selectedCategoryId, setSelectedCategoryId] = useState("");
  const [date, setDate] = useState(new Date());
  const [showDatePicker, setShowDatePicker] = useState(false);
  const [editingExpenseId, setEditingExpenseId] = useState<string | null>(null);
  const [modalCategoriaVisible, setModalCategoriaVisible] = useState(false);
  const [categoriaEnEdicion, setCategoriaEnEdicion] =
    useState<CategoryFormValue | null>(null);
  const [categoriaAEliminar, setCategoriaAEliminar] =
    useState<Category | null>(null);
  const [modalEliminarCategoriaVisible, setModalEliminarCategoriaVisible] =
    useState(false);

  // 2. INICIALIZAMOS LA LÓGICA DE AUDIO E IA INYECTANDO LAS CATEGORÍAS
  const {
    isRecordingUI,
    isProcessingVoice,
    startRecording,
    stopRecordingAndProcess,
  } = useVoiceExpense(categorias);

  const webPressDownAt = useRef<number>(0);
  const webStartedOnPressIn = useRef(false);

  useEffect(() => {
    cargarDatosIniciales();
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
  }, []);

  const cargarDatosIniciales = async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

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
      setCategorias(categoriasVisibles);

      if (categoriasVisibles.length > 0) {
        setSelectedCategoryId(categoriasVisibles[0].id);
      }
    } catch (error: any) {
      showAlert("Error cargando datos", error.message);
    } finally {
      setLoading(false);
    }
  };

  // 3. FUNCIÓN PUENTE: Maneja el resultado del Hook y actualiza la UI
  const handleStopRecording = async () => {
    const result = await stopRecordingAndProcess();

    // Si Gemini devuelve datos válidos, rellenamos el formulario y abrimos el modal
    if (result) {
      setDescription(result.description);
      setAmount(result.amount);
      setDate(result.date);
      if (result.categoryId) setSelectedCategoryId(result.categoryId);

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

  const agregarGasto = async () => {
    if (!description || !amount || !selectedCategoryId) {
      showAlert(
        "Datos incompletos",
        "Por favor completa la descripción, monto y categoría.",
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
          category_id: selectedCategoryId,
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
            .map((gasto) =>
              gasto.id === editingExpenseId ? data : gasto,
            )
            .sort(
              (a, b) =>
                new Date(b.date).getTime() - new Date(a.date).getTime(),
            ),
        );
        setEditingExpenseId(null);
        setDescription("");
        setAmount("");
        setDate(new Date());
        setModalNuevoVisible(false);
        Keyboard.dismiss();
        return;
      }

      const nuevaTransaccion = {
        user_id: user.id,
        description,
        amount: parseFloat(amount),
        date: fechaDB,
        category_id: selectedCategoryId,
        payment_method_id: null,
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

  const cerrarSesion = async () => {
    await supabase.auth.signOut();
    router.replace("/login");
  };

  const editarGasto = () => {
    if (!gastoSeleccionado) return;
    setEditingExpenseId(gastoSeleccionado.id);
    setDescription(gastoSeleccionado.description);
    setAmount(String(gastoSeleccionado.amount));
    setDate(new Date(`${gastoSeleccionado.date}T00:00:00`));
    setSelectedCategoryId(gastoSeleccionado.category_id);
    setModalDetalleVisible(false);
    setModalNuevoVisible(true);
  };

  const abrirNuevaCategoria = () => {
    setCategoriaEnEdicion(null);
    setModalCategoriaVisible(true);
  };

  const abrirEditarCategoria = (categoria: Category) => {
    setCategoriaEnEdicion({
      id: categoria.id,
      name: categoria.name,
      icon: categoria.icon || "",
    });
    setModalCategoriaVisible(true);
  };

  const confirmarEliminarCategoria = (categoria: Category) => {
    setCategoriaAEliminar(categoria);
    setModalEliminarCategoriaVisible(true);
  };

  const ejecutarEliminacionCategoria = async () => {
    if (!categoriaAEliminar) return;

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const ownerId = (
        categoriaAEliminar as Category & { user_id?: string | null }
      ).user_id;

      if (ownerId === user.id) {
        const { error } = await supabase
          .from("categories")
          .update({ is_active: false })
          .eq("id", categoriaAEliminar.id)
          .eq("user_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("hidden_categories")
          .insert([
            { user_id: user.id, category_id: categoriaAEliminar.id },
          ]);
        if (error?.code !== "23505" && error) throw error;
      }

      setCategorias((prev) =>
        prev.filter((categoria) => categoria.id !== categoriaAEliminar.id),
      );
      if (categoriaFiltroId === categoriaAEliminar.id) {
        setCategoriaFiltroId("");
      }
    } catch (error: any) {
      showAlert("Error al eliminar", error.message);
    } finally {
      setModalEliminarCategoriaVisible(false);
      setCategoriaAEliminar(null);
    }
  };

  const guardarCategoria = async (value: CategoryFormValue) => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      if (value.id) {
        const existente = categorias.find((categoria) => categoria.id === value.id);
        const esGlobal =
          !(existente as Category & { user_id?: string | null }).user_id;

        if (esGlobal) {
          const payloadConUsuario = {
            name: value.name,
            icon: value.icon || null,
            type: "expense",
            user_id: user.id,
          };
          let insertResult = await supabase
            .from("categories")
            .insert([payloadConUsuario])
            .select("*")
            .single();

          if (insertResult.error?.code === "PGRST204") {
            const payloadSinUsuario = {
              name: payloadConUsuario.name,
              icon: payloadConUsuario.icon,
            };
            insertResult = await supabase
              .from("categories")
              .insert([payloadSinUsuario])
              .select("*")
              .single();
          }
          if (insertResult.error) throw insertResult.error;

          const nuevaCategoria = insertResult.data as Category & {
            user_id?: string | null;
          };
          await supabase
            .from("transactions")
            .update({ category_id: nuevaCategoria.id })
            .eq("user_id", user.id)
            .eq("category_id", value.id);

          setCategorias((prev) =>
            [...prev.filter((categoria) => categoria.id !== value.id), nuevaCategoria]
              .sort((a, b) => a.name.localeCompare(b.name)),
          );
          setListaGastos((prev) =>
            prev.map((gasto) =>
              gasto.category_id === value.id
                ? {
                    ...gasto,
                    category_id: nuevaCategoria.id,
                    categories: {
                      name: nuevaCategoria.name,
                      icon: nuevaCategoria.icon || "",
                    },
                  }
                : gasto,
            ),
          );
        } else {
          const payload = { name: value.name, icon: value.icon || null };
          const { data, error } = await supabase
            .from("categories")
            .update(payload)
            .eq("id", value.id)
            .select("*")
            .single();
          if (error) throw error;
          setCategorias((prev) =>
            prev
              .map((categoria) =>
                categoria.id === value.id ? (data as Category) : categoria,
              )
              .sort((a, b) => a.name.localeCompare(b.name)),
          );
        }
      } else {
        const payloadConUsuario = {
          name: value.name,
          icon: value.icon || null,
          type: "expense",
          user_id: user.id,
        };
        let insertResult = await supabase
          .from("categories")
          .insert([payloadConUsuario])
          .select("*")
          .single();

        if (insertResult.error?.code === "PGRST204") {
          const payloadSinUsuario = {
            name: payloadConUsuario.name,
            icon: payloadConUsuario.icon,
          };
          insertResult = await supabase
            .from("categories")
            .insert([payloadSinUsuario])
            .select("*")
            .single();
        }
        if (insertResult.error) throw insertResult.error;

        setCategorias((prev) =>
          [...prev, insertResult.data as Category].sort((a, b) =>
            a.name.localeCompare(b.name),
          ),
        );
      }

      setModalCategoriaVisible(false);
      setCategoriaEnEdicion(null);
    } catch (error: any) {
      showAlert("Error con la categoría", error.message);
    }
  };

  const gastosFiltrados = listaGastos.filter((gasto) => {
    if (categoriaFiltroId && gasto.category_id !== categoriaFiltroId) {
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

  return (
    <SafeAreaView style={styles.container}>
      <FlatList
        data={gastosFiltrados}
        keyExtractor={(item) => item.id}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.listPadding}
        ListHeaderComponent={
          <View style={styles.headerContainer}>
            <View style={styles.headerRow}>
              <Text style={styles.headerTitle}>
                Resumen de {getMonthLabel(mesActualKey)}
              </Text>
              <TouchableOpacity
                onPress={cerrarSesion}
                style={styles.logoutBtn}
              >
                <Text style={styles.logoutText}>Salir</Text>
              </TouchableOpacity>
            </View>
            <View style={styles.chartContainer}>
              <PieChart
                data={pieData}
                donut
                showGradient
                sectionAutoFocus
                radius={90}
                innerRadius={60}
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
            <TextInput
              style={styles.searchInput}
              placeholder="Buscar"
              placeholderTextColor="#94A3B8"
              value={searchQuery}
              onChangeText={setSearchQuery}
            />
            <View style={styles.categoryActions}>
              <Text style={styles.categoryActionsTitle}>Categorías</Text>
              <TouchableOpacity
                style={styles.categoryAddBtn}
                onPress={abrirNuevaCategoria}
                accessibilityLabel="Nueva categoría"
              >
                <Ionicons name="add" size={22} color="#FFFFFF" />
              </TouchableOpacity>
            </View>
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
                  <View key={categoria.id} style={styles.categoryTabGroup}>
                    <TouchableOpacity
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
                    <TouchableOpacity
                      style={styles.categoryEditBtn}
                      onPress={() => abrirEditarCategoria(categoria)}
                      accessibilityLabel={`Editar categoría ${categoria.name}`}
                    >
                      <Ionicons
                        name="pencil"
                        size={14}
                        color={activa ? "#FFFFFF" : "#94A3B8"}
                      />
                    </TouchableOpacity>
                    <TouchableOpacity
                      style={styles.categoryDeleteBtn}
                      onPress={() => confirmarEliminarCategoria(categoria)}
                      accessibilityLabel={`Eliminar categoría ${categoria.name}`}
                    >
                      <Ionicons
                        name="trash"
                        size={14}
                        color="#EF4444"
                      />
                    </TouchableOpacity>
                  </View>
                );
              })}
            </View>
            <Text style={styles.sectionTitle}>
              {searchQuery || categoriaFiltroId
                ? "Resultados de la búsqueda"
                : "Transacciones Recientes"}
            </Text>
          </View>
        }
        renderItem={renderItem}
        ListEmptyComponent={
          <Text style={styles.emptyText}>No se encontraron transacciones.</Text>
        }
      />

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
            if (categorias.length === 0) {
              showAlert(
                "Atención",
                "Debes crear categorías en tu base de datos primero.",
              );
              return;
            }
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
      />

      <ModalDetalleGasto
        visible={modalDetalleVisible}
        onClose={() => setModalDetalleVisible(false)}
        onEdit={editarGasto}
        gasto={gastoSeleccionado}
      />

      <ModalCategoria
        visible={modalCategoriaVisible}
        value={categoriaEnEdicion}
        onClose={() => {
          setModalCategoriaVisible(false);
          setCategoriaEnEdicion(null);
        }}
        onSave={guardarCategoria}
      />

      <ModalConfirmarEliminacion
        visible={modalEliminarCategoriaVisible}
        onClose={() => {
          setModalEliminarCategoriaVisible(false);
          setCategoriaAEliminar(null);
        }}
        onConfirm={ejecutarEliminacionCategoria}
        title="Eliminar categoría"
        message={
          categoriaAEliminar
            ? `¿Estás seguro de que deseas eliminar "${categoriaAEliminar.name}"?`
            : "¿Estás seguro de que deseas eliminar esta categoría?"
        }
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
  headerContainer: { marginBottom: 10 },
  headerRow: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 20,
  },
  headerTitle: {
    fontSize: 28,
    fontWeight: "bold",
    color: "#F8FAFC",
    flexShrink: 1,
  },
  logoutBtn: {
    backgroundColor: "#EF444420",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 12,
    marginLeft: 12,
  },
  logoutText: { color: "#EF4444", fontWeight: "bold", fontSize: 14 },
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
  categoryActions: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 10,
  },
  categoryActionsTitle: {
    color: "#94A3B8",
    fontSize: 14,
    fontWeight: "600",
  },
  categoryAddBtn: {
    width: 36,
    height: 36,
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#3B82F6",
    borderRadius: 18,
  },
  categoryTabsContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 8,
    paddingBottom: 20,
  },
  categoryTabGroup: {
    flexDirection: "row",
    alignItems: "center",
  },
  categoryTab: {
    height: 38,
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#1E293B",
    borderRadius: 19,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: "#334155",
  },
  categoryTabActive: {
    backgroundColor: "#3B82F6",
    borderColor: "#3B82F6",
  },
  categoryEditBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#334155",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: -8,
  },
  categoryDeleteBtn: {
    width: 30,
    height: 30,
    borderRadius: 15,
    backgroundColor: "#EF444420",
    alignItems: "center",
    justifyContent: "center",
    marginLeft: 4,
  },
  categoryTabIcon: { marginRight: 6, fontSize: 15 },
  categoryTabText: {
    color: "#94A3B8",
    fontSize: 14,
    fontWeight: "600",
  },
  categoryTabTextActive: { color: "#FFFFFF" },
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
