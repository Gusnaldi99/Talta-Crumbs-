export interface RecipeIngredientCostInput {
  purchasePrice: number;
  conversionRate: number;
  quantityUsed: number;
}

export interface BatchHppResult {
  batchCost: number;
  unitHpp: number;
}

export type PriceTarget =
  | { mode: "margin_pct"; value: number }
  | { mode: "profit_idr"; value: number };

export type MarginHealthStatus = "LOW" | "MEDIUM" | "HEALTHY";

export interface MarginHealthResult {
  marginPct: number;
  profitPerUnit: number;
  status: MarginHealthStatus;
  label: string;
}

export function calculateIngredientUnitCost(
  purchasePrice: number,
  conversionRate: number
): number {
  if (!Number.isFinite(purchasePrice) || !Number.isFinite(conversionRate) || conversionRate <= 0) {
    return 0;
  }
  return purchasePrice / conversionRate;
}

export function calculateBatchHpp(
  items: RecipeIngredientCostInput[],
  yieldPerBatch: number
): BatchHppResult {
  const rawBatchCost = items.reduce((sum, item) => {
    const unitCost = calculateIngredientUnitCost(item.purchasePrice, item.conversionRate);
    return sum + unitCost * Math.max(0, item.quantityUsed);
  }, 0);

  const batchCost = Math.round(rawBatchCost);
  if (!Number.isFinite(yieldPerBatch) || yieldPerBatch <= 0) {
    return { batchCost, unitHpp: 0 };
  }

  return {
    batchCost,
    unitHpp: Math.round(rawBatchCost / yieldPerBatch),
  };
}

export function suggestSellingPrice(
  unitHpp: number,
  target: PriceTarget,
  roundingStep: 500 | 1000 = 500
): number {
  const safeHpp = Math.max(0, unitHpp);
  let rawPrice = safeHpp;

  if (target.mode === "margin_pct") {
    const clampedPct = Math.min(95, Math.max(0, target.value));
    rawPrice = safeHpp / (1 - clampedPct / 100);
  } else {
    rawPrice = safeHpp + Math.max(0, target.value);
  }

  if (rawPrice <= 0) return 0;
  return Math.ceil(rawPrice / roundingStep) * roundingStep;
}

export function evaluateMarginHealth(
  unitHpp: number,
  sellingPrice: number
): MarginHealthResult {
  if (!Number.isFinite(sellingPrice) || sellingPrice <= 0) {
    return {
      marginPct: 0,
      profitPerUnit: -Math.round(Math.max(0, unitHpp)),
      status: "LOW",
      label: "Margin Tipis",
    };
  }

  const profitPerUnit = Math.round(sellingPrice - unitHpp);
  const marginPct = Number(((profitPerUnit / sellingPrice) * 100).toFixed(1));

  if (marginPct < 20) {
    return { marginPct, profitPerUnit, status: "LOW", label: "Margin Tipis" };
  }
  if (marginPct < 35) {
    return { marginPct, profitPerUnit, status: "MEDIUM", label: "Margin Cukup" };
  }
  return { marginPct, profitPerUnit, status: "HEALTHY", label: "Margin Sehat" };
}
