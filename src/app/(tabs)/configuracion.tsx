import { Ionicons } from "@expo/vector-icons";
import { useFocusEffect } from "@react-navigation/native";
import { router } from "expo-router";
import { useCallback, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import { supabase } from "../../../supabase";
import CardTypesSection from "../../components/CardTypesSection";
import ModalCategoria, {
  CategoryFormValue,
} from "../../components/ModalCategoria";
import ModalConfirmarEliminacion from "../../components/ModalConfirmarEliminacion";
import { DesktopMaxWidth } from "../../constants/theme";
import { isIphonePwa } from "../../utils/ambientBackground";
import { showAlert } from "../../hooks/useVoiceExpense";

interface Category {
  id: string;
  name: string;
  icon: string | null;
  type?: string;
  user_id?: string | null;
  is_active?: boolean | null;
}

const normalizeCategoryName = (name: string) =>
  name
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .toLowerCase();

export default function ConfiguracionScreen() {
  const { width } = useWindowDimensions();
  const isDesktopLayout = Platform.OS === "web" && width >= 900;
  const iphonePwa = isIphonePwa();
  const [loading, setLoading] = useState(true);
  const [categories, setCategories] = useState<Category[]>([]);
  const [accountName, setAccountName] = useState("");
  const [accountEmail, setAccountEmail] = useState("");
  const [accountCreatedAt, setAccountCreatedAt] = useState("");
  const [accountAvatarUrl, setAccountAvatarUrl] = useState("");
  const [activeTab, setActiveTab] = useState<"categorias" | "tarjetas">(
    "categorias",
  );
  const [categoryModalVisible, setCategoryModalVisible] = useState(false);
  const [categoryEditing, setCategoryEditing] =
    useState<CategoryFormValue | null>(null);
  const [categoryToDelete, setCategoryToDelete] = useState<Category | null>(
    null,
  );
  const [deleteModalVisible, setDeleteModalVisible] = useState(false);
  const [logoutModalVisible, setLogoutModalVisible] = useState(false);

  const cargarConfiguracion = useCallback(async () => {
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
      setAccountEmail(user.email || "");
      setAccountCreatedAt(
        user.created_at
          ? new Date(user.created_at).toLocaleDateString("es-AR", {
              day: "2-digit",
              month: "long",
              year: "numeric",
            })
          : "",
      );

      const [categoriesRes, hiddenRes] = await Promise.all([
        supabase.from("categories").select("*"),
        supabase
          .from("hidden_categories")
          .select("category_id")
          .eq("user_id", user.id),
      ]);

      if (categoriesRes.error) throw categoriesRes.error;

      const hiddenIds =
        hiddenRes.error?.code === "PGRST205"
          ? []
          : (hiddenRes.data || []).map((item) => item.category_id);

      const visibleCategories = (categoriesRes.data || []).filter(
        (category: Category) =>
          category.is_active !== false &&
          (!category.user_id || category.user_id === user.id) &&
          !hiddenIds.includes(category.id),
      );

      const deduplicated = new Map<string, Category>();
      visibleCategories.forEach((category: Category) => {
        const key = normalizeCategoryName(category.name);
        const current = deduplicated.get(key);
        if (
          !current ||
          (!!category.user_id &&
            category.user_id === user.id &&
            (!current.user_id || current.user_id !== user.id))
        ) {
          deduplicated.set(key, category);
        }
      });

      setCategories(
        Array.from(deduplicated.values()).sort((a, b) =>
          a.name.localeCompare(b.name),
        ),
      );
    } catch (error: any) {
      showAlert("Error cargando configuración", error.message);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      cargarConfiguracion();
    }, [cargarConfiguracion]),
  );

  const cerrarSesion = async () => {
    setLogoutModalVisible(false);
    await supabase.auth.signOut();
    router.replace("/login");
  };

  const pedirConfirmacionCerrarSesion = () => {
    setLogoutModalVisible(true);
  };

  const abrirNuevaCategoria = () => {
    setCategoryEditing(null);
    setCategoryModalVisible(true);
  };

  const abrirEditarCategoria = (category: Category) => {
    setCategoryEditing({
      id: category.id,
      name: category.name,
      icon: category.icon || "",
    });
    setCategoryModalVisible(true);
  };

  const guardarCategoria = async (value: CategoryFormValue) => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      if (value.id) {
        const existing = categories.find(
          (category) => category.id === value.id,
        );
        const isGlobal = !existing?.user_id;

        if (isGlobal) {
          const insertResult = await supabase
            .from("categories")
            .insert([
              {
                name: value.name,
                icon: value.icon || null,
                type: "expense",
                user_id: user.id,
              },
            ])
            .select("*")
            .single();

          if (insertResult.error) throw insertResult.error;

          await supabase
            .from("hidden_categories")
            .insert([
              { user_id: user.id, category_id: existing?.id as string },
            ]);

          await supabase
            .from("transactions")
            .update({ category_id: insertResult.data.id })
            .eq("user_id", user.id)
            .eq("category_id", existing?.id);

          setCategories((previous) =>
            previous
              .filter((category) => category.id !== value.id)
              .concat(insertResult.data as Category)
              .sort((a, b) => a.name.localeCompare(b.name)),
          );
        } else {
          const updateResult = await supabase
            .from("categories")
            .update({ name: value.name, icon: value.icon || null })
            .eq("id", value.id)
            .eq("user_id", user.id)
            .select("*")
            .single();

          if (updateResult.error) throw updateResult.error;
          setCategories((previous) =>
            previous
              .map((category) =>
                category.id === value.id
                  ? (updateResult.data as Category)
                  : category,
              )
              .sort((a, b) => a.name.localeCompare(b.name)),
          );
        }
      } else {
        const insertResult = await supabase
          .from("categories")
          .insert([
            {
              name: value.name,
              icon: value.icon || null,
              type: "expense",
              user_id: user.id,
              is_active: true,
            },
          ])
          .select("*")
          .single();

        if (insertResult.error) throw insertResult.error;
        setCategories((previous) =>
          [...previous, insertResult.data as Category].sort((a, b) =>
            a.name.localeCompare(b.name),
          ),
        );
      }

      setCategoryModalVisible(false);
      setCategoryEditing(null);
    } catch (error: any) {
      showAlert("Error con la categoría", error.message);
    }
  };

  const confirmarEliminarCategoria = (category: Category) => {
    setCategoryToDelete(category);
    setDeleteModalVisible(true);
  };

  const eliminarCategoria = async () => {
    if (!categoryToDelete) return;

    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      if (categoryToDelete.user_id === user.id) {
        const { error } = await supabase
          .from("categories")
          .update({ is_active: false })
          .eq("id", categoryToDelete.id)
          .eq("user_id", user.id);
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("hidden_categories")
          .insert([{ user_id: user.id, category_id: categoryToDelete.id }]);
        if (error?.code !== "23505" && error) throw error;
      }

      setCategories((previous) =>
        previous.filter((category) => category.id !== categoryToDelete.id),
      );
    } catch (error: any) {
      showAlert("Error al eliminar", error.message);
    } finally {
      setDeleteModalVisible(false);
      setCategoryToDelete(null);
    }
  };

  if (loading) {
    return (
      <View style={[styles.container, styles.center]}>
        <ActivityIndicator size="large" color="#0891B2" />
      </View>
    );
  }

  const tabs = (
    <View style={styles.tabs}>
      {[
        { id: "categorias", label: "Categorías", icon: "pricetags-outline" },
        { id: "tarjetas", label: "Tipos de tarjeta", icon: "card-outline" },
      ].map((tab) => {
        const activa = activeTab === tab.id;
        return (
          <TouchableOpacity
            key={tab.id}
            style={[styles.tab, activa && styles.tabActive]}
            onPress={() => setActiveTab(tab.id as "categorias" | "tarjetas")}
            accessibilityRole="tab"
            accessibilityState={{ selected: activa }}
          >
            <Ionicons
              name={tab.icon as keyof typeof Ionicons.glyphMap}
              size={17}
              color={activa ? "#FFFFFF" : "#94A3B8"}
            />
            <Text style={[styles.tabText, activa && styles.tabTextActive]}>
              {tab.label}
            </Text>
          </TouchableOpacity>
        );
      })}
    </View>
  );

  return (
    <SafeAreaView
      style={[styles.container, iphonePwa && styles.ambientContainer]}
    >
      {isDesktopLayout ? (
        <View style={styles.desktopLayout}>
          <View style={styles.desktopProfile}>
            <Text style={styles.title}>Configuración</Text>
            <View style={styles.accountCard}>
              {accountAvatarUrl ? (
                <Image
                  source={{ uri: accountAvatarUrl }}
                  style={styles.accountAvatarImage}
                />
              ) : (
                <View style={styles.accountAvatar}>
                  <Text style={styles.accountAvatarInitial}>
                    {accountName.charAt(0).toUpperCase() || "U"}
                  </Text>
                </View>
              )}
              <View style={styles.accountInfo}>
                <Text style={styles.accountName}>{accountName}</Text>
                <Text style={styles.accountLabel}>Correo</Text>
                <Text style={styles.accountValue}>{accountEmail}</Text>
                <Text style={styles.accountLabel}>Fecha de registro</Text>
                <Text style={styles.accountValue}>{accountCreatedAt}</Text>
              </View>
            </View>
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={pedirConfirmacionCerrarSesion}
            >
              <Ionicons name="log-out-outline" size={20} color="#EF4444" />
              <Text style={styles.logoutText}>Cerrar sesión</Text>
            </TouchableOpacity>
          </View>

          <View style={styles.desktopCategories}>
            {tabs}
            {activeTab === "tarjetas" ? (
              <ScrollView showsVerticalScrollIndicator>
                <CardTypesSection />
              </ScrollView>
            ) : (
              <>
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Categorías</Text>
                  <TouchableOpacity
                    style={styles.addButton}
                    onPress={abrirNuevaCategoria}
                    accessibilityLabel="Nueva categoría"
                  >
                    <Ionicons name="add" size={22} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
                <FlatList
                  data={categories}
                  keyExtractor={(category) => category.id}
                  showsVerticalScrollIndicator
                  contentContainerStyle={styles.desktopCategoryList}
                  renderItem={({ item }) => (
                    <View style={styles.categoryRow}>
                      <View style={styles.categoryInfo}>
                        <Text style={styles.categoryIcon}>
                          {item.icon || "📝"}
                        </Text>
                        <View>
                          <Text style={styles.categoryName}>{item.name}</Text>
                          <Text style={styles.categoryType}>
                            {item.user_id ? "Personal" : "General"}
                          </Text>
                        </View>
                      </View>
                      <View style={styles.categoryActions}>
                        <TouchableOpacity
                          style={styles.iconButton}
                          onPress={() => abrirEditarCategoria(item)}
                          accessibilityLabel={`Editar categoría ${item.name}`}
                        >
                          <Ionicons name="pencil" size={17} color="#0891B2" />
                        </TouchableOpacity>
                        <TouchableOpacity
                          style={[styles.iconButton, styles.deleteButton]}
                          onPress={() => confirmarEliminarCategoria(item)}
                          accessibilityLabel={`Eliminar categoría ${item.name}`}
                        >
                          <Ionicons name="trash" size={17} color="#EF4444" />
                        </TouchableOpacity>
                      </View>
                    </View>
                  )}
                />
              </>
            )}
          </View>
        </View>
      ) : (
        <FlatList
          data={activeTab === "categorias" ? categories : []}
          keyExtractor={(category) => category.id}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.list}
          ListHeaderComponent={
            <>
              <Text style={styles.title}>Configuración</Text>
              <View style={styles.accountCard}>
                {accountAvatarUrl ? (
                  <Image
                    source={{ uri: accountAvatarUrl }}
                    style={styles.accountAvatarImage}
                  />
                ) : (
                  <View style={styles.accountAvatar}>
                    <Text style={styles.accountAvatarInitial}>
                      {accountName.charAt(0).toUpperCase() || "U"}
                    </Text>
                  </View>
                )}
                <View style={styles.accountInfo}>
                  <Text style={styles.accountName}>{accountName}</Text>
                  <Text style={styles.accountLabel}>Correo</Text>
                  <Text style={styles.accountValue}>{accountEmail}</Text>
                  <Text style={styles.accountLabel}>Fecha de registro</Text>
                  <Text style={styles.accountValue}>{accountCreatedAt}</Text>
                </View>
              </View>
              {tabs}
              {activeTab === "tarjetas" ? (
                <CardTypesSection />
              ) : (
                <View style={styles.sectionHeader}>
                  <Text style={styles.sectionTitle}>Categorías</Text>
                  <TouchableOpacity
                    style={styles.addButton}
                    onPress={abrirNuevaCategoria}
                    accessibilityLabel="Nueva categoría"
                  >
                    <Ionicons name="add" size={22} color="#FFFFFF" />
                  </TouchableOpacity>
                </View>
              )}
            </>
          }
          renderItem={({ item }) => (
            <View style={styles.categoryRow}>
              <View style={styles.categoryInfo}>
                <Text style={styles.categoryIcon}>{item.icon || "📝"}</Text>
                <View>
                  <Text style={styles.categoryName}>{item.name}</Text>
                  <Text style={styles.categoryType}>
                    {item.user_id ? "Personal" : "General"}
                  </Text>
                </View>
              </View>
              <View style={styles.categoryActions}>
                <TouchableOpacity
                  style={styles.iconButton}
                  onPress={() => abrirEditarCategoria(item)}
                  accessibilityLabel={`Editar categoría ${item.name}`}
                >
                  <Ionicons name="pencil" size={17} color="#0891B2" />
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.iconButton, styles.deleteButton]}
                  onPress={() => confirmarEliminarCategoria(item)}
                  accessibilityLabel={`Eliminar categoría ${item.name}`}
                >
                  <Ionicons name="trash" size={17} color="#EF4444" />
                </TouchableOpacity>
              </View>
            </View>
          )}
          ListFooterComponent={
            <TouchableOpacity
              style={styles.logoutButton}
              onPress={pedirConfirmacionCerrarSesion}
            >
              <Ionicons name="log-out-outline" size={20} color="#EF4444" />
              <Text style={styles.logoutText}>Cerrar sesión</Text>
            </TouchableOpacity>
          }
        />
      )}

      <ModalCategoria
        visible={categoryModalVisible}
        value={categoryEditing}
        onClose={() => {
          setCategoryModalVisible(false);
          setCategoryEditing(null);
        }}
        onSave={guardarCategoria}
      />

      <ModalConfirmarEliminacion
        visible={deleteModalVisible}
        onClose={() => {
          setDeleteModalVisible(false);
          setCategoryToDelete(null);
        }}
        onConfirm={eliminarCategoria}
        title="Eliminar categoría"
        message={
          categoryToDelete
            ? `¿Deseás eliminar "${categoryToDelete.name}"?`
            : "¿Deseás eliminar esta categoría?"
        }
      />

      <ModalConfirmarEliminacion
        visible={logoutModalVisible}
        onClose={() => setLogoutModalVisible(false)}
        onConfirm={cerrarSesion}
        title="Cerrar sesión"
        message="¿Deseás cerrar tu sesión en Mis Gastos?"
        confirmLabel="Cerrar sesión"
        cancelLabel="Cancelar"
      />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: "#111724" },
  ambientContainer: { backgroundColor: "transparent" },
  center: { justifyContent: "center", alignItems: "center" },
  desktopLayout: {
    flex: 1,
    width: "100%",
    maxWidth: "100%",
    alignSelf: "center",
    flexDirection: "row",
    gap: 16,
    paddingHorizontal: 24,
    paddingVertical: 16,
  },
  desktopProfile: {
    flex: 0.75,
    minWidth: 280,
  },
  desktopCategories: {
    flex: 1.25,
    minWidth: 360,
  },
  desktopCategoryList: {
    paddingBottom: 40,
  },
  list: {
    width: "100%",
    maxWidth: DesktopMaxWidth,
    alignSelf: "center",
    padding: 20,
    paddingBottom: 40,
  },
  title: {
    color: "#F8FAFC",
    fontSize: 28,
    fontWeight: "bold",
    marginBottom: 20,
  },
  accountCard: {
    flexDirection: "row",
    alignItems: "flex-start",
    backgroundColor: "#171E2B",
    borderRadius: 18,
    padding: 16,
    marginBottom: 24,
  },
  accountAvatar: {
    width: 54,
    height: 54,
    borderRadius: 27,
    backgroundColor: "#2A3445",
    justifyContent: "center",
    alignItems: "center",
    marginRight: 14,
  },
  accountAvatarImage: {
    width: 54,
    height: 54,
    borderRadius: 27,
    marginRight: 14,
  },
  accountAvatarInitial: {
    color: "#F8FAFC",
    fontSize: 22,
    fontWeight: "bold",
  },
  accountInfo: { flex: 1 },
  accountName: {
    color: "#F8FAFC",
    fontSize: 19,
    fontWeight: "bold",
    marginBottom: 10,
  },
  accountLabel: {
    color: "#94A3B8",
    fontSize: 12,
    marginTop: 4,
  },
  accountValue: {
    color: "#F8FAFC",
    fontSize: 14,
    fontWeight: "600",
  },
  tabs: {
    flexDirection: "row",
    backgroundColor: "#171E2B",
    borderRadius: 14,
    padding: 4,
    gap: 4,
    marginBottom: 16,
  },
  tab: {
    flex: 1,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: 6,
    paddingVertical: 10,
    borderRadius: 10,
  },
  tabActive: { backgroundColor: "#0891B2" },
  tabText: { color: "#94A3B8", fontSize: 14, fontWeight: "600" },
  tabTextActive: { color: "#FFFFFF" },
  sectionHeader: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    marginBottom: 12,
  },
  sectionTitle: {
    color: "#F8FAFC",
    fontSize: 20,
    fontWeight: "600",
  },
  addButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#0891B2",
    justifyContent: "center",
    alignItems: "center",
  },
  categoryRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#171E2B",
    borderRadius: 14,
    padding: 14,
    marginBottom: 10,
  },
  categoryInfo: {
    flexDirection: "row",
    alignItems: "center",
    flex: 1,
  },
  categoryIcon: { fontSize: 22, marginRight: 12 },
  categoryName: {
    color: "#F8FAFC",
    fontSize: 16,
    fontWeight: "600",
  },
  categoryType: { color: "#94A3B8", fontSize: 12, marginTop: 2 },
  categoryActions: { flexDirection: "row", gap: 8 },
  iconButton: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: "#2A3445",
    justifyContent: "center",
    alignItems: "center",
  },
  deleteButton: { backgroundColor: "#EF444420" },
  logoutButton: {
    height: 52,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    backgroundColor: "#EF444420",
    borderRadius: 14,
    marginTop: 20,
  },
  logoutText: {
    color: "#EF4444",
    fontSize: 15,
    fontWeight: "bold",
    marginLeft: 8,
  },
});
