// src/constants/paymentMethods.ts
export interface PaymentMethodOption {
  id: string;
  name: string;
  icon: string;
}

export const CREDIT_METHOD_ID = "credito";

export const PAYMENT_METHODS: PaymentMethodOption[] = [
  { id: CREDIT_METHOD_ID, name: "Tarjeta Crédito", icon: "💳" },
  { id: "debito", name: "Débito", icon: "🏧" },
  { id: "transferencia", name: "Transferencia", icon: "🔁" },
  { id: "qr", name: "QR", icon: "📱" },
  { id: "modo", name: "Modo", icon: "🟣" },
];

// Subcategorías de "Tarjeta Crédito".
export const CREDIT_CARD_BRANDS = ["VISA", "American Express"];

/**
 * Medio de pago de un gasto. Los gastos viejos que tienen tipo de tarjeta pero
 * no tienen medio de pago guardado se consideran "Tarjeta Crédito".
 */
export const getPaymentMethodId = (gasto: {
  payment_method?: string | null;
  card_brand?: string | null;
}) => gasto.payment_method || (gasto.card_brand ? CREDIT_METHOD_ID : "");

export const getPaymentMethodName = (id: string) =>
  PAYMENT_METHODS.find((method) => method.id === id)?.name ?? "";
