"use client";

import { useState, useTransition } from "react";
import {
  Cookie,
  Minus,
  Plus,
  QrCode,
  Banknote,
  Trash2,
  Package,
} from "lucide-react";
import type {
  CustomerRow,
  ProductRow,
  StoreRow,
  TransactionItemRow,
  TransactionRow,
} from "@/lib/supabase/types";
import {
  calculateOrderPackagingByCategory,
  type PackagingRuleInput,
} from "@/lib/domain/packaging";
import { createOrderAction } from "@/actions/orders";
import { QrisModal } from "@/components/pos/QrisModal";
import { ReceiptModal } from "@/components/pos/ReceiptCard";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Props {
  store: StoreRow;
  products: ProductRow[];
  customers: CustomerRow[];
  packagingRules: PackagingRuleInput[];
}

export function KasirClient({
  store,
  products,
  customers,
  packagingRules,
}: Props) {
  const [isPending, startTransition] = useTransition();
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [customerName, setCustomerName] = useState("");
  const [cashInput, setCashInput] = useState("");
  const [payMethod, setPayMethod] = useState<"CASH" | "QRIS">("CASH");
  const [qrisOpen, setQrisOpen] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [receiptData, setReceiptData] = useState<{
    transaction: TransactionRow;
    items: TransactionItemRow[];
  } | null>(null);

  const cartEntries = Object.entries(cart)
    .filter(([, qty]) => qty > 0)
    .map(([productId, qty]) => {
      const product = products.find((p) => p.id === productId);
      return product ? { product, qty } : null;
    })
    .filter((x): x is { product: ProductRow; qty: number } => x !== null);

  const totalQty = cartEntries.reduce((sum, e) => sum + e.qty, 0);
  const totalAmount = cartEntries.reduce(
    (sum, e) => sum + e.product.selling_price * e.qty,
    0
  );

  const packagingPreview = calculateOrderPackagingByCategory(
    cartEntries.map((e) => ({
      category: e.product.category || "Cookies",
      qty: e.qty,
    })),
    packagingRules
  );
  const cashNumber = Number(cashInput || 0);
  const changeAmount = Math.max(0, cashNumber - totalAmount);

  function addToCart(productId: string) {
    setError(null);
    setCart((prev) => ({ ...prev, [productId]: (prev[productId] ?? 0) + 1 }));
  }

  function updateQty(productId: string, delta: number) {
    setCart((prev) => {
      const next = (prev[productId] ?? 0) + delta;
      if (next <= 0) {
        const copy = { ...prev };
        delete copy[productId];
        return copy;
      }
      return { ...prev, [productId]: next };
    });
  }

  function submitOrder(method: "CASH" | "QRIS") {
    if (cartEntries.length === 0) return;
    setError(null);

    startTransition(async () => {
      const res = await createOrderAction({
        order_type: "POS",
        customer_name: customerName.trim() || null,
        payment_method: method,
        payment_status: "PAID",
        cash_received: method === "CASH" ? (cashNumber || totalAmount) : null,
        items: cartEntries.map((e) => ({
          product_id: e.product.id,
          qty: e.qty,
        })),
      });

      if (res.error || !res.transaction || !res.items) {
        setError(res.error ?? "Gagal menyelesaikan transaksi.");
        return;
      }

      setQrisOpen(false);
      setCart({});
      setCustomerName("");
      setCashInput("");
      setReceiptData({ transaction: res.transaction, items: res.items });
    });
  }

  function handleCheckoutClick() {
    if (cartEntries.length === 0) {
      setError("Pilih minimal 1 produk dulu.");
      return;
    }
    if (payMethod === "QRIS") {
      setQrisOpen(true);
      return;
    }
    if (cashInput && cashNumber < totalAmount) {
      setError("Uang tunai yang diterima kurang dari total belanja.");
      return;
    }
    submitOrder("CASH");
  }

  const categories = Array.from(
    new Set(products.map((p) => p.category || "Cookies"))
  );
  const visibleProducts =
    categoryFilter === "ALL"
      ? products
      : products.filter((p) => (p.category || "Cookies") === categoryFilter);

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-ink">Kasir ({store.name})</h1>
        <p className="text-sm text-ink-muted">
          Tap produk untuk tambah ke keranjang. Packing otomatis dihitung sesuai jumlah pcs.
        </p>
      </div>

      {error && (
        <div
          role="alert"
          className="p-3.5 rounded-xl border-2 border-ink bg-[#FEE2E2] text-[#991B1B] text-sm font-bold"
        >
          {error}
        </div>
      )}

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Product Grid */}
        <section className="lg:col-span-7 space-y-3">
          {categories.length > 1 && (
            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                onClick={() => setCategoryFilter("ALL")}
                className={cn(
                  "min-h-9 px-3 rounded-full border-2 border-ink text-xs font-extrabold",
                  categoryFilter === "ALL" ? "bg-ink text-white" : "bg-surface text-ink-muted"
                )}
              >
                Semua
              </button>
              {categories.map((cat) => (
                <button
                  key={cat}
                  type="button"
                  onClick={() => setCategoryFilter(cat)}
                  className={cn(
                    "min-h-9 px-3 rounded-full border-2 border-ink text-xs font-extrabold",
                    categoryFilter === cat ? "bg-lilac text-ink" : "bg-surface text-ink-muted"
                  )}
                >
                  {cat}
                </button>
              ))}
            </div>
          )}

          {products.length === 0 ? (
            <div className="tactile-card p-8 text-center space-y-2">
              <p className="font-bold text-ink">Belum ada produk.</p>
              <p className="text-sm text-ink-muted">
                Tambahkan produk di halaman <strong>Katalog</strong> terlebih dahulu.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {visibleProducts.map((product) => {
                const qtyInCart = cart[product.id] ?? 0;
                return (
                  <button
                    key={product.id}
                    type="button"
                    onClick={() => addToCart(product.id)}
                    className={cn(
                      "text-left p-3 rounded-2xl border-2 border-ink transition-transform active:translate-y-0.5 flex flex-col justify-between gap-2 relative",
                      qtyInCart > 0
                        ? "bg-lilac/35 shadow-[3px_3px_0px_#1F1B18]"
                        : "bg-surface hover:bg-muted/60"
                    )}
                  >
                    {qtyInCart > 0 && (
                      <span className="absolute -top-2 -right-2 min-w-7 h-7 px-1.5 rounded-full bg-lilac border-2 border-ink text-xs font-extrabold flex items-center justify-center tabular-nums">
                        {qtyInCart}
                      </span>
                    )}

                    <div className="w-full aspect-square rounded-xl border border-ink/20 bg-muted overflow-hidden flex items-center justify-center">
                      {product.image_url ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img
                          src={product.image_url}
                          alt={product.name}
                          width={160}
                          height={160}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <Cookie className="w-9 h-9 text-ink-muted" aria-hidden={true} />
                      )}
                    </div>

                    <div>
                      <p className="font-extrabold text-sm text-ink line-clamp-2 leading-snug">
                        {product.name}
                      </p>
                      <p className="text-sm font-extrabold text-[#7E22CE] tabular-nums mt-0.5">
                        {formatRupiah(product.selling_price)}
                      </p>
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </section>

        {/* Cart & Checkout */}
        <section className="lg:col-span-5 tactile-card-raised p-4 sm:p-5 space-y-4 lg:sticky lg:top-6">
          <div className="flex items-center justify-between">
            <h2 className="font-extrabold text-base text-ink">
              Keranjang ({totalQty} pcs)
            </h2>
            {cartEntries.length > 0 && (
              <button
                type="button"
                onClick={() => setCart({})}
                className="text-xs font-bold text-[#991B1B] inline-flex items-center gap-1 min-h-9 px-2"
              >
                <Trash2 className="w-3.5 h-3.5" aria-hidden={true} />
                <span>Kosongkan</span>
              </button>
            )}
          </div>

          {cartEntries.length === 0 ? (
            <p className="text-sm text-ink-muted py-4 text-center">
              Tap produk di sebelah kiri untuk mulai transaksi.
            </p>
          ) : (
            <div className="space-y-2.5 max-h-64 overflow-y-auto pr-1">
              {cartEntries.map(({ product, qty }) => (
                <div
                  key={product.id}
                  className="flex items-center justify-between gap-2 p-2.5 rounded-xl bg-canvas border border-ink/25"
                >
                  <div className="min-w-0">
                    <p className="font-bold text-sm text-ink truncate">{product.name}</p>
                    <p className="text-xs text-ink-muted tabular-nums">
                      {formatRupiah(product.selling_price * qty)}
                    </p>
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      aria-label={`Kurangi ${product.name}`}
                      onClick={() => updateQty(product.id, -1)}
                      className="w-10 h-10 rounded-xl border-2 border-ink bg-surface flex items-center justify-center"
                    >
                      <Minus className="w-4 h-4" aria-hidden={true} />
                    </button>
                    <span className="w-7 text-center font-extrabold text-sm tabular-nums">
                      {qty}
                    </span>
                    <button
                      type="button"
                      aria-label={`Tambah ${product.name}`}
                      onClick={() => updateQty(product.id, 1)}
                      className="w-10 h-10 rounded-xl border-2 border-ink bg-lilac flex items-center justify-center"
                    >
                      <Plus className="w-4 h-4" aria-hidden={true} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}

          {/* Auto Packaging Summary */}
          {packagingPreview.items.length > 0 && (
            <div className="p-3 rounded-xl bg-muted border border-ink/30 text-xs space-y-1">
              <p className="font-extrabold text-ink flex items-center gap-1.5">
                <Package className="w-3.5 h-3.5" aria-hidden={true} />
                <span>Packing Otomatis ({formatRupiah(packagingPreview.totalPackagingCost)})</span>
              </p>
              <p className="text-ink-muted">
                {packagingPreview.items.map((i) => `${i.qty}x ${i.name}`).join(" • ")}
              </p>
            </div>
          )}

          {/* Customer Repeat Order Autocomplete */}
          <div className="space-y-1.5">
            <label htmlFor="pos-customer" className="block text-xs font-bold text-ink">
              Nama Pelanggan (Opsional, otomatis tersimpan)
            </label>
            <input
              id="pos-customer"
              list="customer-datalist"
              value={customerName}
              onChange={(e) => setCustomerName(e.target.value)}
              placeholder="Pilih atau ketik nama pelanggan"
              className="w-full h-11 px-3 tactile-input text-sm"
            />
            <datalist id="customer-datalist">
              {customers.map((c) => (
                <option key={c.id} value={c.name} />
              ))}
            </datalist>
            {customers.length > 0 && (
              <div className="flex gap-1.5 flex-wrap pt-0.5">
                {customers.slice(0, 5).map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setCustomerName(c.name)}
                    className="px-2.5 min-h-8 rounded-full border border-ink bg-canvas text-xs font-bold hover:bg-lilac/40"
                  >
                    {c.name}
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Payment Method */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setPayMethod("CASH")}
              className={cn(
                "min-h-12 rounded-xl border-2 border-ink font-extrabold text-sm flex items-center justify-center gap-2",
                payMethod === "CASH" ? "bg-ink text-white" : "bg-canvas text-ink"
              )}
            >
              <Banknote className="w-4 h-4" aria-hidden={true} />
              <span>Tunai (Cash)</span>
            </button>
            <button
              type="button"
              onClick={() => setPayMethod("QRIS")}
              className={cn(
                "min-h-12 rounded-xl border-2 border-ink font-extrabold text-sm flex items-center justify-center gap-2",
                payMethod === "QRIS" ? "bg-ink text-white" : "bg-canvas text-ink"
              )}
            >
              <QrCode className="w-4 h-4" aria-hidden={true} />
              <span>QRIS</span>
            </button>
          </div>

          {payMethod === "CASH" && totalAmount > 0 && (
            <div className="space-y-2 p-3 rounded-xl bg-canvas border border-ink/30">
              <label htmlFor="cash-input" className="block text-xs font-bold">
                Uang Diterima (Rp)
              </label>
              <input
                id="cash-input"
                type="number"
                min={0}
                value={cashInput}
                onChange={(e) => setCashInput(e.target.value)}
                placeholder={String(totalAmount)}
                className="w-full h-11 px-3 tactile-input text-sm font-extrabold tabular-nums"
              />
              <div className="flex gap-1.5 flex-wrap">
                {[totalAmount, 10000, 20000, 50000, 100000]
                  .filter((v, idx, arr) => v >= totalAmount && arr.indexOf(v) === idx)
                  .slice(0, 4)
                  .map((val) => (
                    <button
                      key={val}
                      type="button"
                      onClick={() => setCashInput(String(val))}
                      className="px-2.5 min-h-9 rounded-lg border border-ink bg-surface text-xs font-bold tabular-nums"
                    >
                      {val === totalAmount ? "Uang Pas" : formatRupiah(val)}
                    </button>
                  ))}
              </div>
              {cashNumber >= totalAmount && cashInput !== "" && (
                <p className="text-xs font-extrabold text-[#166534] tabular-nums">
                  Kembalian: {formatRupiah(changeAmount)}
                </p>
              )}
            </div>
          )}

          {/* Total + Pay CTA */}
          <div className="pt-2 border-t-2 border-ink space-y-3">
            <div className="flex items-center justify-between">
              <span className="font-bold text-sm text-ink-muted">Total Bayar</span>
              <span className="text-2xl font-extrabold text-ink tabular-nums">
                {formatRupiah(totalAmount)}
              </span>
            </div>

            <button
              type="button"
              disabled={isPending || cartEntries.length === 0}
              onClick={handleCheckoutClick}
              className="w-full min-h-13 tactile-btn bg-mint text-ink font-extrabold text-base"
            >
              {isPending
                ? "Memproses..."
                : payMethod === "QRIS"
                  ? "Tampilkan QRIS Auto-Nominal"
                  : "Bayar Tunai & Cetak Struk"}
            </button>
          </div>
        </section>
      </div>

      {qrisOpen && (
        <QrisModal
          store={store}
          amount={totalAmount}
          loading={isPending}
          onConfirmPaid={() => submitOrder("QRIS")}
          onClose={() => setQrisOpen(false)}
        />
      )}

      {receiptData && (
        <ReceiptModal
          store={store}
          transaction={receiptData.transaction}
          items={receiptData.items}
          onClose={() => setReceiptData(null)}
        />
      )}
    </div>
  );
}
