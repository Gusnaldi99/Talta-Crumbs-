import { formatRupiah } from "@/lib/format";

export interface PoVariantOrder {
  items: Array<{
    productId: string | null;
    productName: string;
    qty: number;
  }>;
}

export interface VariantSummary {
  productId: string | null;
  productName: string;
  totalQty: number;
}

export interface ProductRecipeMapEntry {
  yieldPerBatch: number;
  recipeItems: Array<{
    ingredientId: string;
    name: string;
    baseUnit: string;
    quantityUsed: number;
  }>;
}

export interface IngredientNeedSummary {
  ingredientId: string;
  name: string;
  baseUnit: string;
  totalQuantity: number;
}

export interface PreOrderWhatsAppInput {
  storeName: string;
  customerName: string;
  invoiceCode: string;
  pickupLabel: string;
  items: Array<{
    name: string;
    qty: number;
    subtotal: number;
  }>;
  totalAmount: number;
  paymentStatusLabel: string;
  trackingUrl?: string;
}

export function summarizePoByVariant(orders: PoVariantOrder[]): VariantSummary[] {
  const byKey = new Map<string, VariantSummary>();

  for (const order of orders) {
    for (const item of order.items) {
      const key = item.productId ?? `name:${item.productName.toLowerCase()}`;
      const existing = byKey.get(key);
      if (existing) {
        existing.totalQty += item.qty;
      } else {
        byKey.set(key, {
          productId: item.productId,
          productName: item.productName,
          totalQty: item.qty,
        });
      }
    }
  }

  return Array.from(byKey.values()).sort((a, b) => {
    if (b.totalQty !== a.totalQty) return b.totalQty - a.totalQty;
    return a.productName.localeCompare(b.productName);
  });
}

export function summarizePoIngredients(
  orders: PoVariantOrder[],
  recipesByProductId: Record<string, ProductRecipeMapEntry>
): IngredientNeedSummary[] {
  const totals = new Map<string, IngredientNeedSummary>();

  for (const order of orders) {
    for (const item of order.items) {
      if (!item.productId) continue;
      const recipe = recipesByProductId[item.productId];
      if (!recipe || recipe.yieldPerBatch <= 0) continue;

      const batchRatio = item.qty / recipe.yieldPerBatch;
      for (const ing of recipe.recipeItems) {
        const needed = ing.quantityUsed * batchRatio;
        const existing = totals.get(ing.ingredientId);
        if (existing) {
          existing.totalQuantity += needed;
        } else {
          totals.set(ing.ingredientId, {
            ingredientId: ing.ingredientId,
            name: ing.name,
            baseUnit: ing.baseUnit,
            totalQuantity: needed,
          });
        }
      }
    }
  }

  return Array.from(totals.values())
    .map((entry) => ({
      ...entry,
      totalQuantity: Number(entry.totalQuantity.toFixed(2)),
    }))
    .sort((a, b) => b.totalQuantity - a.totalQuantity);
}

export function buildPreOrderWhatsAppMessage(input: PreOrderWhatsAppInput): string {
  const cleanName = input.customerName.trim() || "Pelanggan";
  const itemLines = input.items
    .map((i) => `  • ${i.qty}x ${i.name} (${formatRupiah(i.subtotal)})`)
    .join("\n");

  const lines = [
    `Halo ${cleanName}! 👋`,
    `Terima kasih sudah memesan di ${input.storeName.toUpperCase()} 🍪✨`,
    "",
    "Berikut rincian Pre-Order kamu:",
    `📋 No. Pesanan: ${input.invoiceCode}`,
    `📅 Jadwal Pengambilan: ${input.pickupLabel}`,
    "",
    "🍽️ Menu Dipesan:",
    itemLines,
    "",
    `💰 Total Biaya: ${formatRupiah(input.totalAmount)}`,
    `💳 Status: ${input.paymentStatusLabel}`,
  ];

  if (input.trackingUrl) {
    const isUnpaid = input.paymentStatusLabel.toLowerCase().includes("belum");
    lines.push(
      isUnpaid
        ? `💳 Bayar QRIS & Cek Progres: ${input.trackingUrl}`
        : `🔎 Cek Progres PO: ${input.trackingUrl}`
    );
  }

  lines.push(
    "",
    "Pesanan kamu sedang kami jadwalkan untuk diproduksi agar selalu fresh saat dinikmati. Terima kasih banyak! ❤️"
  );

  return lines.join("\n");
}
