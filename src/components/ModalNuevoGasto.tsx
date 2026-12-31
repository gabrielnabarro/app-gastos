import DateTimePicker from "@react-native-community/datetimepicker";
import {
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  useWindowDimensions,
  View,
} from "react-native";
import {
  CREDIT_CARD_BRANDS,
  CREDIT_METHOD_ID,
  PAYMENT_METHODS,
} from "../constants/paymentMethods";
import { ModalMaxWidth } from "../constants/theme";
import { Category } from "../hooks/useVoiceExpense";
import { addMonthsToKey } from "../utils/creditCardStatements";
import { getMonthLabel } from "../utils/month";

const toLocalISODate = (d: Date) =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;

interface ModalNuevoGastoProps {
  visible: boolean;
  onClose: () => void;
  onSave: () => void;
  title?: string;
  saveLabel?: string;
  description: string;
  setDescription: (text: string) => void;
  amount: string;
  setAmount: (text: string) => void;
  date: Date;
  setDate: (date: Date) => void;
  categorias: Category[];
  selectedCategoryId: string;
  setSelectedCategoryId: (id: string) => void;
  showDatePicker: boolean;
  setShowDatePicker: (show: boolean) => void;
  paymentMethod: string;
  setPaymentMethod: (id: string) => void;
  installments: number;
  setInstallments: (cuotas: number) => void;
  cardBrands?: string[];
  fixedLabel?: string;
  fixedCategoryLabel?: string;
  showCardFields?: boolean;
  cardBrand: string;
  setCardBrand: (brand: string) => void;
  paymentDueMonth: string;
  setPaymentDueMonth: (month: string) => void;
}

export default function ModalNuevoGasto({
  visible,
  onClose,
  onSave,
  title = "Nuevo Gasto",
  saveLabel = "Guardar",
  description,
  setDescription,
  amount,
  setAmount,
  date,
  setDate,
  categorias,
  selectedCategoryId,
  setSelectedCategoryId,
  showDatePicker,
  setShowDatePicker,
  paymentMethod,
  setPaymentMethod,
  installments,
  setInstallments,
  cardBrands,
  fixedLabel,
  fixedCategoryLabel,
  showCardFields = false,
  cardBrand,
  setCardBrand,
  paymentDueMonth,
  setPaymentDueMonth,
}: ModalNuevoGastoProps) {
  const brandOptions =
    cardBrands && cardBrands.length > 0
      ? [...cardBrands]
      : [...CREDIT_CARD_BRANDS];
  if (cardBrand && !brandOptions.includes(cardBrand)) {
    brandOptions.push(cardBrand);
  }
  const { height } = useWindowDimensions();
  const montoNumerico =
    parseFloat(amount.replace(/\./g, "").replace(",", ".")) || 0;

  return (
    <Modal
      visible={visible}
      animationType="slide"
      transparent
      onRequestClose={onClose}
    >
      <View style={styles.modalOverlay}>
        {/* Fondo separado del contenido para no bloquear el foco de los TextInput */}
        <Pressable
          style={StyleSheet.absoluteFill}
          onPress={() => {
            if (Platform.OS !== "web") Keyboard.dismiss();
          }}
        />
        <KeyboardAvoidingView
          enabled={Platform.OS !== "web"}
          behavior={Platform.OS === "ios" ? "padding" : "height"}
          style={styles.keyboardAvoiding}
        >
          <View
            style={[
              styles.modalContent,
              { maxHeight: Math.round(height * 0.88) },
            ]}
          >
            <ScrollView
              bounces={false}
              keyboardShouldPersistTaps="handled"
              showsVerticalScrollIndicator={false}
            >
              <Text style={styles.modalTitle}>{title}</Text>

              {fixedLabel ? (
                <View style={styles.fixedBanner}>
                  <Text style={styles.fixedBannerTag}>Gasto fijo</Text>
                  <Text style={styles.fixedBannerTitle}>{fixedLabel}</Text>
                  {fixedCategoryLabel ? (
                    <Text style={styles.fixedBannerMeta}>
                      {fixedCategoryLabel}
                    </Text>
                  ) : null}
                </View>
              ) : (
                <TextInput
                  style={styles.input}
                  placeholder="Descripción (ej. Supermercado)"
                  placeholderTextColor="#94A3B8"
                  value={description}
                  onChangeText={setDescription}
                  returnKeyType="next"
                />
              )}

              <TextInput
                style={styles.input}
                placeholder="Monto (ej. 15000)"
                placeholderTextColor="#94A3B8"
                keyboardType="decimal-pad"
                autoFocus={!!fixedLabel}
                value={amount}
                onChangeText={(text) => {
                  const limpio = text.replace(/[^0-9,.]/g, "");
                  const separador = limpio.search(/[,.]/);
                  if (separador === -1) {
                    setAmount(limpio);
                    return;
                  }
                  const entero = limpio.slice(0, separador).replace(/[,.]/g, "");
                  const decimal = limpio
                    .slice(separador + 1)
                    .replace(/[,.]/g, "")
                    .slice(0, 2);
                  setAmount(`${entero},${decimal}`);
                }}
                returnKeyType="done"
                onSubmitEditing={onSave}
              />

              <Text style={styles.labelCategoria}>Fecha del Gasto:</Text>
              {Platform.OS === "web" ? (
                <View style={styles.webDateInputWrapper}>
                  <input
                    type="date"
                    value={toLocalISODate(date)}
                    max={fixedLabel ? undefined : toLocalISODate(new Date())}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val) {
                        setDate(new Date(`${val}T00:00:00`));
                      }
                    }}
                    style={{
                      width: "100%",
                      backgroundColor: "transparent",
                      color: "#F8FAFC",
                      border: "none",
                      outline: "none",
                      fontSize: 16,
                      fontFamily: "inherit",
                      textAlign: "center",
                      colorScheme: "dark",
                    }}
                  />
                </View>
              ) : (
                <>
                  <TouchableOpacity
                    style={styles.datePickerBtn}
                    onPress={() => setShowDatePicker(true)}
                  >
                    <Text style={styles.datePickerText}>
                      {date.toLocaleDateString("es-AR", {
                        weekday: "short",
                        day: "2-digit",
                        month: "short",
                        year: "numeric",
                      })}
                    </Text>
                  </TouchableOpacity>

                  {showDatePicker && (
                    <DateTimePicker
                      value={date}
                      mode="date"
                      display="default"
                      maximumDate={fixedLabel ? undefined : new Date()}
                      onChange={(event, selectedDate) => {
                        setShowDatePicker(Platform.OS === "ios");
                        if (event.type === "set" && selectedDate) {
                          setDate(selectedDate);
                          if (Platform.OS === "android")
                            setShowDatePicker(false);
                        } else {
                          setShowDatePicker(false);
                        }
                      }}
                    />
                  )}
                </>
              )}

              {fixedLabel ? null : (
                <>
                  <Text style={styles.labelCategoria}>Categoría:</Text>
                  <View style={styles.categoriasContainer}>
                    {categorias.length === 0 && (
                      <Text style={styles.noCategoryText}>
                        Sin categoría asignada
                      </Text>
                    )}
                    {categorias.map((cat) => (
                      <TouchableOpacity
                        key={cat.id}
                        style={[
                          styles.chip,
                          selectedCategoryId === cat.id && styles.chipActive,
                        ]}
                        onPress={() => {
                          setSelectedCategoryId(cat.id);
                          if (Platform.OS !== "web") Keyboard.dismiss();
                        }}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            selectedCategoryId === cat.id &&
                              styles.chipTextActive,
                          ]}
                        >
                          {cat.icon ? `${cat.icon} ` : ""}
                          {cat.name}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>
                </>
              )}

              <Text style={styles.labelCategoria}>Medio de pago:</Text>
              <View style={styles.categoriasContainer}>
                {PAYMENT_METHODS.map((method) => (
                  <TouchableOpacity
                    key={method.id}
                    style={[
                      styles.chip,
                      paymentMethod === method.id && styles.chipActive,
                    ]}
                    onPress={() => {
                      setPaymentMethod(method.id);
                      if (method.id === CREDIT_METHOD_ID) {
                        if (!paymentDueMonth) {
                          const nextMonth = new Date(
                            date.getFullYear(),
                            date.getMonth() + 1,
                            1,
                          );
                          setPaymentDueMonth(
                            `${nextMonth.getFullYear()}-${String(
                              nextMonth.getMonth() + 1,
                            ).padStart(2, "0")}`,
                          );
                        }
                      } else {
                        setCardBrand("");
                        setPaymentDueMonth("");
                      }
                      if (Platform.OS !== "web") Keyboard.dismiss();
                    }}
                  >
                    <Text
                      style={[
                        styles.chipText,
                        paymentMethod === method.id && styles.chipTextActive,
                      ]}
                    >
                      {method.icon} {method.name}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>

              {showCardFields && (
                <>
                  <Text style={styles.labelCategoria}>Tipo de tarjeta:</Text>
                  <View style={styles.categoriasContainer}>
                    {brandOptions.map((brand) => (
                      <TouchableOpacity
                        key={brand}
                        style={[
                          styles.chip,
                          cardBrand === brand && styles.chipActive,
                        ]}
                        onPress={() => setCardBrand(brand)}
                      >
                        <Text
                          style={[
                            styles.chipText,
                            cardBrand === brand && styles.chipTextActive,
                          ]}
                        >
                          {brand}
                        </Text>
                      </TouchableOpacity>
                    ))}
                  </View>

                  <Text style={styles.labelCategoria}>Cantidad de cuotas:</Text>
                  <View style={styles.installmentsRow}>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() =>
                        setInstallments(Math.max(1, installments - 1))
                      }
                      accessibilityLabel="Menos cuotas"
                    >
                      <Text style={styles.stepText}>−</Text>
                    </TouchableOpacity>
                    <Text style={styles.installmentsValue}>{installments}</Text>
                    <TouchableOpacity
                      style={styles.stepBtn}
                      onPress={() =>
                        setInstallments(Math.min(60, installments + 1))
                      }
                      accessibilityLabel="Más cuotas"
                    >
                      <Text style={styles.stepText}>+</Text>
                    </TouchableOpacity>
                    <View style={styles.installmentChips}>
                      {[1, 3, 6, 12].map((cuotas) => (
                        <TouchableOpacity
                          key={cuotas}
                          style={[
                            styles.chip,
                            installments === cuotas && styles.chipActive,
                          ]}
                          onPress={() => setInstallments(cuotas)}
                        >
                          <Text
                            style={[
                              styles.chipText,
                              installments === cuotas && styles.chipTextActive,
                            ]}
                          >
                            {cuotas}
                          </Text>
                        </TouchableOpacity>
                      ))}
                    </View>
                  </View>
                  {installments > 1 && montoNumerico > 0 ? (
                    <Text style={styles.installmentsHint}>
                      {installments} cuotas de $
                      {(montoNumerico / installments).toLocaleString(
                        "es-AR",
                        { maximumFractionDigits: 2 },
                      )}
                      {/^\d{4}-\d{2}$/.test(paymentDueMonth)
                        ? ` · de ${getMonthLabel(paymentDueMonth)} a ${getMonthLabel(
                            addMonthsToKey(paymentDueMonth, installments - 1),
                          )}`
                        : ""}
                    </Text>
                  ) : null}

                  <Text style={styles.labelCategoria}>
                    Mes de pago (primera cuota):
                  </Text>
                  {Platform.OS === "web" ? (
                    <View style={styles.webDateInputWrapper}>
                      <input
                        type="month"
                        value={paymentDueMonth}
                        onChange={(event) => {
                          if (event.target.value) {
                            setPaymentDueMonth(event.target.value);
                          }
                        }}
                        style={{
                          width: "100%",
                          backgroundColor: "transparent",
                          color: "#F8FAFC",
                          border: "none",
                          outline: "none",
                          fontSize: 16,
                          fontFamily: "inherit",
                          textAlign: "center",
                          colorScheme: "dark",
                        }}
                      />
                    </View>
                  ) : (
                    <TextInput
                      style={styles.input}
                      placeholder="YYYY-MM"
                      placeholderTextColor="#94A3B8"
                      keyboardType="numbers-and-punctuation"
                      value={paymentDueMonth}
                      onChangeText={setPaymentDueMonth}
                    />
                  )}
                </>
              )}

              <View style={styles.modalButtons}>
                <TouchableOpacity
                  style={[styles.btn, styles.btnCancel]}
                  onPress={onClose}
                >
                  <Text style={styles.btnTextCancel}>Cancelar</Text>
                </TouchableOpacity>
                <TouchableOpacity
                  style={[styles.btn, styles.btnSave]}
                  onPress={onSave}
                >
                  <Text style={styles.btnTextSave}>{saveLabel}</Text>
                </TouchableOpacity>
              </View>
            </ScrollView>
          </View>
        </KeyboardAvoidingView>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  modalOverlay: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.7)",
    justifyContent: "center",
    alignItems: "center",
    padding: 20,
  },
  keyboardAvoiding: {
    width: "100%",
    maxWidth: ModalMaxWidth,
    alignItems: "center",
  },
  modalContent: {
    backgroundColor: "#171E2B",
    width: "100%",
    maxWidth: ModalMaxWidth,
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
  input: {
    backgroundColor: "#111724",
    color: "#F8FAFC",
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    fontSize: 16,
  },
  datePickerBtn: {
    backgroundColor: "#111724",
    padding: 16,
    borderRadius: 12,
    marginBottom: 16,
    alignItems: "center",
    borderWidth: 1,
    borderColor: "#2A3445",
  },
  webDateInputWrapper: {
    backgroundColor: "#111724",
    padding: 14,
    borderRadius: 12,
    marginBottom: 16,
    borderWidth: 1,
    borderColor: "#2A3445",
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
    backgroundColor: "#111724",
    paddingVertical: 8,
    paddingHorizontal: 16,
    borderRadius: 20,
    borderWidth: 1,
    borderColor: "#2A3445",
  },
  chipActive: { backgroundColor: "#0891B2", borderColor: "#0891B2" },
  fixedBanner: {
    backgroundColor: "#111724",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#2A3445",
    padding: 14,
    marginBottom: 12,
  },
  fixedBannerTag: {
    color: "#22D3EE",
    fontSize: 12,
    fontWeight: "700",
    textTransform: "uppercase",
    letterSpacing: 0.6,
  },
  fixedBannerTitle: {
    color: "#F8FAFC",
    fontSize: 20,
    fontWeight: "bold",
    marginTop: 4,
  },
  fixedBannerMeta: { color: "#94A3B8", fontSize: 14, marginTop: 2 },
  installmentsRow: {
    flexDirection: "row",
    alignItems: "center",
    flexWrap: "wrap",
    gap: 10,
    marginBottom: 8,
  },
  stepBtn: {
    width: 40,
    height: 40,
    borderRadius: 12,
    backgroundColor: "#111724",
    borderWidth: 1,
    borderColor: "#2A3445",
    alignItems: "center",
    justifyContent: "center",
  },
  stepText: { color: "#F8FAFC", fontSize: 20, fontWeight: "600" },
  installmentsValue: {
    color: "#F8FAFC",
    fontSize: 20,
    fontWeight: "bold",
    minWidth: 28,
    textAlign: "center",
  },
  installmentChips: { flexDirection: "row", gap: 8, marginLeft: 6 },
  installmentsHint: { color: "#22D3EE", fontSize: 13, marginBottom: 8 },
  chipText: { color: "#94A3B8", fontSize: 14, fontWeight: "500" },
  chipTextActive: { color: "#FFF", fontWeight: "bold" },
  noCategoryText: {
    color: "#94A3B8",
    fontSize: 14,
  },
  modalButtons: { flexDirection: "row", gap: 12, marginTop: 8 },
  btn: { flex: 1, padding: 16, borderRadius: 12, alignItems: "center" },
  btnCancel: { backgroundColor: "#2A3445" },
  btnSave: { backgroundColor: "#0891B2" },
  btnTextCancel: { color: "#F8FAFC", fontWeight: "600" },
  btnTextSave: { color: "#FFF", fontWeight: "bold" },
});