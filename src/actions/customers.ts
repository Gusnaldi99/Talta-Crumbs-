"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";

const customerSchema = z.object({
  id: z.string().uuid().nullable().optional(),
  name: z.string().trim().min(1, "Nama pelanggan wajib diisi").max(80),
  phone: z.string().trim().max(30).nullable().optional(),
  notes: z.string().trim().max(200).nullable().optional(),
});

function normalizeCustomerName(name: string): string {
  return name.trim().replace(/\s+/g, " ").toLowerCase();
}

export async function saveCustomerAction(input: z.input<typeof customerSchema>) {
  const parsed = customerSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data pelanggan tidak valid." };
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();
  const normalized = normalizeCustomerName(parsed.data.name);

  if (parsed.data.id) {
    const { error } = await supabase
      .from("customers")
      .update({
        name: parsed.data.name,
        normalized_name: normalized,
        phone: parsed.data.phone || null,
        notes: parsed.data.notes || null,
      })
      .eq("id", parsed.data.id)
      .eq("store_id", store.id);

    if (error) return { error: error.message };
  } else {
    const { error } = await supabase.from("customers").upsert(
      {
        store_id: store.id,
        name: parsed.data.name,
        normalized_name: normalized,
        phone: parsed.data.phone || null,
        notes: parsed.data.notes || null,
      },
      { onConflict: "store_id,normalized_name" }
    );

    if (error) return { error: error.message };
  }

  revalidatePath("/pelanggan");
  revalidatePath("/kasir");
  revalidatePath("/po");
  return { success: true };
}

export async function deleteCustomerAction(id: string) {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase
    .from("customers")
    .delete()
    .eq("id", id)
    .eq("store_id", store.id);

  if (error) return { error: error.message };
  revalidatePath("/pelanggan");
  revalidatePath("/kasir");
  revalidatePath("/po");
  return { success: true };
}
