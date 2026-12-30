// src/utils/exportGastos.ts
import { Platform, Share } from "react-native";
import {
  CREDIT_METHOD_ID,
  getPaymentMethodId,
  getPaymentMethodName,
} from "../constants/paymentMethods";
import { addMonthsToKey } from "./creditCardStatements";
import { getMonthLabel } from "./month";
import { getPaymentStatus, paymentStatusLabel } from "./paymentStatus";
import {
  buildXlsx,
  bytesToBase64,
  excelDateSerial,
  XlsxCell,
  XlsxSheet,
} from "./xlsxWriter";

export interface ExportableExpense {
  date: string;
  description: string;
  amount: number | string;
  categories?: { name?: string | null } | null;
  payment_method?: string | null;
  card_brand?: string | null;
  installments?: number | null;
  payment_due_month?: string | null;
  is_paid?: boolean | null;
  fixed_expense_id?: string | null;
  created_at?: string;
}

const XLSX_MIME =
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";

const capitalize = (text: string) =>
  text.charAt(0).toUpperCase() + text.slice(1);

const text = (v: string | null): XlsxCell => ({ v, s: "text" });

/** Arma el Excel con el detalle de cada gasto y una hoja de resumen. */
export interface ExportOptions {
  /** Tipos de tarjeta vigentes (para ubicar cada compra en su tarjeta). */
  brandNames?: string[];
  /** Indica si el resumen de una tarjeta en un mes ya se pagó. */
  isStatementPaid?: (brand: string, month: string) => boolean;
  monthlyChart?: { label: string; value: number }[];
  categoryChart?: { label: string; value: number }[];
}

export function buildGastosWorkbook(
  gastos: ExportableExpense[],
  monthKey: string,
  options: ExportOptions = {},
): Uint8Array {
  const isStatementPaid = options.isStatementPaid ?? (() => false);
  const ordenados = [...gastos].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      (a.created_at ?? "").localeCompare(b.created_at ?? ""),
  );
  const mesLabel = capitalize(getMonthLabel(monthKey));

  // ----- Hoja 1: detalle -----
  const header = [
    "Fecha",
    "Descripción",
    "Categoría",
    "Medio de pago",
    "Tarjeta",
    "Cuotas",
    "Monto total",
    "Monto por cuota",
    "Mes de pago",
    "Estado",
    "Tipo",
  ].map((v): XlsxCell => ({ v, s: "header" }));

  const filas: XlsxCell[][] = ordenados.map((gasto) => {
    const monto = Number(gasto.amount);
    const medioId = getPaymentMethodId(gasto);
    const esCredito = medioId === CREDIT_METHOD_ID;
    const cuotas = Math.max(1, Math.floor(Number(gasto.installments) || 1));
    const mesPago = esCredito
      ? capitalize(
          getMonthLabel(
            gasto.payment_due_month ||
              addMonthsToKey(gasto.date.slice(0, 7), 1),
          ),
        )
      : null;
    return [
      { v: excelDateSerial(gasto.date), s: "date" },
      text(gasto.description),
      text(gasto.categories?.name ?? "Sin categoría"),
      text(getPaymentMethodName(medioId) || "—"),
      text(esCredito ? (gasto.card_brand ?? "") : null),
      { v: esCredito ? cuotas : null, s: "int" },
      { v: monto, s: "money" },
      { v: monto / cuotas, s: "money" },
      text(mesPago),
      text(
        paymentStatusLabel(
          getPaymentStatus(gasto, isStatementPaid, options.brandNames),
        ),
      ),
      text(gasto.fixed_expense_id ? "Gasto fijo" : "Gasto"),
    ];
  });

  const total = ordenados.reduce((acc, gasto) => acc + Number(gasto.amount), 0);
  const ultimaFila = filas.length + 1;
  const filaTotal: XlsxCell[] = [
    { v: "TOTAL", s: "totalLabel" },
    {
      v: `${ordenados.length} ${ordenados.length === 1 ? "gasto" : "gastos"}`,
      s: "totalLabel",
    },
    { v: null, s: "totalLabel" },
    { v: null, s: "totalLabel" },
    { v: null, s: "totalLabel" },
    { v: null, s: "totalLabel" },
    filas.length > 0
      ? { v: total, s: "totalMoney", f: `SUM(G2:G${ultimaFila})` }
      : { v: 0, s: "totalMoney" },
    { v: null, s: "totalLabel" },
    { v: null, s: "totalLabel" },
    { v: null, s: "totalLabel" },
    { v: null, s: "totalLabel" },
  ];

  const detalle: XlsxSheet = {
    name: mesLabel,
    rows: [header, ...filas, filaTotal],
    colWidths: [12, 34, 18, 18, 18, 8, 16, 16, 18, 18, 12],
    freezeRows: 1,
    autoFilter: filas.length > 0 ? `A1:K${ultimaFila}` : undefined,
  };

  // ----- Hoja 2: resumen -----
  const agrupar = (clave: (g: ExportableExpense) => string) => {
    const mapa: Record<string, { cantidad: number; total: number }> = {};
    ordenados.forEach((g) => {
      const k = clave(g);
      if (!mapa[k]) mapa[k] = { cantidad: 0, total: 0 };
      mapa[k].cantidad += 1;
      mapa[k].total += Number(g.amount);
    });
    return Object.entries(mapa).sort((a, b) => b[1].total - a[1].total);
  };

  const bloque = (
    titulo: string,
    primera: string,
    grupos: [string, { cantidad: number; total: number }][],
  ) => {
    const rows: XlsxCell[][] = [
      [{ v: titulo, s: "bold" }],
      [primera, "Cantidad", "Total", "% del total"].map(
        (v): XlsxCell => ({
          v,
          s: "header",
        }),
      ),
      ...grupos.map(([nombre, dato]): XlsxCell[] => [
        text(nombre),
        { v: dato.cantidad, s: "int" },
        { v: dato.total, s: "money" },
        { v: total > 0 ? dato.total / total : 0, s: "percent" },
      ]),
      [
        { v: "TOTAL", s: "totalLabel" },
        { v: ordenados.length, s: "totalLabel" },
        { v: total, s: "totalMoney" },
        { v: null, s: "totalLabel" },
      ],
      [],
    ];
    return rows;
  };

  const resumen: XlsxSheet = {
    name: "Resumen",
    rows: [
      [{ v: `Resumen de ${mesLabel}`, s: "title" }],
      [
        {
          v: "Estado de las compras con tarjeta de crédito: según el pago del resumen de cada mes de vencimiento.",
          s: "default",
        },
      ],
      [],
      ...bloque(
        "Por categoría",
        "Categoría",
        agrupar((g) => g.categories?.name ?? "Sin categoría"),
      ),
      ...bloque(
        "Por medio de pago",
        "Medio de pago",
        agrupar(
          (g) =>
            getPaymentMethodName(getPaymentMethodId(g)) || "Sin medio de pago",
        ),
      ),
    ],
    colWidths: [30, 12, 18, 14],
  };

  const chartRows: XlsxCell[][] = [
    [{ v: "Gráfico de gastos", s: "title" }],
    [{ v: "Datos de los últimos 6 meses", s: "bold" }],
    ["Mes", "Total", "Distribución"].map((v): XlsxCell => ({ v, s: "header" })),
  ];

  const monthlyChart = options.monthlyChart ?? [];
  const monthlyMax = Math.max(
    1,
    ...monthlyChart.map((item) => item.value),
  );
  monthlyChart.forEach((item) => {
    const bars = Math.round((item.value / monthlyMax) * 20);
    chartRows.push([
      text(item.label),
      { v: item.value, s: "money" },
      text(bars > 0 ? "█".repeat(bars) : " "),
    ]);
  });

  chartRows.push([], [{ v: "Distribución por categoría", s: "bold" }]);
  chartRows.push(
    ["Categoría", "Total", "% del total", "Distribución"].map(
      (v): XlsxCell => ({ v, s: "header" }),
    ),
  );

  const categoryChart = options.categoryChart ?? [];
  const categoryMax = Math.max(1, ...categoryChart.map((item) => item.value));
  categoryChart.forEach((item) => {
    const bars = Math.round((item.value / categoryMax) * 20);
    chartRows.push([
      text(item.label),
      { v: item.value, s: "money" },
      { v: total > 0 ? item.value / total : 0, s: "percent" },
      text(bars > 0 ? "█".repeat(bars) : " "),
    ]);
  });

  const grafico: XlsxSheet = {
    name: "Gráfico",
    rows: chartRows,
    colWidths: [22, 18, 14, 24],
  };

  return buildXlsx([detalle, resumen, grafico]);
}

/** Descarga el archivo en la web o lo comparte desde el celular. */
export async function guardarXlsx(bytes: Uint8Array, filename: string) {
  if (Platform.OS === "web") {
    const g: any = globalThis;
    const blob = new g.Blob([bytes], { type: XLSX_MIME });
    const nav = g.navigator;
    const esCelular =
      /iPhone|iPad|iPod|Android/i.test(nav?.userAgent ?? "") ||
      (nav?.maxTouchPoints > 1 && /Mac/i.test(nav?.platform ?? ""));

    // En el celular se abre el menú de compartir para guardarlo en Archivos / Drive.
    if (esCelular && typeof g.File === "function" && nav?.canShare) {
      const archivo = new g.File([blob], filename, { type: XLSX_MIME });
      if (nav.canShare({ files: [archivo] })) {
        try {
          await nav.share({ files: [archivo], title: filename });
          return;
        } catch (error: any) {
          if (error?.name === "AbortError") return;
        }
      }
    }

    const url = g.URL.createObjectURL(blob);
    const enlace = g.document.createElement("a");
    enlace.href = url;
    enlace.download = filename;
    g.document.body.appendChild(enlace);
    enlace.click();
    enlace.remove();
    setTimeout(() => g.URL.revokeObjectURL(url), 10000);
    return;
  }

  // Celular (app nativa): se guarda en la caché y se abre el menú de compartir (iOS).
  const FileSystem = require("expo-file-system");
  const uri = `${FileSystem.cacheDirectory}${filename}`;
  await FileSystem.writeAsStringAsync(uri, bytesToBase64(bytes), {
    encoding: FileSystem.EncodingType.Base64,
  });
  if (Platform.OS === "ios") {
    await Share.share({ url: uri });
  } else {
    throw new Error(
      "En Android el Excel se exporta desde la versión web de la app.",
    );
  }
}
