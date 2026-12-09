export type PackagingRuleType = "PER_PCS" | "PER_ORDER" | "QTY_RANGE";

export interface PackagingRuleInput {
  packagingItemId: string;
  name: string;
  unitCost: number;
  ruleType: PackagingRuleType;
  minQty: number;
  maxQty: number | null;
  qtyUsed: number;
  isActive: boolean;
}

export interface PackagingUsageItem {
  packagingItemId: string;
  name: string;
  qty: number;
  unitCost: number;
  subtotal: number;
}

export interface PackagingCalculationResult {
  items: PackagingUsageItem[];
  totalPackagingCost: number;
}

export function calculatePackagingUnitCost(
  packPrice: number,
  unitsPerPack: number
): number {
  if (!Number.isFinite(packPrice) || !Number.isFinite(unitsPerPack) || unitsPerPack <= 0) {
    return 0;
  }
  return Math.round(packPrice / unitsPerPack);
}

export function calculateOrderPackaging(
  totalCookiesQty: number,
  rules: PackagingRuleInput[]
): PackagingCalculationResult {
  if (!Number.isFinite(totalCookiesQty) || totalCookiesQty <= 0) {
    return { items: [], totalPackagingCost: 0 };
  }

  const items: PackagingUsageItem[] = [];

  for (const rule of rules) {
    if (!rule.isActive) continue;

    let qty = 0;
    if (rule.ruleType === "PER_PCS") {
      qty = totalCookiesQty * rule.qtyUsed;
    } else if (rule.ruleType === "PER_ORDER") {
      qty = rule.qtyUsed;
    } else if (rule.ruleType === "QTY_RANGE") {
      const meetsMin = totalCookiesQty >= rule.minQty;
      const meetsMax = rule.maxQty === null || totalCookiesQty <= rule.maxQty;
      if (meetsMin && meetsMax) {
        qty = rule.qtyUsed;
      }
    }

    if (qty > 0) {
      const subtotal = Math.round(qty * rule.unitCost);
      items.push({
        packagingItemId: rule.packagingItemId,
        name: rule.name,
        qty,
        unitCost: rule.unitCost,
        subtotal,
      });
    }
  }

  const totalPackagingCost = items.reduce((sum, item) => sum + item.subtotal, 0);
  return { items, totalPackagingCost };
}

export function aggregateOrdersPackaging(
  orderQtys: number[],
  rules: PackagingRuleInput[]
): PackagingCalculationResult {
  const merged = new Map<string, PackagingUsageItem>();

  for (const qty of orderQtys) {
    const orderResult = calculateOrderPackaging(qty, rules);
    for (const item of orderResult.items) {
      const existing = merged.get(item.packagingItemId);
      if (existing) {
        existing.qty += item.qty;
        existing.subtotal += item.subtotal;
      } else {
        merged.set(item.packagingItemId, { ...item });
      }
    }
  }

  const items = Array.from(merged.values());
  const totalPackagingCost = items.reduce((sum, item) => sum + item.subtotal, 0);
  return { items, totalPackagingCost };
}
