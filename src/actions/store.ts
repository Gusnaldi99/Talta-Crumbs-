"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import type { StoreRow } from "@/lib/supabase/types";
import { verifyQrisCrc } from "@/lib/domain/qris";

const updateStoreSchema = z.object({
  name: z.string().trim().min(1, "Nama toko wajib diisi").max(80),
  subtitle: z.string().trim().max(40).default("Bakery"),
  rounding_step: z.union([z.literal(500), z.literal(1000)]),
  qris_mode: z.enum(["EMVCO_STATIC", "IMAGE_STATIC", "RELAY"]).default("EMVCO_STATIC"),
  qris_static_payload: z.string().trim().nullable().optional(),
  qris_static_image_url: z.string().trim().nullable().optional(),
  receipt_footer: z.string().trim().max(120).default("(◕‿◕✿) Thank you for buying <3"),
});

export async function getAuthAndStore(): Promise<{
  userId: string;
  store: StoreRow;
}> {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/login");
  }

  const { data: existingStore } = await supabase
    .from("stores")
    .select("*")
    .eq("owner_id", user.id)
    .maybeSingle();

  if (existingStore) {
    return { userId: user.id, store: existingStore as StoreRow };
  }

  const { data: createdStore, error: createError } = await supabase
    .from("stores")
    .insert({
      owner_id: user.id,
      name: "Talta Crumbs",
      subtitle: "Bakery",
      rounding_step: 500,
      qris_mode: "EMVCO_STATIC",
      receipt_footer: "(◕‿◕✿) Thank you for buying <3",
    })
    .select("*")
    .single();

  if (createError || !createdStore) {
    throw new Error(createError?.message ?? "Gagal menginisialisasi toko.");
  }

  const store = createdStore as StoreRow;

  const { data: defaultPackaging } = await supabase
    .from("packaging_items")
    .insert([
      { store_id: store.id, name: "Plastik OPP", pack_price: 10000, units_per_pack: 100 },
      { store_id: store.id, name: "Label Nama", pack_price: 15000, units_per_pack: 100 },
      { store_id: store.id, name: "Plastik Bawang", pack_price: 10000, units_per_pack: 50 },
      { store_id: store.id, name: "Plastik Kresek", pack_price: 15000, units_per_pack: 50 },
    ])
    .select("id, name");

  if (defaultPackaging && defaultPackaging.length > 0) {
    const byName = new Map(defaultPackaging.map((p) => [p.name, p.id]));
    const rules = [
      byName.get("Plastik OPP") && {
        store_id: store.id,
        packaging_item_id: byName.get("Plastik OPP"),
        rule_type: "PER_PCS",
        min_qty: 1,
        max_qty: null,
        qty_used: 1,
      },
      byName.get("Label Nama") && {
        store_id: store.id,
        packaging_item_id: byName.get("Label Nama"),
        rule_type: "PER_ORDER",
        min_qty: 1,
        max_qty: null,
        qty_used: 1,
      },
      byName.get("Plastik Bawang") && {
        store_id: store.id,
        packaging_item_id: byName.get("Plastik Bawang"),
        rule_type: "QTY_RANGE",
        min_qty: 2,
        max_qty: 5,
        qty_used: 1,
      },
      byName.get("Plastik Kresek") && {
        store_id: store.id,
        packaging_item_id: byName.get("Plastik Kresek"),
        rule_type: "QTY_RANGE",
        min_qty: 6,
        max_qty: null,
        qty_used: 1,
      },
    ].filter(Boolean);

    if (rules.length > 0) {
      await supabase.from("packaging_rules").insert(rules);
    }
  }

  return { userId: user.id, store };
}

export async function updateStoreSettings(input: z.input<typeof updateStoreSchema>) {
  const parsed = updateStoreSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data pengaturan tidak valid." };
  }

  const payload = parsed.data.qris_static_payload?.trim() || null;
  if (payload && !verifyQrisCrc(payload)) {
    return {
      error: "String QRIS statis tidak valid (checksum EMVCo/CRC16 salah). Coba scan ulang gambar QRIS.",
    };
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase
    .from("stores")
    .update({
      name: parsed.data.name,
      subtitle: parsed.data.subtitle || "Bakery",
      rounding_step: parsed.data.rounding_step,
      qris_mode: parsed.data.qris_mode,
      qris_static_payload: payload,
      qris_static_image_url: parsed.data.qris_static_image_url ?? store.qris_static_image_url,
      receipt_footer: parsed.data.receipt_footer || "(◕‿◕✿) Thank you for buying <3",
      updated_at: new Date().toISOString(),
    })
    .eq("id", store.id);

  if (error) {
    return { error: error.message };
  }

  revalidatePath("/", "layout");
  return { success: true };
}

export async function togglePublicPoAction(enabled: boolean) {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase
    .from("stores")
    .update({
      public_po_enabled: enabled,
      updated_at: new Date().toISOString(),
    })
    .eq("id", store.id);

  if (error) return { error: error.message };
  revalidatePath("/po");
  revalidatePath(`/open-po/${store.id}`);
  return { success: true };
}

export async function updatePublicPoCategoriesAction(categories: string[]) {
  const cleaned = Array.from(
    new Set(categories.map((c) => c.trim()).filter((c) => c.length > 0 && c.length <= 50))
  );

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase
    .from("stores")
    .update({
      public_po_categories: cleaned,
      updated_at: new Date().toISOString(),
    })
    .eq("id", store.id);

  if (error) return { error: error.message };
  revalidatePath("/po");
  revalidatePath(`/open-po/${store.id}`);
  return { success: true, categories: cleaned };
}

export async function signOutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
