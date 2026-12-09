"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { z } from "zod";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { getAuthAndStoreCached } from "@/lib/supabase/auth";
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
  return getAuthAndStoreCached();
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

export async function updatePublicPoReadyAtAction(readyAtIso: string | null) {
  let normalized: string | null = null;
  if (readyAtIso && readyAtIso.trim()) {
    const parsed = new Date(readyAtIso);
    if (Number.isNaN(parsed.getTime())) {
      return { error: "Format jadwal ready tidak valid." };
    }
    normalized = parsed.toISOString();
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase
    .from("stores")
    .update({
      public_po_ready_at: normalized,
      updated_at: new Date().toISOString(),
    })
    .eq("id", store.id);

  if (error) return { error: error.message };
  revalidatePath("/po");
  revalidatePath(`/open-po/${store.id}`);
  return { success: true, readyAt: normalized };
}

export async function signOutAction() {
  if (isSupabaseConfigured()) {
    const supabase = await createClient();
    await supabase.auth.signOut();
  }
  redirect("/login");
}
