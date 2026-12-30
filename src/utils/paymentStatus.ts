// src/utils/paymentStatus.ts
import {
  CREDIT_CARD_BRANDS,
  CREDIT_METHOD_ID,
  getPaymentMethodId,
} from "../constants/paymentMethods";
import {
  addMonthsToKey,
  CreditTx,
  getBrandBucket,
  getFirstDueMonth,
  getInstallmentCount,
} from "./creditCardStatements";

export type PaymentState = "paid" | "pending" | "partial";

export interface PaymentStatus {
  state: PaymentState;
  paidCount: number;
  total: number;
}

type StatusTx = CreditTx & { is_paid?: boolean | null };

/**
 * Estado de pago de un gasto.
 * - Tarjeta de crédito: depende de si se pagó el resumen de la tarjeta en el mes en que
 *   vence cada cuota (el mes de pago), no del tilde del gasto.
 * - Otros medios: usa el tilde "pagado" del gasto.
 */
export function getPaymentStatus(
  gasto: StatusTx,
  isStatementPaid: (brand: string, month: string) => boolean,
  brandNames: string[] = CREDIT_CARD_BRANDS,
): PaymentStatus {
  if (getPaymentMethodId(gasto) !== CREDIT_METHOD_ID) {
    const pagado = gasto.is_paid !== false;
    return {
      state: pagado ? "paid" : "pending",
      paidCount: pagado ? 1 : 0,
      total: 1,
    };
  }

  const brand = getBrandBucket(gasto, brandNames);
  const total = getInstallmentCount(gasto);
  const primera = getFirstDueMonth(gasto);
  let paidCount = 0;
  for (let i = 0; i < total; i += 1) {
    if (isStatementPaid(brand, addMonthsToKey(primera, i))) paidCount += 1;
  }
  return {
    state:
      paidCount === total ? "paid" : paidCount === 0 ? "pending" : "partial",
    paidCount,
    total,
  };
}

export const paymentStatusLabel = (status: PaymentStatus) =>
  status.state === "paid"
    ? "Pagado"
    : status.state === "pending"
      ? "Pendiente de pago"
      : `Parcial (${status.paidCount} de ${status.total} cuotas pagas)`;
