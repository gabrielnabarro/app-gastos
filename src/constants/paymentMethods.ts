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

export const CREDIT_CARD_BRANDS = ["VISA", "American Express"];

export const getPaymentMethodId = (gasto: {
  payment_method?: string | null;
  card_brand?: string | null;
}) => gasto.payment_method || (gasto.card_brand ? CREDIT_METHOD_ID : "");

export const getPaymentMethodName = (id: string) =>
  PAYMENT_METHODS.find((method) => method.id === id)?.name ?? "";