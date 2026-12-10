"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";

const saveProductSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1, "Nama produk wajib diisi").max(100),
  category: z.string().trim().min(1, "Kategori produk wajib diisi").max(50).default("Cookies"),
  image_url: z.string().trim().nullable().optional(),
  manual_hpp: z.coerce.number().int().min(0, "HPP tidak boleh negatif"),
  selling_price: z.coerce.number().int().min(0, "Harga jual tidak boleh negatif"),
});

function revalidateCatalogPaths() {
  revalidatePath("/katalog");
  revalidatePath("/resep");
  revalidatePath("/kasir");
  revalidatePath("/po");
}

export async function saveProductAction(input: z.input<typeof saveProductSchema>) {
  const parsed = saveProductSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data produk tidak valid." };
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const payload = {
    name: parsed.data.name,
    category: parsed.data.category,
    image_url: parsed.data.image_url ?? null,
    manual_hpp: parsed.data.manual_hpp,
    selling_price: parsed.data.selling_price,
    updated_at: new Date().toISOString(),
  };

  if (parsed.data.id) {
    const { error } = await supabase
      .from("products")
      .update(payload)
      .eq("id", parsed.data.id)
      .eq("store_id", store.id);
    if (error) return { error: error.message };
  } else {
    const { error } = await supabase.from("products").insert({
      store_id: store.id,
      ...payload,
    });
    if (error) return { error: error.message };
  }

  revalidateCatalogPaths();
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
  revalidateCatalogPaths();
  return { success: true };
}
