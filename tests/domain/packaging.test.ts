import { describe, it, expect } from "vitest";
import {
  calculateOrderPackaging,
  calculateOrderPackagingByCategory,
  aggregateOrdersPackaging,
  type PackagingRuleInput,
} from "@/lib/domain/packaging";

const DEFAULT_RULES: PackagingRuleInput[] = [
  {
    packagingItemId: "opp",
    name: "Plastik OPP",
    unitCost: 100,
    ruleType: "PER_PCS",
    minQty: 1,
    maxQty: null,
    qtyUsed: 1,
    isActive: true,
  },
  {
    packagingItemId: "label",
    name: "Label Nama",
    unitCost: 150,
    ruleType: "PER_ORDER",
    minQty: 1,
    maxQty: null,
    qtyUsed: 1,
    isActive: true,
  },
  {
    packagingItemId: "bawang",
    name: "Plastik Bawang",
    unitCost: 200,
    ruleType: "QTY_RANGE",
    minQty: 2,
    maxQty: 5,
    qtyUsed: 1,
    isActive: true,
  },
  {
    packagingItemId: "kresek",
    name: "Plastik Kresek",
    unitCost: 300,
    ruleType: "QTY_RANGE",
    minQty: 6,
    maxQty: null,
    qtyUsed: 1,
    isActive: true,
  },
];

describe("Dynamic Order Packaging Engine", () => {
  it("uses 1 OPP + 1 Label Nama for qty = 1 (no outer bag)", () => {
    const res = calculateOrderPackaging(1, DEFAULT_RULES);
    expect(res.items.map((i) => `${i.name}:${i.qty}`)).toEqual([
      "Plastik OPP:1",
      "Label Nama:1",
    ]);
    expect(res.totalPackagingCost).toBe(250);
  });

  it("uses N OPP + 1 Label Nama + 1 Plastik Bawang for qty = 2..5", () => {
    const res2 = calculateOrderPackaging(2, DEFAULT_RULES);
    expect(res2.items.map((i) => `${i.name}:${i.qty}`)).toEqual([
      "Plastik OPP:2",
      "Label Nama:1",
      "Plastik Bawang:1",
    ]);
    expect(res2.totalPackagingCost).toBe(550);

    const res5 = calculateOrderPackaging(5, DEFAULT_RULES);
    expect(res5.items.map((i) => `${i.name}:${i.qty}`)).toEqual([
      "Plastik OPP:5",
      "Label Nama:1",
      "Plastik Bawang:1",
    ]);
    expect(res5.totalPackagingCost).toBe(850);
  });

  it("uses N OPP + 1 Label Nama + 1 Plastik Kresek for qty >= 6", () => {
    const res6 = calculateOrderPackaging(6, DEFAULT_RULES);
    expect(res6.items.map((i) => `${i.name}:${i.qty}`)).toEqual([
      "Plastik OPP:6",
      "Label Nama:1",
      "Plastik Kresek:1",
    ]);
    expect(res6.totalPackagingCost).toBe(1050);
  });

  it("aggregates multiple PO orders per order rather than merging qty", () => {
    // Order A: 1 pcs (1 OPP, 1 Label)
    // Order B: 3 pcs (3 OPP, 1 Label, 1 Bawang)
    // Order C: 6 pcs (6 OPP, 1 Label, 1 Kresek)
    const agg = aggregateOrdersPackaging([1, 3, 6], DEFAULT_RULES);
    const byName = Object.fromEntries(agg.items.map((i) => [i.name, i.qty]));
    expect(byName).toEqual({
      "Plastik OPP": 10,
      "Label Nama": 3,
      "Plastik Bawang": 1,
      "Plastik Kresek": 1,
    });
    expect(agg.totalPackagingCost).toBe(250 + 650 + 1050);
  });

  it("returns empty for zero qty", () => {
    const res = calculateOrderPackaging(0, DEFAULT_RULES);
    expect(res.items).toEqual([]);
    expect(res.totalPackagingCost).toBe(0);
  });

  it("applies category-specific rules and PER_STEP multiples for Saltbread without leaking Cookies rules", () => {
    const categoryRules: PackagingRuleInput[] = [
      ...DEFAULT_RULES.map((r) => ({ ...r, category: "Cookies" })),
      {
        packagingItemId: "opp15",
        name: "Plastik OPP 10x15",
        category: "Saltbread",
        unitCost: 150,
        ruleType: "QTY_RANGE",
        minQty: 1,
        maxQty: 1,
        qtyUsed: 1,
        isActive: true,
      },
      {
        packagingItemId: "paper-m",
        name: "Paper Bag M",
        category: "Saltbread",
        unitCost: 1000,
        ruleType: "PER_STEP",
        minQty: 6,
        maxQty: null,
        stepSize: 3,
        qtyUsed: 1,
        isActive: true,
      },
    ];

    const res1 = calculateOrderPackagingByCategory(
      [{ category: "Saltbread", qty: 1 }],
      categoryRules
    );
    expect(res1.items.map((i) => `${i.name}:${i.qty}`)).toEqual(["Plastik OPP 10x15:1"]);

    const res7 = calculateOrderPackagingByCategory(
      [{ category: "Saltbread", qty: 7 }],
      categoryRules
    );
    expect(res7.items.map((i) => `${i.name}:${i.qty}`)).toEqual(["Paper Bag M:3"]);
  });
});
