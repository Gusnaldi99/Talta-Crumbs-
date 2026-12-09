"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";

const ingredientSchema = z.object({
  name: z.string().trim().min(1, "Nama bahan wajib diisi").max(100),
  category: z.string().trim().min(1).max(50).default("Bahan Kering"),
  purchase_unit: z.string().trim().min(1).max(30).default("kg"),
  purchase_price: z.coerce.number().int().min(0, "Harga tidak boleh negatif"),
  base_unit: z.string().trim().min(1).max(30).default("gram"),
  conversion_rate: z.coerce.number().positive("Konversi harus lebih dari 0"),
});

export async function createIngredientAction(input: z.input<typeof ingredientSchema>) {
  const parsed = ingredientSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data bahan tidak valid." };
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase.from("ingredients").insert({
    store_id: store.id,
    ...parsed.data,
  });

  if (error) return { error: error.message };
  revalidatePath("/bahan");
  revalidatePath("/resep");
  return { success: true };
}

export async function updateIngredientPriceAction(id: string, newPriceRaw: number) {
  const newPrice = Math.round(Number(newPriceRaw));
  if (!Number.isFinite(newPrice) || newPrice < 0) {
    return { error: "Harga baru tidak valid." };
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { data: current, error: fetchErr } = await supabase
    .from("ingredients")
    .select("id, purchase_price")
    .eq("id", id)
    .eq("store_id", store.id)
    .single();

  if (fetchErr || !current) {
    return { error: "Bahan tidak ditemukan." };
  }

  const oldPrice = Number(current.purchase_price);
  if (oldPrice === newPrice) {
    return { success: true };
  }

  const { error: updateErr } = await supabase
    .from("ingredients")
    .update({ purchase_price: newPrice, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("store_id", store.id);

  if (updateErr) return { error: updateErr.message };

  await supabase.from("ingredient_price_history").insert({
    store_id: store.id,
    ingredient_id: id,
    old_price: oldPrice,
    new_price: newPrice,
  });

  revalidatePath("/bahan");
  revalidatePath("/resep");
  return { success: true };
}

export async function archiveIngredientAction(id: string) {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase
    .from("ingredients")
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("store_id", store.id);

  if (error) return { error: error.message };
  revalidatePath("/bahan");
  revalidatePath("/resep");
  return { success: true };
}
