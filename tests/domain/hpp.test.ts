import { describe, it, expect } from "vitest";
import {
  calculateIngredientUnitCost,
  calculateBatchHpp,
  suggestSellingPrice,
  evaluateMarginHealth,
} from "@/lib/domain/hpp";

describe("HPP & Pricing Simulator", () => {
  it("computes ingredient unit cost from purchase price and conversion rate", () => {
    expect(calculateIngredientUnitCost(18000, 1000)).toBe(18);
    expect(calculateIngredientUnitCost(45000, 500)).toBe(90);
    expect(calculateIngredientUnitCost(18000, 0)).toBe(0);
  });

  it("computes batch cost and rounded unit HPP", () => {
    const result = calculateBatchHpp(
      [
        { purchasePrice: 18000, conversionRate: 1000, quantityUsed: 40 }, // 720
        { purchasePrice: 80000, conversionRate: 1000, quantityUsed: 80 }, // 6400
        { purchasePrice: 45000, conversionRate: 1000, quantityUsed: 100 }, // 4500
      ],
      17
    );
    expect(result.batchCost).toBe(11620);
    expect(result.unitHpp).toBe(684);
  });

  it("handles zero yield safely", () => {
    const result = calculateBatchHpp(
      [{ purchasePrice: 18000, conversionRate: 1000, quantityUsed: 40 }],
      0
    );
    expect(result.batchCost).toBe(720);
    expect(result.unitHpp).toBe(0);
  });

  it("suggests selling price by margin percentage with psychological rounding", () => {
    // unitHpp 3000 with 50% margin -> raw 6000
    expect(suggestSellingPrice(3000, { mode: "margin_pct", value: 50 }, 500)).toBe(6000);
    // unitHpp 2800 with 50% margin -> raw 5600 -> ceil to 6000 (step 500) or 6000 (step 1000)
    expect(suggestSellingPrice(2800, { mode: "margin_pct", value: 50 }, 500)).toBe(6000);
    expect(suggestSellingPrice(2600, { mode: "margin_pct", value: 50 }, 500)).toBe(5500);
    expect(suggestSellingPrice(2600, { mode: "margin_pct", value: 50 }, 1000)).toBe(6000);
  });

  it("suggests selling price by target nominal profit", () => {
    // unitHpp 2700 + profit 3000 = 5700 -> rounded to 6000 (step 500)
    expect(suggestSellingPrice(2700, { mode: "profit_idr", value: 3000 }, 500)).toBe(6000);
  });

  it("evaluates margin health correctly", () => {
    expect(evaluateMarginHealth(5000, 6000).status).toBe("LOW"); // 16.7%
    expect(evaluateMarginHealth(4500, 6000).status).toBe("MEDIUM"); // 25%
    expect(evaluateMarginHealth(3000, 6000).status).toBe("HEALTHY"); // 50%
    expect(evaluateMarginHealth(3000, 0).status).toBe("LOW");
  });
});
