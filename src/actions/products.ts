"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";

const recipeItemInputSchema = z.object({
  ingredient_id: z.string().uuid(),
  quantity_used: z.coerce.number().positive("Takaran bahan harus > 0"),
});

const saveProductSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1, "Nama produk wajib diisi").max(100),
  category: z.string().trim().min(1, "Kategori produk wajib diisi").max(50).default("Cookies"),
  image_url: z.string().trim().nullable().optional(),
  yield_per_batch: z.coerce.number().int().positive("Hasil per batch harus > 0"),
  target_margin_pct: z.coerce.number().min(0).max(95).default(40),
  selling_price: z.coerce.number().int().min(0, "Harga jual tidak boleh negatif"),
  recipe_items: z.array(recipeItemInputSchema),
});

export async function saveProductAction(input: z.input<typeof saveProductSchema>) {
  const parsed = saveProductSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data produk tidak valid." };
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase.rpc("save_product_with_recipe", {
    p_store_id: store.id,
    p_product_id: parsed.data.id ?? null,
    p_name: parsed.data.name,
    p_category: parsed.data.category,
    p_image_url: parsed.data.image_url ?? null,
    p_yield_per_batch: parsed.data.yield_per_batch,
    p_target_margin_pct: parsed.data.target_margin_pct,
    p_selling_price: parsed.data.selling_price,
    p_recipe_items: parsed.data.recipe_items,
  });

  if (error) return { error: error.message };

  revalidatePath("/resep");
  revalidatePath("/kasir");
  revalidatePath("/po");
  return { success: true };
}

export async function archiveProductAction(id: string) {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase
    .from("products")
    .update({ is_active: false, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("store_id", store.id);

  if (error) return { error: error.message };
  revalidatePath("/resep");
  revalidatePath("/kasir");
  revalidatePath("/po");
  return { success: true };
}
