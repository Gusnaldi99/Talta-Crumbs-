"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckCircle2, Cookie, ExternalLink, Minus, Plus, Share2 } from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { PublicQrisCard } from "@/components/po/PublicQrisCard";
import { formatDayDateTimeId, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

interface PublicStore {
  id: string;
  name: string;
  subtitle: string;
  public_po_enabled: boolean;
  public_po_categories?: string[];
  public_po_ready_at?: string | null;
}

interface PublicProduct {
  id: string;
  name: string;
  category?: string;
  image_url: string | null;
  selling_price: number;
}

interface SubmittedResult {
  invoice_code: string;
  store_name: string;
  customer_name: string;
  customer_phone: string;
  address: string | null;
  pickup_at?: string | null;
  total_amount: number;
  qris_static_payload?: string | null;
  qris_static_image_url?: string | null;
  items: Array<{
    product_name: string;
    qty: number;
    subtotal: number;
  }>;
}

export function PublicOpenPoClient({
  store,
  products,
}: {
  store: PublicStore;
  products: PublicProduct[];
}) {
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [honeypot, setHoneypot] = useState("");
  const [cart, setCart] = useState<Record<string, number>>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [submitted, setSubmitted] = useState<SubmittedResult | null>(null);
  const [copiedTrack, setCopiedTrack] = useState(false);

  const selectedEntries = products
    .map((p) => ({ product: p, qty: cart[p.id] ?? 0 }))
    .filter((e) => e.qty > 0);

  const totalQty = selectedEntries.reduce((s, e) => s + e.qty, 0);
  const totalAmount = selectedEntries.reduce(
    (s, e) => s + e.product.selling_price * e.qty,
    0
  );

  function changeQty(productId: string, delta: number) {
    setError(null);
    setCart((prev) => ({
      ...prev,
      [productId]: Math.min(500, Math.max(0, (prev[productId] ?? 0) + delta)),
    }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (honeypot.trim()) {
      return;
    }

    if (!name.trim()) {
      setError("Isi nama kamu dulu ya.");
      return;
    }
    if (!phone.trim()) {
      setError("Isi nomor telepon / WhatsApp kamu dulu ya.");
      return;
    }
    if (selectedEntries.length === 0) {
      setError("Pilih minimal 1 varian produk yang mau dipesan.");
      return;
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const { data, error: rpcError } = await supabase.rpc(
        "submit_public_preorder",
        {
          p_store_id: store.id,
          p_customer_name: name.trim(),
          p_customer_phone: phone.trim(),
          p_address: address.trim() || null,
          p_items: selectedEntries.map((e) => ({
            product_id: e.product.id,
            qty: e.qty,
          })),
        }
      );

      if (rpcError || !data) {
        setError(rpcError?.message ?? "Gagal mengirim pesanan. Coba lagi.");
        return;
      }

      setSubmitted(data as SubmittedResult);
    } catch {
      setError("Terjadi kendala jaringan. Coba kirim ulang.");
    } finally {
      setSubmitting(false);
    }
  }

  if (!store.public_po_enabled) {
    return (
      <main className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <section className="max-w-md w-full tactile-card-raised p-6 text-center space-y-3">
          <p className="inline-block px-3 py-1 rounded-full bg-peach border-2 border-ink text-xs font-extrabold">
            Open PO Ditutup
          </p>
          <h1 className="text-2xl font-extrabold text-ink">{store.name}</h1>
          <p className="text-sm text-ink-muted">
            Batch Pre-Order saat ini sedang ditutup. Tunggu info Open PO berikutnya ya!
          </p>
        </section>
      </main>
    );
  }

  if (submitted) {
    return (
      <main className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <section className="max-w-md w-full tactile-card-raised p-6 space-y-5">
          <div className="text-center space-y-2">
            <div className="w-14 h-14 mx-auto rounded-2xl bg-mint border-2 border-ink flex items-center justify-center">
              <CheckCircle2 className="w-8 h-8 text-ink" aria-hidden={true} />
            </div>
            <h1 className="text-xl font-extrabold text-ink">
              Pesanan Pre-Order Masuk!
            </h1>
            <p className="text-sm text-ink-muted">
              Terima kasih {submitted.customer_name}, pesanan kamu sudah tercatat di{" "}
              <strong>{submitted.store_name}</strong>.
            </p>
          </div>

          <div
            className="bg-white rounded-2xl p-4 font-mono text-xs space-y-3"
            style={{ border: "2px dashed #F4A6C1" }}
          >
            <div className="flex justify-between font-bold">
              <span>No. Pesanan</span>
              <span>{submitted.invoice_code}</span>
            </div>
            <div className="space-y-1">
              <p className="font-bold">Pemesan: {submitted.customer_name}</p>
              <p className="text-ink-muted">No. Telp: {submitted.customer_phone}</p>
              {submitted.address && (
                <p className="text-ink-muted">Alamat: {submitted.address}</p>
              )}
              {submitted.pickup_at && (
                <p className="font-bold text-ink">
                  Jadwal Ready: {formatDayDateTimeId(submitted.pickup_at)} WIB
                </p>
              )}
            </div>
            <div className="pt-2 space-y-1.5" style={{ borderTop: "1.5px dashed #F4A6C1" }}>
              {submitted.items.map((i, idx) => (
                <div key={idx} className="flex justify-between gap-2">
                  <span>
                    {i.qty}x {i.product_name}
                  </span>
                  <span className="font-bold tabular-nums">
                    {formatRupiah(i.subtotal)}
                  </span>
                </div>
              ))}
            </div>
            <div
              className="pt-2 flex justify-between text-sm font-extrabold"
              style={{ borderTop: "1.5px dashed #F4A6C1" }}
            >
              <span>TOTAL</span>
              <span className="tabular-nums">{formatRupiah(submitted.total_amount)}</span>
            </div>
          </div>

          <PublicQrisCard
            storeName={submitted.store_name}
            invoiceCode={submitted.invoice_code}
            amount={submitted.total_amount}
            qrisStaticPayload={submitted.qris_static_payload}
            qrisStaticImageUrl={submitted.qris_static_image_url}
          />

          <div className="space-y-2.5">
            <Link
              href={`/lacak/${encodeURIComponent(submitted.invoice_code)}`}
              className="w-full min-h-12 tactile-btn bg-mint text-ink font-extrabold text-sm inline-flex items-center justify-center gap-2"
            >
              <ExternalLink className="w-4 h-4" aria-hidden={true} />
              <span>Lacak Progres Pesanan</span>
            </Link>

            <button
              type="button"
              onClick={async () => {
                const trackUrl = `${window.location.origin}/lacak/${encodeURIComponent(
                  submitted.invoice_code
                )}`;
                try {
                  await navigator.clipboard.writeText(trackUrl);
                  setCopiedTrack(true);
                } catch {
                  prompt("Salin link lacak pesanan kamu:", trackUrl);
                }
              }}
              className="w-full min-h-11 rounded-xl border-2 border-ink bg-canvas text-ink font-bold text-sm inline-flex items-center justify-center gap-2"
            >
              <Share2 className="w-4 h-4" aria-hidden={true} />
              <span>{copiedTrack ? "Link Lacak Tersalin!" : "Salin Link Lacak"}</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setSubmitted(null);
                setCopiedTrack(false);
                setCart({});
              }}
              className="w-full min-h-11 tactile-btn bg-lilac text-ink font-extrabold text-sm"
            >
              Buat Pesanan Lagi
            </button>
          </div>
        </section>
      </main>
    );
  }

  const activeCategories = store.public_po_categories ?? [];

  return (
    <main className="min-h-screen bg-canvas py-6 px-4 pb-28">
      <div className="max-w-lg mx-auto space-y-5">
        <header className="tactile-card-raised bg-lilac p-5 text-center space-y-2">
          <p className="text-xs font-extrabold uppercase tracking-wide text-ink/80">
            {activeCategories.length > 0
              ? `Form Open Pre-Order · ${activeCategories.join(" & ")}`
              : "Form Open Pre-Order"}
          </p>
          <h1 className="text-2xl font-extrabold text-ink">{store.name}</h1>
          {store.public_po_ready_at && (
            <p className="inline-block px-3 py-1 rounded-full bg-surface border-2 border-ink text-xs font-extrabold text-ink">
              Ready: {formatDayDateTimeId(store.public_po_ready_at)} WIB
            </p>
          )}
          <p className="text-sm font-medium text-ink/85">
            Isi data di bawah dan pilih varian produk yang mau kamu pesan.
          </p>
        </header>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-xl border-2 border-ink bg-[#FEE2E2] text-[#991B1B] text-sm font-bold"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-5">
          {/* Honeypot field hidden from human users to catch simple spam bots */}
          <div className="sr-only" aria-hidden="true">
            <label htmlFor="open-po-website">Website</label>
            <input
              id="open-po-website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={honeypot}
              onChange={(e) => setHoneypot(e.target.value)}
            />
          </div>
          {/* Step 1: Data Pemesan */}
          <section className="tactile-card p-5 space-y-4">
            <h2 className="text-base font-extrabold text-ink">1. Data Pemesan</h2>

            <div>
              <label htmlFor="open-po-name" className="block text-xs font-bold mb-1">
                Nama Kamu *
              </label>
              <input
                id="open-po-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Contoh: Talitha"
                className="w-full h-12 px-3.5 tactile-input text-sm font-semibold"
              />
            </div>

            <div>
              <label htmlFor="open-po-phone" className="block text-xs font-bold mb-1">
                Nomor Telepon / WhatsApp *
              </label>
              <input
                id="open-po-phone"
                type="tel"
                required
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="0812xxxxxxxx"
                className="w-full h-12 px-3.5 tactile-input text-sm font-semibold"
              />
            </div>

            <div>
              <label htmlFor="open-po-address" className="block text-xs font-bold mb-1">
                Alamat (Opsional)
              </label>
              <textarea
                id="open-po-address"
                rows={2}
                value={address}
                onChange={(e) => setAddress(e.target.value)}
                placeholder="Tulis alamat kalau mau diantar, atau kosongkan jika ambil sendiri"
                className="w-full p-3 tactile-input text-sm"
              />
            </div>
          </section>

          {/* Step 2: Pilih Varian Produk */}
          <section className="tactile-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-extrabold text-ink">2. Pilih Varian Produk *</h2>
              <span className="text-xs font-bold text-ink-muted tabular-nums">
                {totalQty} pcs dipilih
              </span>
            </div>

            {products.length === 0 ? (
              <p className="text-sm text-ink-muted py-4 text-center">
                Belum ada produk yang tersedia untuk Open PO saat ini.
              </p>
            ) : (
              <div className="space-y-2.5">
                {products.map((product) => {
                  const qty = cart[product.id] ?? 0;
                  return (
                    <div
                      key={product.id}
                      className={cn(
                        "p-2.5 sm:p-3 rounded-2xl border-2 border-ink flex items-center justify-between gap-2.5",
                        qty > 0 ? "bg-lilac/30" : "bg-canvas"
                      )}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className="w-11 h-11 rounded-xl border border-ink/30 bg-muted overflow-hidden shrink-0 flex items-center justify-center">
                          {product.image_url ? (
                            // eslint-disable-next-line @next/next/no-img-element
                            <img
                              src={product.image_url}
                              alt={product.name}
                              width={44}
                              height={44}
                              className="w-full h-full object-cover"
                            />
                          ) : (
                            <Cookie className="w-5 h-5 text-ink-muted" aria-hidden={true} />
                          )}
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="font-extrabold text-sm text-ink leading-snug break-words">
                            {product.name}
                          </p>
                          <p className="text-xs font-bold text-[#7E22CE] tabular-nums mt-0.5">
                            {formatRupiah(product.selling_price)}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          aria-label={`Kurangi ${product.name}`}
                          onClick={() => changeQty(product.id, -1)}
                          className="w-8 h-8 rounded-lg border-2 border-ink bg-surface flex items-center justify-center"
                        >
                          <Minus className="w-3.5 h-3.5" aria-hidden={true} />
                        </button>
                        <span className="w-6 text-center font-extrabold text-sm tabular-nums">
                          {qty}
                        </span>
                        <button
                          type="button"
                          aria-label={`Tambah ${product.name}`}
                          onClick={() => changeQty(product.id, 1)}
                          className="w-8 h-8 rounded-lg border-2 border-ink bg-lilac flex items-center justify-center"
                        >
                          <Plus className="w-3.5 h-3.5" aria-hidden={true} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Sticky Submit Bar */}
          <div className="fixed bottom-0 inset-x-0 bg-surface border-t-2 border-ink p-3.5 z-30">
            <div className="max-w-lg mx-auto flex items-center justify-between gap-3">
              <div>
                <p className="text-xs font-bold text-ink-muted">
                  Total ({totalQty} pcs)
                </p>
                <p className="text-xl font-extrabold text-ink tabular-nums">
                  {formatRupiah(totalAmount)}
                </p>
              </div>
              <button
                type="submit"
                disabled={submitting || totalQty === 0}
                className="min-h-12 px-6 tactile-btn bg-mint text-ink font-extrabold text-sm"
              >
                {submitting ? "Mengirim..." : "Kirim Pesanan PO"}
              </button>
            </div>
          </div>
        </form>
      </div>
    </main>
  );
}
