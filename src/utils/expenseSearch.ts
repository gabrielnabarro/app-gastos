// src/utils/expenseSearch.ts
import {
    CREDIT_METHOD_ID,
    getPaymentMethodId,
    getPaymentMethodName,
} from "../constants/paymentMethods";

const MESES = [
  "enero",
  "febrero",
  "marzo",
  "abril",
  "mayo",
  "junio",
  "julio",
  "agosto",
  "septiembre",
  "octubre",
  "noviembre",
  "diciembre",
];

export interface SearchableExpense {
  description: string;
  amount: number | string;
  date: string;
  categories?: { name?: string | null } | null;
  payment_method?: string | null;
  card_brand?: string | null;
  payment_due_month?: string | null;
  installments?: number | null;
  is_paid?: boolean | null;
  fixed_expense_id?: string | null;
}

/** Minúsculas y sin tildes, para comparar texto. */
export const normalizeText = (text: string) =>
  text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim();

const monthWords = (key: string) => {
  const [year, month] = key.split("-");
  const name = MESES[Number(month) - 1] ?? "";
  return `${key} ${name} ${name.slice(0, 3)} ${year}`;
};

/** Todo el texto por el que se puede encontrar un gasto. */
export function buildSearchText(gasto: SearchableExpense): string {
  const monto = Number(gasto.amount);
  const medioId = getPaymentMethodId(gasto);
  const partes: string[] = [
    gasto.description,
    gasto.categories?.name ?? "",
    getPaymentMethodName(medioId),
    gasto.card_brand ?? "",
    /american/i.test(gasto.card_brand ?? "") ? "amex" : "",
    // monto en distintos formatos
    String(gasto.amount),
    String(gasto.amount).replace(".", ","),
    monto.toLocaleString("es-AR", { maximumFractionDigits: 2 }),
    monto.toLocaleString("es-AR", {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }),
    String(Math.round(monto)),
    // fecha del gasto
    gasto.date,
    monthWords(gasto.date.slice(0, 7)),
  ];

  const [anio, mes, dia] = gasto.date.split("-");
  partes.push(`${dia}/${mes}`, `${dia}-${mes}`, `${dia}/${mes}/${anio}`, dia);

  if (medioId === CREDIT_METHOD_ID) {
    partes.push("tarjeta credito");
    if (gasto.payment_due_month) {
      partes.push(monthWords(gasto.payment_due_month));
    }
  }
  if (Number(gasto.installments) > 1) {
    partes.push(`${gasto.installments} cuotas cuota`);
  }
  if (gasto.is_paid === false) {
    partes.push("pendiente pendiente de pago sin pagar");
  }
  if (gasto.fixed_expense_id) {
    partes.push("gasto fijo fijo");
  }

  return normalizeText(partes.join(" | "));
}

/** Todas las palabras escritas tienen que aparecer en alguna parte del gasto. */
export function matchesSearch(gasto: SearchableExpense, query: string) {
  const palabras = normalizeText(query).split(/\s+/).filter(Boolean);
  if (palabras.length === 0) return true;
  const texto = buildSearchText(gasto);
  return palabras.every((palabra) => texto.includes(palabra));
}
