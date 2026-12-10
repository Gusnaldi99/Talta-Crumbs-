export type PackagingRuleType = "PER_PCS" | "PER_ORDER" | "QTY_RANGE" | "PER_STEP";

export interface PackagingRuleInput {
  packagingItemId: string;
  name: string;
  category?: string;
  unitCost: number;
  ruleType: PackagingRuleType;
  minQty: number;
  maxQty: number | null;
  stepSize?: number | null;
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

export interface CategoryQtyInput {
  category: string;
  qty: number;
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

function evaluateRuleQty(qtyForScope: number, rule: PackagingRuleInput): number {
  if (!rule.isActive || qtyForScope <= 0) return 0;

  if (rule.ruleType === "PER_PCS") {
    return qtyForScope * rule.qtyUsed;
  }
  if (rule.ruleType === "PER_ORDER") {
    return rule.qtyUsed;
  }
  if (rule.ruleType === "QTY_RANGE") {
    const meetsMin = qtyForScope >= rule.minQty;
    const meetsMax = rule.maxQty === null || qtyForScope <= rule.maxQty;
    return meetsMin && meetsMax ? rule.qtyUsed : 0;
  }
  if (rule.ruleType === "PER_STEP") {
    const meetsMin = qtyForScope >= rule.minQty;
    const meetsMax = rule.maxQty === null || qtyForScope <= rule.maxQty;
    if (!meetsMin || !meetsMax) return 0;
    const step = Math.max(1, rule.stepSize ?? 1);
    return Math.ceil(qtyForScope / step) * rule.qtyUsed;
  }
  return 0;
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
    const qty = evaluateRuleQty(totalCookiesQty, rule);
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

export function calculateOrderPackagingByCategory(
  itemsByCategory: CategoryQtyInput[],
  rules: PackagingRuleInput[]
): PackagingCalculationResult {
  const qtyByCat = new Map<string, number>();
  for (const entry of itemsByCategory) {
    if (!Number.isFinite(entry.qty) || entry.qty <= 0) continue;
    const key = (entry.category || "Cookies").trim().toLowerCase();
    qtyByCat.set(key, (qtyByCat.get(key) ?? 0) + entry.qty);
  }

  if (qtyByCat.size === 0) {
    return { items: [], totalPackagingCost: 0 };
  }

  const merged = new Map<string, PackagingUsageItem>();

  for (const [catKey, catQty] of qtyByCat.entries()) {
    for (const rule of rules) {
      if (!rule.isActive) continue;
      const ruleCat = (rule.category || "Cookies").trim().toLowerCase();
      if (ruleCat !== catKey) continue;

      const qty = evaluateRuleQty(catQty, rule);
      if (qty <= 0) continue;

      const subtotal = Math.round(qty * rule.unitCost);
      const existing = merged.get(rule.packagingItemId);
      if (existing) {
        existing.qty += qty;
        existing.subtotal += subtotal;
      } else {
        merged.set(rule.packagingItemId, {
          packagingItemId: rule.packagingItemId,
          name: rule.name,
          qty,
          unitCost: rule.unitCost,
          subtotal,
        });
      }
    }
  }

  const items = Array.from(merged.values());
  const totalPackagingCost = items.reduce((sum, item) => sum + item.subtotal, 0);
  return { items, totalPackagingCost };
}

export function aggregateOrdersPackaging(
  orderQtys: number[],
  rules: PackagingRuleInput[]
): PackagingCalculationResult {
  return aggregateOrdersPackagingByCategory(
    orderQtys.map((qty) => [{ category: "Cookies", qty }]),
    rules
  );
}

export function aggregateOrdersPackagingByCategory(
  ordersItems: CategoryQtyInput[][],
  rules: PackagingRuleInput[]
): PackagingCalculationResult {
  const merged = new Map<string, PackagingUsageItem>();

  for (const orderCats of ordersItems) {
    const orderResult = calculateOrderPackagingByCategory(orderCats, rules);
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
