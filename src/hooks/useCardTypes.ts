// src/hooks/useCardTypes.ts
import { useFocusEffect } from "@react-navigation/native";
import { useCallback, useMemo, useState } from "react";
import { supabase } from "../../supabase";
import { CREDIT_CARD_BRANDS } from "../constants/paymentMethods";

export interface CardType {
  id: string;
  name: string;
  sort_order: number;
  payment_due_day: number | null;
}

const normalizar = (name: string) => name.trim().toLowerCase();

/**
 * Tipos de tarjeta de crédito del usuario (VISA, American Express, etc.).
 * Si todavía no existe la tabla `card_types`, usa los tipos por defecto.
 */
export function useCardTypes() {
  const [items, setItems] = useState<CardType[]>([]);
  const [loading, setLoading] = useState(true);
  const [available, setAvailable] = useState(true);

  const load = useCallback(async () => {
    try {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user) return;

      const consultar = () =>
        supabase
          .from("card_types")
          .select("*")
          .eq("user_id", user.id)
          .order("sort_order", { ascending: true })
          .order("created_at", { ascending: true });

      const primera = await consultar();
      if (primera.error) {
        setAvailable(false);
        setItems([]);
        return;
      }

      let lista: CardType[] = primera.data || [];
      if (lista.length === 0) {
        const sembrado = await supabase.from("card_types").upsert(
          CREDIT_CARD_BRANDS.map((name, index) => ({
            user_id: user.id,
            name,
            sort_order: index,
          })),
          { onConflict: "user_id,name", ignoreDuplicates: true },
        );
        if (!sembrado.error) {
          const segunda = await consultar();
          lista = segunda.data || [];
        }
      }
      setAvailable(true);
      setItems(lista);
    } finally {
      setLoading(false);
    }
  }, []);

  useFocusEffect(
    useCallback(() => {
      load();
    }, [load]),
  );

  const validarNombre = (name: string, ignorarId?: string) => {
    const limpio = name.trim();
    if (!limpio) throw new Error("Escribí un nombre para la tarjeta.");
    const repetido = items.some(
      (item) =>
        item.id !== ignorarId && normalizar(item.name) === normalizar(limpio),
    );
    if (repetido)
      throw new Error("Ya existe un tipo de tarjeta con ese nombre.");
    return limpio;
  };

  const add = async (name: string, paymentDueDay: number | null) => {
    const limpio = validarNombre(name);
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;
    const { data, error } = await supabase
      .from("card_types")
      .insert([
        {
          user_id: user.id,
          name: limpio,
          sort_order: items.length,
          payment_due_day: paymentDueDay,
        },
      ])
      .select("*")
      .single();
    if (error) throw error;
    setItems((prev) => [...prev, data]);
  };

  /** Renombra el tipo y actualiza los gastos que ya lo usaban. */
  const rename = async (
    id: string,
    name: string,
    paymentDueDay: number | null,
  ) => {
    const limpio = validarNombre(name, id);
    const actual = items.find((item) => item.id === id);
    if (!actual) return;
    const {
      data: { user },
    } = await supabase.auth.getUser();
    if (!user) return;

    const { error } = await supabase
      .from("card_types")
      .update({ name: limpio, payment_due_day: paymentDueDay })
      .eq("id", id)
      .eq("user_id", user.id);
    if (error) throw error;

    if (actual.name !== limpio) {
      const { error: gastosError } = await supabase
        .from("transactions")
        .update({ card_brand: limpio })
        .eq("user_id", user.id)
        .eq("card_brand", actual.name);
      if (gastosError) throw gastosError;
      // Mantiene los pagos de resúmenes ya marcados (si la tabla existe).
      await supabase
        .from("card_statement_payments")
        .update({ card_type: limpio })
        .eq("user_id", user.id)
        .eq("card_type", actual.name);
    }
    setItems((prev) =>
      prev.map((item) =>
        item.id === id
          ? { ...item, name: limpio, payment_due_day: paymentDueDay }
          : item,
      ),
    );
  };

  const remove = async (id: string) => {
    if (items.length <= 1) {
      throw new Error("Tiene que quedar al menos un tipo de tarjeta.");
    }
    const { error } = await supabase.from("card_types").delete().eq("id", id);
    if (error) throw error;
    setItems((prev) => prev.filter((item) => item.id !== id));
  };

  const names =
    available && items.length > 0
      ? items.map((item) => item.name)
      : CREDIT_CARD_BRANDS;
  const paymentDueDays = useMemo(() => {
    const result: Record<string, number> = {};
    items.forEach((item) => {
      if (item.payment_due_day) {
        result[item.name] = item.payment_due_day;
      }
    });
    return result;
  }, [items]);

  return {
    items,
    names,
    paymentDueDays,
    loading,
    available,
    reload: load,
    add,
    rename,
    remove,
  };
}
