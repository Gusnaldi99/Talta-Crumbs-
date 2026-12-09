"use server";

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
    .min(1, "Pilih minimal 1 menu cookies."),
});

function generateInvoiceCode(orderType: "POS" | "PREORDER"): string {
  const now = new Date();
  const yy = String(now.getFullYear()).slice(-2);
  const mm = String(now.getMonth() + 1).padStart(2, "0");
  const dd = String(now.getDate()).padStart(2, "0");
  const rand = Math.random().toString(36).slice(2, 6).toUpperCase();
  return `${orderType === "PREORDER" ? "PO" : "ORD"}-${yy}${mm}${dd}-${rand}`;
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

  const productIds = parsed.data.items.map((i) => i.product_id);

  const [prodRes, recipeRes, ingRes, packItemRes, packRuleRes] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .eq("store_id", store.id)
      .in("id", productIds),
    supabase
      .from("recipe_items")
      .select("*")
      .eq("store_id", store.id)
      .in("product_id", productIds),
    supabase.from("ingredients").select("*").eq("store_id", store.id),
    supabase
      .from("packaging_items")
      .select("*")
      .eq("store_id", store.id)
      .eq("is_active", true),
    supabase
      .from("packaging_rules")
      .select("*")
      .eq("store_id", store.id)
      .eq("is_active", true),
  ]);

  const products = (prodRes.data ?? []) as ProductRow[];
  const recipes = (recipeRes.data ?? []) as RecipeItemRow[];
  const ingredients = (ingRes.data ?? []) as IngredientRow[];
  const packItems = (packItemRes.data ?? []) as PackagingItemRow[];
  const packRules = (packRuleRes.data ?? []) as PackagingRuleRow[];

  const prodMap = new Map(products.map((p) => [p.id, p]));
  const ingMap = new Map(ingredients.map((i) => [i.id, i]));
  const packItemMap = new Map(packItems.map((p) => [p.id, p]));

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

  for (const reqItem of parsed.data.items) {
    const product = prodMap.get(reqItem.product_id);
    if (!product) {
      return { error: "Salah satu produk tidak ditemukan." };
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

  // Server-authoritative dynamic packaging calculation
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

  // Upsert customer for fast repeat order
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

  const cashReceived =
    parsed.data.payment_method === "CASH"
      ? Math.max(totalAmount, parsed.data.cash_received ?? totalAmount)
      : null;
  const changeAmount =
    cashReceived !== null ? Math.max(0, cashReceived - totalAmount) : null;

  const isPaid = parsed.data.payment_status === "PAID";
  const invoiceCode = generateInvoiceCode(parsed.data.order_type);

  const { data: txData, error: txErr } = await supabase
    .from("transactions")
    .insert({
      store_id: store.id,
      customer_id: customerId,
      customer_name_snapshot: cleanCustomerName,
      delivery_address_snapshot: parsed.data.delivery_address?.trim() || null,
      invoice_code: invoiceCode,
      order_type: parsed.data.order_type,
      production_status: parsed.data.order_type === "PREORDER" ? "WAITING" : "COMPLETED",
      pickup_at: parsed.data.pickup_at || null,
      payment_method: parsed.data.payment_method,
      payment_status: parsed.data.payment_status,
      total_amount: totalAmount,
      total_hpp: totalHpp,
      total_packaging_cost: packagingCalc.totalPackagingCost,
      packaging_snapshot: packagingCalc.items,
      cash_received: cashReceived,
      change_amount: changeAmount,
      paid_at: isPaid ? new Date().toISOString() : null,
    })
    .select("*")
    .single();

  if (txErr || !txData) {
    return { error: txErr?.message ?? "Gagal menyimpan transaksi." };
  }

  const txRow = txData as TransactionRow;

  const { data: insertedItems, error: itemsErr } = await supabase
    .from("transaction_items")
    .insert(
      itemSnapshots.map((item) => ({
        store_id: store.id,
        transaction_id: txRow.id,
        ...item,
      }))
    )
    .select("*");

  if (itemsErr) {
    return { error: itemsErr.message };
  }

  revalidatePath("/");
  revalidatePath("/kasir");
  revalidatePath("/po");
  revalidatePath("/pelanggan");

  return {
    transaction: txRow,
    items: (insertedItems ?? []) as TransactionItemRow[],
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
    .eq("store_id", store.id);

  if (error) return { error: error.message };

  revalidatePath("/");
  revalidatePath("/kasir");
  revalidatePath("/po");
  return { success: true };
}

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
    .min(1, "Pilih minimal 1 varian cookies."),
});

export async function updatePreOrderAction(
  input: z.input<typeof updatePreOrderSchema>
) {
  const parsed = updatePreOrderSchema.safeParse(input);
  if (!parsed.success) {
    return { error: parsed.error.issues[0]?.message ?? "Data PO tidak valid." };
  }

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const productIds = parsed.data.items.map((i) => i.product_id);
  const [prodRes, recipeRes, ingRes, packItemRes, packRuleRes] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .eq("store_id", store.id)
      .in("id", productIds),
    supabase
      .from("recipe_items")
      .select("*")
      .eq("store_id", store.id)
      .in("product_id", productIds),
    supabase.from("ingredients").select("*").eq("store_id", store.id),
    supabase
      .from("packaging_items")
      .select("*")
      .eq("store_id", store.id)
      .eq("is_active", true),
    supabase
      .from("packaging_rules")
      .select("*")
      .eq("store_id", store.id)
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

  for (const reqItem of parsed.data.items) {
    const product = prodMap.get(reqItem.product_id);
    if (!product) return { error: "Salah satu produk tidak ditemukan." };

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

  const { error: updateErr } = await supabase
    .from("transactions")
    .update({
      customer_id: customerRow?.id ?? null,
      customer_name_snapshot: parsed.data.customer_name,
      delivery_address_snapshot: parsed.data.delivery_address?.trim() || null,
      pickup_at: parsed.data.pickup_at || null,
      total_amount: totalAmount,
      total_hpp: totalHpp,
      total_packaging_cost: packagingCalc.totalPackagingCost,
      packaging_snapshot: packagingCalc.items,
    })
    .eq("id", parsed.data.transaction_id)
    .eq("store_id", store.id);

  if (updateErr) return { error: updateErr.message };

  await supabase
    .from("transaction_items")
    .delete()
    .eq("transaction_id", parsed.data.transaction_id)
    .eq("store_id", store.id);

  const { error: itemsErr } = await supabase.from("transaction_items").insert(
    itemSnapshots.map((item) => ({
      store_id: store.id,
      transaction_id: parsed.data.transaction_id,
      ...item,
    }))
  );

  if (itemsErr) return { error: itemsErr.message };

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
      .eq("store_id", store.id);
    if (error) return { error: error.message };
  } else {
    const { error } = await supabase
      .from("transactions")
      .delete()
      .eq("id", transactionId)
      .eq("store_id", store.id);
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
