// src/components/CategoryFilter.tsx
import { useRef, useState } from "react";
import {
    Modal,
    Pressable,
    ScrollView,
    type StyleProp,
    StyleSheet,
    Text,
    TextInput,
    TouchableWithoutFeedback,
    useWindowDimensions,
    View,
    type ViewStyle,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";

export interface CategoryOption {
  id: string;
  name: string;
  icon: string | null;
}

interface CategoryFilterProps {
  categorias: CategoryOption[];
  /** Cantidad de gastos por category_id (para mostrar al costado). */
  counts: Record<string, number>;
  selectedIds: string[];
  onChange: (ids: string[]) => void;
  /** true: desplegable anclado al botón (web/tablet). false: bottom sheet (celular). */
  wide: boolean;
  /** Estilos extra para el botón (por ejemplo, otro color de fondo). */
  style?: StyleProp<ViewStyle>;
  /** Texto del botón y título del panel (por defecto "Categorías"). */
  label?: string;
  searchPlaceholder?: string;
  /** Muestra el buscador dentro del panel. Por defecto, según el tamaño de la lista. */
  searchable?: boolean;
}

const POPOVER_WIDTH = 300;

export default function CategoryFilter({
  categorias,
  counts,
  selectedIds,
  onChange,
  wide,
  style,
  label = "Categorías",
  searchPlaceholder = "Buscar categoría",
  searchable,
}: CategoryFilterProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const triggerRef = useRef<View>(null);
  const [open, setOpen] = useState(false);
  const [draft, setDraft] = useState<string[]>(selectedIds);
  const [query, setQuery] = useState("");
  const [anchor, setAnchor] = useState({ x: 0, y: 0 });

  const abrir = () => {
    setDraft(selectedIds);
    setQuery("");
    if (wide && triggerRef.current) {
      triggerRef.current.measureInWindow((x, y, _w, h) => {
        setAnchor({ x, y: y + h + 8 });
        setOpen(true);
      });
    } else {
      setOpen(true);
    }
  };

  const cerrar = () => setOpen(false);

  // En el desplegable (wide) el filtro se aplica en vivo; en el sheet, con "Aplicar".
  const actualizar = (ids: string[]) => {
    setDraft(ids);
    if (wide) onChange(ids);
  };

  const toggle = (id: string) =>
    actualizar(
      draft.includes(id) ? draft.filter((x) => x !== id) : [...draft, id],
    );

  const aplicar = () => {
    onChange(draft);
    cerrar();
  };

  const visibles = categorias.filter((c) =>
    c.name.toLowerCase().includes(query.trim().toLowerCase()),
  );
  const mostrarBuscador = searchable ?? (!wide || categorias.length > 6);
  const activas = selectedIds.length;

  const lista = (
    <ScrollView
      style={wide ? styles.listWide : styles.listSheet}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      {visibles.map((c) => {
        const marcada = draft.includes(c.id);
        return (
          <Pressable
            key={c.id}
            style={styles.option}
            onPress={() => toggle(c.id)}
            accessibilityRole="checkbox"
            accessibilityState={{ checked: marcada }}
            accessibilityLabel={c.name}
          >
            <View style={[styles.checkbox, marcada && styles.checkboxOn]}>
              {marcada ? <Text style={styles.checkMark}>✓</Text> : null}
            </View>
            <Text style={styles.optionIcon}>{c.icon || "📝"}</Text>
            <Text style={styles.optionName} numberOfLines={1}>
              {c.name}
            </Text>
            <Text style={styles.optionCount}>{counts[c.id] ?? 0}</Text>
          </Pressable>
        );
      })}
      {visibles.length === 0 ? (
        <Text style={styles.emptyText}>No hay resultados.</Text>
      ) : null}
    </ScrollView>
  );

  const buscador = mostrarBuscador ? (
    <TextInput
      style={styles.search}
      placeholder={searchPlaceholder}
      placeholderTextColor="#94A3B8"
      value={query}
      onChangeText={setQuery}
    />
  ) : null;

  return (
    <>
      <Pressable
        ref={triggerRef}
        style={[styles.trigger, activas > 0 && styles.triggerOn, style]}
        onPress={abrir}
        accessibilityRole="button"
        accessibilityLabel={`Filtrar por ${label.toLowerCase()}`}
        accessibilityState={{ expanded: open }}
      >
        <Text style={styles.triggerText}>
          {label}
          {activas > 0 ? ` (${activas})` : ""}
        </Text>
        <Text style={styles.triggerChevron}>{open ? "▴" : "▾"}</Text>
      </Pressable>

      <Modal
        visible={open}
        transparent
        animationType={wide ? "fade" : "slide"}
        onRequestClose={cerrar}
      >
        {wide ? (
          <Pressable style={StyleSheet.absoluteFill} onPress={cerrar}>
            <TouchableWithoutFeedback>
              <View
                style={[
                  styles.popover,
                  {
                    top: anchor.y,
                    left: Math.max(
                      16,
                      Math.min(anchor.x, width - POPOVER_WIDTH - 16),
                    ),
                  },
                ]}
              >
                {buscador}
                {lista}
                <Pressable
                  style={styles.clearRow}
                  onPress={() => actualizar([])}
                  accessibilityRole="button"
                >
                  <Text style={styles.clearText}>Limpiar selección</Text>
                </Pressable>
              </View>
            </TouchableWithoutFeedback>
          </Pressable>
        ) : (
          <Pressable style={styles.overlay} onPress={cerrar}>
            <TouchableWithoutFeedback>
              <View
                style={[
                  styles.sheet,
                  { paddingBottom: Math.max(insets.bottom, 12) + 12 },
                ]}
              >
                <View style={styles.handle} />
                <View style={styles.sheetHeader}>
                  <Text style={styles.sheetTitle}>{label}</Text>
                  <Pressable
                    onPress={() => actualizar([])}
                    accessibilityRole="button"
                    hitSlop={8}
                  >
                    <Text style={styles.clearText}>Limpiar</Text>
                  </Pressable>
                </View>
                {buscador}
                {lista}
                <Pressable
                  style={styles.applyBtn}
                  onPress={aplicar}
                  accessibilityRole="button"
                >
                  <Text style={styles.applyText}>
                    Aplicar{draft.length > 0 ? ` (${draft.length})` : ""}
                  </Text>
                </Pressable>
              </View>
            </TouchableWithoutFeedback>
          </Pressable>
        )}
      </Modal>
    </>
  );
}

interface CategoryChipsProps {
  categorias: CategoryOption[];
  selectedIds: string[];
  onRemove: (id: string) => void;
  style?: StyleProp<ViewStyle>;
}

/** Chips de las categorías activas, con ✕ para quitar cada una. */
export function CategoryChips({
  categorias,
  selectedIds,
  onRemove,
  style,
}: CategoryChipsProps) {
  const activas = selectedIds
    .map((id) => categorias.find((c) => c.id === id))
    .filter((c): c is CategoryOption => !!c);
  if (activas.length === 0) return null;
  return (
    <View style={[styles.chipsRow, style]}>
      {activas.map((c) => (
        <Pressable
          key={c.id}
          style={styles.chip}
          onPress={() => onRemove(c.id)}
          accessibilityRole="button"
          accessibilityLabel={`Quitar filtro ${c.name}`}
        >
          <Text style={styles.chipText}>
            {c.icon ? `${c.icon} ` : ""}
            {c.name}
          </Text>
          <Text style={styles.chipX}>✕</Text>
        </Pressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  chipsRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  chip: {
    height: 32,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: "#1D3A6B",
  },
  chipText: { color: "#BFD8FF", fontSize: 13, fontWeight: "600" },
  chipX: { color: "#BFD8FF", fontSize: 11, fontWeight: "bold" },
  trigger: {
    height: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 8,
    paddingHorizontal: 16,
    borderRadius: 12,
    backgroundColor: "#0F172A",
    borderWidth: 1,
    borderColor: "#334155",
  },
  triggerOn: { borderColor: "#3B82F6" },
  triggerText: { color: "#F8FAFC", fontSize: 14, fontWeight: "600" },
  triggerChevron: { color: "#94A3B8", fontSize: 12 },

  popover: {
    position: "absolute",
    width: POPOVER_WIDTH,
    maxHeight: 420,
    backgroundColor: "#243349",
    borderRadius: 16,
    borderWidth: 1,
    borderColor: "#334155",
    padding: 12,
  },
  listWide: { maxHeight: 280 },
  clearRow: {
    borderTopWidth: 1,
    borderTopColor: "#334155",
    marginTop: 8,
    paddingTop: 12,
    paddingHorizontal: 8,
    paddingBottom: 4,
  },

  overlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "flex-end",
  },
  sheet: {
    backgroundColor: "#1E293B",
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    paddingHorizontal: 20,
    paddingTop: 12,
  },
  handle: {
    alignSelf: "center",
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: "#475569",
    marginBottom: 16,
  },
  sheetHeader: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: 12,
  },
  sheetTitle: { color: "#F8FAFC", fontSize: 18, fontWeight: "bold" },
  listSheet: { maxHeight: 320, marginTop: 4 },
  applyBtn: {
    height: 52,
    borderRadius: 12,
    backgroundColor: "#3B82F6",
    alignItems: "center",
    justifyContent: "center",
    marginTop: 16,
  },
  applyText: { color: "#FFFFFF", fontSize: 16, fontWeight: "bold" },

  search: {
    height: 44,
    borderRadius: 12,
    backgroundColor: "#0F172A",
    borderWidth: 1,
    borderColor: "#334155",
    color: "#F8FAFC",
    paddingHorizontal: 14,
    marginBottom: 8,
  },
  option: {
    minHeight: 44,
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 8,
  },
  checkbox: {
    width: 20,
    height: 20,
    borderRadius: 6,
    borderWidth: 1.5,
    borderColor: "#64748B",
    alignItems: "center",
    justifyContent: "center",
  },
  checkboxOn: { backgroundColor: "#3B82F6", borderColor: "#3B82F6" },
  checkMark: { color: "#FFFFFF", fontSize: 12, fontWeight: "bold" },
  optionIcon: { fontSize: 18 },
  optionName: { flex: 1, color: "#F8FAFC", fontSize: 15 },
  optionCount: { color: "#94A3B8", fontSize: 13 },
  clearText: { color: "#7FB0FF", fontSize: 14, fontWeight: "600" },
  emptyText: { color: "#94A3B8", textAlign: "center", paddingVertical: 12 },
});
