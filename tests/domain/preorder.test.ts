import { describe, it, expect } from "vitest";
import {
  summarizePoByVariant,
  summarizePoIngredients,
  buildPreOrderWhatsAppMessage,
} from "@/lib/domain/preorder";

describe("Pre-Order Summaries & WhatsApp Template", () => {
  it("aggregates total ordered pcs per variant sorted descending", () => {
    const summary = summarizePoByVariant([
      {
        items: [
          { productId: "p1", productName: "Classic Chocochip", qty: 1 },
          { productId: "p2", productName: "S'mores", qty: 2 },
        ],
      },
      {
        items: [
          { productId: "p2", productName: "S'mores", qty: 3 },
          { productId: "p3", productName: "Redvelvet", qty: 1 },
        ],
      },
    ]);

    expect(summary).toEqual([
      { productId: "p2", productName: "S'mores", totalQty: 5 },
      { productId: "p1", productName: "Classic Chocochip", totalQty: 1 },
      { productId: "p3", productName: "Redvelvet", totalQty: 1 },
    ]);
  });

  it("calculates combined ingredient needs across active PO orders", () => {
    const needs = summarizePoIngredients(
      [
        { items: [{ productId: "p1", productName: "Classic", qty: 10 }] },
        { items: [{ productId: "p1", productName: "Classic", qty: 10 }] },
      ],
      {
        p1: {
          yieldPerBatch: 10,
          recipeItems: [
            { ingredientId: "gula", name: "Gula pasir", baseUnit: "gram", quantityUsed: 40 },
            { ingredientId: "butter", name: "Royal palmia", baseUnit: "gram", quantityUsed: 100 },
          ],
        },
      }
    );

    expect(needs).toEqual([
      { ingredientId: "butter", name: "Royal palmia", baseUnit: "gram", totalQuantity: 200 },
      { ingredientId: "gula", name: "Gula pasir", baseUnit: "gram", totalQuantity: 80 },
    ]);
  });

  it("builds Talta Crumbs WhatsApp message without the word Kak or Kakak", () => {
    const msg = buildPreOrderWhatsAppMessage({
      storeName: "TALTA CRUMBS",
      customerName: "mama",
      invoiceCode: "PO-260904-001",
      pickupLabel: "5 Sep 2026, 23:07",
      items: [{ name: "S'mores classic", qty: 1, subtotal: 6000 }],
      totalAmount: 6000,
      paymentStatusLabel: "Belum Bayar",
      trackingUrl: "https://taltacrumbs.vercel.app/lacak/PO-260904-001",
    });

    expect(msg).toContain("Halo mama!");
    expect(msg).toContain("TALTA CRUMBS");
    expect(msg).toContain("PO-260904-001");
    expect(msg).toContain("1x S'mores classic (Rp 6.000)");
    expect(msg).toContain("Total Biaya: Rp 6.000");
    expect(msg).toContain("Bayar QRIS & Cek Progres: https://taltacrumbs.vercel.app/lacak/PO-260904-001");
    expect(msg).not.toMatch(/\bkak(ak)?\b/i);
  });
});
