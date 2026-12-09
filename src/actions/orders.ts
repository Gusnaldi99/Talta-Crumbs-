"use server";

import { randomBytes } from "crypto";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";
import { calculateBatchHpp } from "@/lib/domain/hpp";
import {
  calculateOrderPackaging,
  calculatePackagingUnitCost,
  type PackagingRuleInput,
} from "@/lib/domain/packaging";
import { formatJakartaYymmdd } from "@/lib/format";
import type {
  IngredientRow,
  PackagingItemRow,
  PackagingRuleRow,
  ProductRow,
  RecipeItemRow,
  TransactionItemRow,
  TransactionRow,
} from "@/lib/supabase/types";

const createOrderSchema = z.object({
  order_type: z.enum(["POS", "PREORDER"]),
  customer_name: z.string().trim().max(80).nullable().optional(),
  customer_phone: z.string().trim().max(30).nullable().optional(),
  delivery_address: z.string().trim().max(250).nullable().optional(),
  pickup_at: z.string().nullable().optional(),
  payment_method: z.enum(["CASH", "QRIS", "UNPAID"]),
  payment_status: z.enum(["UNPAID", "PENDING", "PAID"]).default("PAID"),
  cash_received: z.coerce.number().int().min(0).nullable().optional(),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        qty: z.coerce.number().int().positive(),
      })
    )
    .min(1, "Pilih minimal 1 produk."),
});

const updatePreOrderSchema = z.object({
  transaction_id: z.string().uuid(),
  customer_name: z.string().trim().min(1, "Nama pemesan wajib diisi").max(80),
  customer_phone: z.string().trim().max(30).nullable().optional(),
  delivery_address: z.string().trim().max(250).nullable().optional(),
  pickup_at: z.string().nullable().optional(),
  items: z
    .array(
      z.object({
        product_id: z.string().uuid(),
        qty: z.coerce.number().int().positive(),
      })
    )
    .min(1, "Pilih minimal 1 varian produk."),
});

function generateInvoiceCode(orderType: "POS" | "PREORDER"): string {
  const yymmdd = formatJakartaYymmdd(new Date());
  const rand = randomBytes(3).toString("hex").toUpperCase();
  return `${orderType === "PREORDER" ? "PO" : "ORD"}-${yymmdd}-${rand}`;
}

async function computeOrderSnapshots(
  supabase: Awaited<ReturnType<typeof createClient>>,
  storeId: string,
  items: Array<{ product_id: string; qty: number }>
) {
  const productIds = items.map((i) => i.product_id);

  const [prodRes, recipeRes, ingRes, packItemRes, packRuleRes] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .eq("store_id", storeId)
      .in("id", productIds),
    supabase
      .from("recipe_items")
      .select("*")
      .eq("store_id", storeId)
      .in("product_id", productIds),
    supabase.from("ingredients").select("*").eq("store_id", storeId),
    supabase
      .from("packaging_items")
      .select("*")
      .eq("store_id", storeId)
      .eq("is_active", true),
    supabase
      .from("packaging_rules")
      .select("*")
      .eq("store_id", storeId)
      .eq("is_active", true),
  ]);

  const prodMap = new Map(
    ((prodRes.data ?? []) as ProductRow[]).map((p) => [p.id, p])
  );
  const recipes = (recipeRes.data ?? []) as RecipeItemRow[];
  const ingMap = new Map(
    ((ingRes.data ?? []) as IngredientRow[]).map((i) => [i.id, i])
  );
  const packItemMap = new Map(
    ((packItemRes.data ?? []) as PackagingItemRow[]).map((p) => [p.id, p])
  );
  const packRules = (packRuleRes.data ?? []) as PackagingRuleRow[];

  let totalAmount = 0;
  let totalHpp = 0;
  let totalCookiesQty = 0;

  const itemSnapshots: Array<{
    product_id: string;
    product_name_snapshot: string;
    qty: number;
    unit_hpp_snapshot: number;
    unit_price_snapshot: number;
  }> = [];

  for (const reqItem of items) {
    const product = prodMap.get(reqItem.product_id);
    if (!product) {
      return { error: "Salah satu produk tidak ditemukan." as const };
    }

    const prodRecipes = recipes
      .filter((r) => r.product_id === product.id)
      .map((r) => {
        const ing = ingMap.get(r.ingredient_id);
        return {
          purchasePrice: ing?.purchase_price ?? 0,
          conversionRate: Number(ing?.conversion_rate ?? 1),
          quantityUsed: Number(r.quantity_used),
        };
      });

    const { unitHpp } = calculateBatchHpp(prodRecipes, product.yield_per_batch);
    const unitPrice = Number(product.selling_price);

    totalAmount += unitPrice * reqItem.qty;
    totalHpp += unitHpp * reqItem.qty;
    totalCookiesQty += reqItem.qty;

    itemSnapshots.push({
      product_id: product.id,
      product_name_snapshot: product.name,
      qty: reqItem.qty,
      unit_hpp_snapshot: unitHpp,
      unit_price_snapshot: unitPrice,
    });
  }

  const ruleInputs: PackagingRuleInput[] = packRules
    .map((rule) => {
      const pItem = packItemMap.get(rule.packaging_item_id);
      if (!pItem) return null;
      return {
        packagingItemId: pItem.id,
        name: pItem.name,
        unitCost: calculatePackagingUnitCost(pItem.pack_price, pItem.units_per_pack),
        ruleType: rule.rule_type,
        minQty: rule.min_qty,
        maxQty: rule.max_qty,
        qtyUsed: rule.qty_used,
        isActive: rule.is_active,
      };
    })
    .filter((r): r is PackagingRuleInput => r !== null);

  const packagingCalc = calculateOrderPackaging(totalCookiesQty, ruleInputs);

  return {
    totalAmount,
    totalHpp,
    packagingCalc,
    itemSnapshots,
  };
}

export async function createOrderAction(
  input: z.input<typeof createOrderSchema>
): Promise<{
  error?: string;
  transaction?: TransactionRow;
  items?: TransactionItemRow[];
}> {
  const parsed = createOrderSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data pesanan tidak valid." };
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const calc = await computeOrderSnapshots(supabase, store.id, parsed.data.items);
  if ("error" in calc) {
    return { error: calc.error };
  }

  const { totalAmount, totalHpp, packagingCalc, itemSnapshots } = calc;

  let cashReceived: number | null = null;
  let changeAmount: number | null = null;
  if (parsed.data.payment_method === "CASH") {
    const providedCash = parsed.data.cash_received ?? totalAmount;
    if (providedCash < totalAmount) {
      return {
        error: "Uang tunai yang diterima kurang dari total tagihan.",
      };
    }
    cashReceived = providedCash;
    changeAmount = cashReceived - totalAmount;
  }

  let customerId: string | null = null;
  const cleanCustomerName = parsed.data.customer_name?.trim() || null;

  if (cleanCustomerName) {
    const normalized = cleanCustomerName.replace(/\s+/g, " ").toLowerCase();
    const { data: customerRow } = await supabase
      .from("customers")
      .upsert(
        {
          store_id: store.id,
          name: cleanCustomerName,
          normalized_name: normalized,
          phone: parsed.data.customer_phone?.trim() || null,
          address: parsed.data.delivery_address?.trim() || null,
          last_order_at: new Date().toISOString(),
        },
        { onConflict: "store_id,normalized_name" }
      )
      .select("id")
      .single();

    customerId = customerRow?.id ?? null;
  }

  const isPaid = parsed.data.payment_status === "PAID";
  const invoiceCode = generateInvoiceCode(parsed.data.order_type);

  const { data: rpcData, error: rpcErr } = await supabase.rpc("create_order_atomic", {
    p_store_id: store.id,
    p_customer_id: customerId,
    p_customer_name_snapshot: cleanCustomerName,
    p_delivery_address_snapshot: parsed.data.delivery_address?.trim() || null,
    p_invoice_code: invoiceCode,
    p_order_type: parsed.data.order_type,
    p_production_status: parsed.data.order_type === "PREORDER" ? "WAITING" : "COMPLETED",
    p_pickup_at: parsed.data.pickup_at || null,
    p_payment_method: parsed.data.payment_method,
    p_payment_status: parsed.data.payment_status,
    p_total_amount: totalAmount,
    p_total_hpp: totalHpp,
    p_total_packaging_cost: packagingCalc.totalPackagingCost,
    p_packaging_snapshot: packagingCalc.items,
    p_cash_received: cashReceived,
    p_change_amount: changeAmount,
    p_paid_at: isPaid ? new Date().toISOString() : null,
    p_items: itemSnapshots,
  });

  if (rpcErr || !rpcData) {
    return { error: rpcErr?.message ?? "Gagal menyimpan transaksi." };
  }

  const result = rpcData as {
    transaction: TransactionRow;
    items: TransactionItemRow[];
  };

  revalidatePath("/");
  revalidatePath("/kasir");
  revalidatePath("/po");
  revalidatePath("/pelanggan");

  return {
    transaction: result.transaction,
    items: result.items ?? [],
  };
}

export async function markOrderPaidAction(
  transactionId: string,
  method: "CASH" | "QRIS"
) {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase
    .from("transactions")
    .update({
      payment_method: method,
      payment_status: "PAID",
      paid_at: new Date().toISOString(),
    })
    .eq("id", transactionId)
    .eq("store_id", store.id)
    .neq("payment_status", "VOIDED");

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/kasir");
  revalidatePath("/po");
  return { success: true };
}

export async function updatePreOrderAction(
  input: z.input<typeof updatePreOrderSchema>
) {
  const parsed = updatePreOrderSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data PO tidak valid." };
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const calc = await computeOrderSnapshots(supabase, store.id, parsed.data.items);
  if ("error" in calc) {
    return { error: calc.error };
  }

  const { totalAmount, totalHpp, packagingCalc, itemSnapshots } = calc;

  const normalized = parsed.data.customer_name.replace(/\s+/g, " ").toLowerCase();
  const { data: customerRow } = await supabase
    .from("customers")
    .upsert(
      {
        store_id: store.id,
        name: parsed.data.customer_name,
        normalized_name: normalized,
        phone: parsed.data.customer_phone?.trim() || null,
        address: parsed.data.delivery_address?.trim() || null,
        last_order_at: new Date().toISOString(),
      },
      { onConflict: "store_id,normalized_name" }
    )
    .select("id")
    .single();

  const { error: rpcErr } = await supabase.rpc("update_preorder_atomic", {
    p_store_id: store.id,
    p_transaction_id: parsed.data.transaction_id,
    p_customer_id: customerRow?.id ?? null,
    p_customer_name_snapshot: parsed.data.customer_name,
    p_delivery_address_snapshot: parsed.data.delivery_address?.trim() || null,
    p_pickup_at: parsed.data.pickup_at || null,
    p_total_amount: totalAmount,
    p_total_hpp: totalHpp,
    p_total_packaging_cost: packagingCalc.totalPackagingCost,
    p_packaging_snapshot: packagingCalc.items,
    p_items: itemSnapshots,
  });

  if (rpcErr) return { error: rpcErr.message };

  revalidatePath("/po");
  revalidatePath("/");
  revalidatePath("/pelanggan");
  return { success: true };
}

export async function deletePreOrderAction(transactionId: string) {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { data: tx } = await supabase
    .from("transactions")
    .select("id, payment_status")
    .eq("id", transactionId)
    .eq("store_id", store.id)
    .eq("order_type", "PREORDER")
    .single();

  if (!tx) return { error: "Pesanan PO tidak ditemukan." };

  if (tx.payment_status === "PAID") {
    const { error } = await supabase
      .from("transactions")
      .update({
        payment_status: "VOIDED",
        void_reason: "Dibatalkan dari halaman PO",
      })
      .eq("id", transactionId)
      .eq("store_id", store.id)
      .eq("order_type", "PREORDER");
    if (error) return { error: error.message };
  } else {
    const { error } = await supabase
      .from("transactions")
      .delete()
      .eq("id", transactionId)
      .eq("store_id", store.id)
      .eq("order_type", "PREORDER");
    if (error) return { error: error.message };
  }

  revalidatePath("/po");
  revalidatePath("/");
  return { success: true };
}

export async function updateProductionStatusAction(
  transactionId: string,
  status: "WAITING" | "BAKING" | "READY" | "COMPLETED" | "ARCHIVED"
) {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase
    .from("transactions")
    .update({ production_status: status })
    .eq("id", transactionId)
    .eq("store_id", store.id);

  if (error) return { error: error.message };

  revalidatePath("/po");
  revalidatePath("/");
  return { success: true };
}

export async function bulkUpdateProductionStatusAction(
  transactionIds: string[],
  status: "WAITING" | "BAKING" | "READY" | "COMPLETED"
) {
  const cleanIds = Array.from(new Set(transactionIds.filter(Boolean)));
  if (cleanIds.length === 0) {
    return { error: "Tidak ada pesanan PO yang dipilih." };
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase
    .from("transactions")
    .update({ production_status: status })
    .in("id", cleanIds)
    .eq("store_id", store.id)
    .eq("order_type", "PREORDER")
    .neq("payment_status", "VOIDED");

  if (error) return { error: error.message };

  revalidatePath("/po");
  revalidatePath("/");
  return { success: true, count: cleanIds.length };
}

export async function voidOrderAction(transactionId: string, reason: string) {
  const cleanReason = reason.trim();
  if (!cleanReason) {
    return { error: "Tuliskan alasan pembatalan transaksi." };
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { error } = await supabase
    .from("transactions")
    .update({
      payment_status: "VOIDED",
      void_reason: cleanReason,
    })
    .eq("id", transactionId)
    .eq("store_id", store.id);

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/kasir");
  revalidatePath("/po");
  return { success: true };
}
