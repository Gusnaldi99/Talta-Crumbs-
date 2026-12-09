"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";

const costSchema = z.object({
  title: z.string().trim().min(1, "Nama biaya wajib diisi").max(100),
  category: z.string().trim().min(1).max(50).default("Operasional"),
  amount: z.coerce.number().int().min(0, "Nominal tidak boleh negatif"),
  period_month: z.string().regex(/^\d{4}-\d{2}-01$/, "Format bulan tidak valid"),
  is_recurring: z.boolean().default(false),
});

export async function createOperationalCostAction(
  input: z.input<typeof costSchema>
) {
  const parsed = costSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data biaya tidak valid." };
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase.from("operational_costs").insert({
    store_id: store.id,
    ...parsed.data,
  });

  if (error) return { error: error.message };
  revalidatePath("/biaya");
  revalidatePath("/");
  return { success: true };
}

export async function deleteOperationalCostAction(id: string) {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase
    .from("operational_costs")
    .delete()
    .eq("id", id)
    .eq("store_id", store.id);

  if (error) return { error: error.message };
  revalidatePath("/biaya");
  revalidatePath("/");
  return { success: true };
}

export async function copyRecurringCostsAction(targetMonth: string) {
  if (!/^\d{4}-\d{2}-01$/.test(targetMonth)) {
    return { error: "Format bulan target tidak valid." };
  }

  const [y, m] = targetMonth.split("-").map(Number);
  const prevDate = new Date(y, m - 2, 1);
  const prevMonth = `${prevDate.getFullYear()}-${String(
    prevDate.getMonth() + 1
  ).padStart(2, "0")}-01`;

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { data: recurring } = await supabase
    .from("operational_costs")
    .select("title, category, amount, is_recurring")
    .eq("store_id", store.id)
    .eq("period_month", prevMonth)
    .eq("is_recurring", true);

  if (!recurring || recurring.length === 0) {
    return { error: "Tidak ada biaya berulang di bulan sebelumnya untuk disalin." };
  }

  const { error } = await supabase.from("operational_costs").insert(
    recurring.map((r) => ({
      store_id: store.id,
      title: r.title,
      category: r.category,
      amount: r.amount,
      period_month: targetMonth,
      is_recurring: true,
    }))
  );

  if (error) return { error: error.message };
  revalidatePath("/biaya");
  revalidatePath("/");
  return { success: true, count: recurring.length };
}
