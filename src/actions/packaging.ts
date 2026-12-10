"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";

const packagingItemSchema = z.object({
  name: z.string().trim().min(1, "Nama packing wajib diisi").max(80),
  pack_price: z.coerce.number().int().min(0, "Harga pack tidak boleh negatif"),
  units_per_pack: z.coerce.number().int().positive("Isi per pack harus > 0"),
});

const packagingRuleSchema = z.object({
  category: z.string().trim().min(1, "Kategori produk wajib diisi").max(50).default("Cookies"),
  packaging_item_id: z.string().uuid(),
  rule_type: z.enum(["PER_PCS", "PER_ORDER", "QTY_RANGE", "PER_STEP"]),
  min_qty: z.coerce.number().int().min(1).default(1),
  max_qty: z.coerce.number().int().min(1).nullable().optional(),
  step_size: z.coerce.number().int().min(1).nullable().optional(),
  qty_used: z.coerce.number().int().min(1).default(1),
  is_active: z.boolean().default(true),
});

function revalidatePackingPaths() {
  revalidatePath("/packing");
  revalidatePath("/bahan");
  revalidatePath("/kasir");
  revalidatePath("/po");
}

export async function createPackagingItemAction(
  input: z.input<typeof packagingItemSchema>
) {
  const parsed = packagingItemSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data packing tidak valid." };
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase.from("packaging_items").insert({
    store_id: store.id,
    ...parsed.data,
  });

  if (error) return { error: error.message };
  revalidatePackingPaths();
  return { success: true };
}

export async function updatePackagingItemAction(
  id: string,
  input: z.input<typeof packagingItemSchema>
) {
  const parsed = packagingItemSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data packing tidak valid." };
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase
    .from("packaging_items")
    .update({ ...parsed.data, updated_at: new Date().toISOString() })
    .eq("id", id)
    .eq("store_id", store.id);

  if (error) return { error: error.message };
  revalidatePackingPaths();
  return { success: true };
}

export async function savePackagingRuleAction(
  id: string | null,
  input: z.input<typeof packagingRuleSchema>
) {
  const parsed = packagingRuleSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Aturan packing tidak valid." };
  }

  const needsRange =
    parsed.data.rule_type === "QTY_RANGE" || parsed.data.rule_type === "PER_STEP";
  const maxQty = needsRange ? parsed.data.max_qty ?? null : null;
  if (maxQty !== null && maxQty < parsed.data.min_qty) {
    return { error: "Batas maksimal qty harus lebih besar atau sama dengan minimal qty." };
  }
  const stepSize =
    parsed.data.rule_type === "PER_STEP" ? parsed.data.step_size ?? 2 : null;

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const payload = {
    store_id: store.id,
    category: parsed.data.category,
    packaging_item_id: parsed.data.packaging_item_id,
    rule_type: parsed.data.rule_type,
    min_qty: needsRange ? parsed.data.min_qty : 1,
    max_qty: maxQty,
    step_size: stepSize,
    qty_used: parsed.data.qty_used,
    is_active: parsed.data.is_active,
  };

  const { error } = id
    ? await supabase
        .from("packaging_rules")
        .update(payload)
        .eq("id", id)
        .eq("store_id", store.id)
    : await supabase.from("packaging_rules").insert(payload);

  if (error) return { error: error.message };
  revalidatePackingPaths();
  return { success: true };
}

export async function deletePackagingRuleAction(id: string) {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase
    .from("packaging_rules")
    .delete()
    .eq("id", id)
    .eq("store_id", store.id);

  if (error) return { error: error.message };
  revalidatePackingPaths();
  return { success: true };
}

export async function seedDefaultCategoryPackingAction() {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase.rpc("seed_default_category_packing", {
    p_store_id: store.id,
  });

  if (error) return { error: error.message };
  revalidatePackingPaths();
  return { success: true };
}
