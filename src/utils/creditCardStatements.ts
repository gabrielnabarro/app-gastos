// src/utils/creditCardStatements.ts
import {
  CREDIT_CARD_BRANDS,
  CREDIT_METHOD_ID,
  getPaymentMethodId,
} from "../constants/paymentMethods";

export interface CreditTx {
  amount: number | string;
  date: string;
  payment_method?: string | null;
  card_brand?: string | null;
  payment_due_month?: string | null;
  installments?: number | null;
}

export const OTHER_BRANDS_LABEL = "Otras tarjetas";

export const addMonthsToKey = (monthKey: string, months: number) => {
  const [year, month] = monthKey.split("-").map(Number);
  const date = new Date(year, month - 1 + months, 1);
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}`;
};

export const getInstallmentCount = (tx: CreditTx) =>
  Math.max(1, Math.floor(Number(tx.installments) || 1));

/** Mes en que vence la primera cuota (por defecto, el mes siguiente a la compra). */
export const getFirstDueMonth = (tx: CreditTx) =>
  tx.payment_due_month || addMonthsToKey(tx.date.slice(0, 7), 1);

export const getInstallmentAmount = (tx: CreditTx) =>
  Number(tx.amount) / getInstallmentCount(tx);

export interface BrandStatement {
  brand: string;
  /** Cuotas que vencen en el mes base. */
  pagaEsteMes: number;
  /** Cuotas que vencen el mes siguiente al mes base. */
  proximoMes: number;
  /** Del próximo mes: primeras cuotas de compras hechas en el mes base. */
  proximoComprasDelMes: number;
  /** Del próximo mes: cuotas de compras anteriores. */
  proximoCuotasAnteriores: number;
  /** Meses posteriores al próximo, con lo que ya está comprometido. */
  posteriores: { month: string; amount: number }[];
}

export interface CreditStatements {
  brands: BrandStatement[];
  totalEsteMes: number;
  totalProximoMes: number;
}

/** Tarjeta a la que pertenece una compra ("Otras tarjetas" si el tipo ya no existe). */
export const getBrandBucket = (tx: CreditTx, brandNames: string[]) =>
  tx.card_brand && brandNames.includes(tx.card_brand)
    ? tx.card_brand
    : OTHER_BRANDS_LABEL;

const emptyStatement = (brand: string): BrandStatement => ({
  brand,
  pagaEsteMes: 0,
  proximoMes: 0,
  proximoComprasDelMes: 0,
  proximoCuotasAnteriores: 0,
  posteriores: [],
});

/**
 * Arma el resumen de tarjetas de crédito (VISA y American Express) tomando
 * `baseMonthKey` como "mes actual": lo que se paga ese mes, lo que se paga el
 * mes siguiente y lo que ya quedó comprometido para los meses posteriores.
 */
export function buildCreditStatements(
  txs: CreditTx[],
  baseMonthKey: string,
  brandNames: string[] = CREDIT_CARD_BRANDS,
): CreditStatements {
  const brandsOrder = [...brandNames, OTHER_BRANDS_LABEL];
  const porMarca: Record<string, BrandStatement> = {};
  brandsOrder.forEach((brand) => {
    porMarca[brand] = emptyStatement(brand);
  });

  if (!baseMonthKey) {
    return {
      brands: brandsOrder.map((b) => porMarca[b]).slice(0, brandNames.length),
      totalEsteMes: 0,
      totalProximoMes: 0,
    };
  }

  const proximoKey = addMonthsToKey(baseMonthKey, 1);

  txs.forEach((tx) => {
    if (getPaymentMethodId(tx) !== CREDIT_METHOD_ID) return;
    const brand = getBrandBucket(tx, brandNames);
    const estado = porMarca[brand];
    const cuota = getInstallmentAmount(tx);
    const primera = getFirstDueMonth(tx);
    const compradoEnMesBase = tx.date.slice(0, 7) === baseMonthKey;

    for (let i = 0; i < getInstallmentCount(tx); i += 1) {
      const mes = addMonthsToKey(primera, i);
      if (mes === baseMonthKey) {
        estado.pagaEsteMes += cuota;
      } else if (mes === proximoKey) {
        estado.proximoMes += cuota;
        if (compradoEnMesBase && i === 0) {
          estado.proximoComprasDelMes += cuota;
        } else {
          estado.proximoCuotasAnteriores += cuota;
        }
      } else if (mes > proximoKey) {
        const existente = estado.posteriores.find((p) => p.month === mes);
        if (existente) existente.amount += cuota;
        else estado.posteriores.push({ month: mes, amount: cuota });
      }
    }
  });

  const todas = brandsOrder.map((brand) => {
    porMarca[brand].posteriores.sort((a, b) => a.month.localeCompare(b.month));
    return porMarca[brand];
  });

  // VISA y American Express se muestran siempre; "Otras" solo si tiene datos.
  const brands = todas.filter(
    (estado) =>
      brandNames.includes(estado.brand) ||
      estado.pagaEsteMes > 0 ||
      estado.proximoMes > 0 ||
      estado.posteriores.length > 0,
  );

  return {
    brands,
    totalEsteMes: brands.reduce((acc, b) => acc + b.pagaEsteMes, 0),
    totalProximoMes: brands.reduce((acc, b) => acc + b.proximoMes, 0),
  };
}

export interface CreditEntryTx extends CreditTx {
  id: string;
  description: string;
}

export interface StatementEntry {
  id: string;
  description: string;
  /** Fecha de la compra (YYYY-MM-DD). */
  date: string;
  installment: number;
  installments: number;
  /** Importe de esta cuota. */
  amount: number;
  /** Importe total de la compra. */
  total: number;
}

/** Lista de pagos (compras y cuotas) que componen el resumen de una tarjeta en un mes. */
export function getStatementEntries(
  txs: CreditEntryTx[],
  brand: string,
  monthKey: string,
  brandNames: string[] = CREDIT_CARD_BRANDS,
): StatementEntry[] {
  const entries: StatementEntry[] = [];
  txs.forEach((tx) => {
    if (getPaymentMethodId(tx) !== CREDIT_METHOD_ID) return;
    if (getBrandBucket(tx, brandNames) !== brand) return;
    const cuotas = getInstallmentCount(tx);
    const primera = getFirstDueMonth(tx);
    for (let i = 0; i < cuotas; i += 1) {
      if (addMonthsToKey(primera, i) === monthKey) {
        entries.push({
          id: tx.id,
          description: tx.description,
          date: tx.date,
          installment: i + 1,
          installments: cuotas,
          amount: getInstallmentAmount(tx),
          total: Number(tx.amount),
        });
      }
    }
  });
  return entries.sort((a, b) => b.date.localeCompare(a.date));
}
