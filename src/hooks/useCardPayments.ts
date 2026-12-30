// src/hooks/useCardPayments.ts
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useState } from "react";
import { supabase } from "../../supabase";

const keyOf = (brand: string, month: string) => `${brand}|${month}`;

/** Resúmenes de tarjeta marcados como pagos (por tarjeta y mes). */
export function useCardPayments() {
  const [payments, setPayments] = useState<Record<string, boolean>>({});
  const [available, setAvailable] = useState(true);

  const load = useCallback(async () => {
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { data, error } = await supabase
      .from("card_statement_payments")
      .select("card_type, month, paid")
      .eq("user_id", user.id);
    // Si la tabla todavía no existe (falta correr la migración), se ocultan los botones.
    if (error) {
      setAvailable(false);
      return;
    }
    const mapa: Record<string, boolean> = {};
    (data || []).forEach((fila) => {
      mapa[keyOf(fila.card_type, fila.month)] = !!fila.paid;
    });
    setPayments(mapa);
    setAvailable(true);
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const isPaid = (brand: string, month: string) =>
    !!payments[keyOf(brand, month)];

  const setPaid = async (brand: string, month: string, paid: boolean) => {
    const anterior = payments[keyOf(brand, month)] ?? false;
    setPayments((prev) => ({ ...prev, [keyOf(brand, month)]: paid }));
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) throw new Error("Sesión no encontrada.");
      const { error } = await supabase.from("card_statement_payments").upsert(
        [
          {
            user_id: user.id,
            card_type: brand,
            month,
            paid,
            paid_at: new Date().toISOString(),
          },
        ],
        { onConflict: "user_id,card_type,month" },
      );
      if (error) throw error;
    } catch (error) {
      setPayments((prev) => ({ ...prev, [keyOf(brand, month)]: anterior }));
      throw error;
    }
  };

  return { isPaid, setPaid, payments, available, reload: load };
}
