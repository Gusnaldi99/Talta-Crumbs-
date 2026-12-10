"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2, Pencil, Cookie, Upload, X } from "lucide-react";
import type { ProductRow, StoreRow } from "@/lib/supabase/types";
import { saveProductAction, archiveProductAction } from "@/actions/products";
import { createClient } from "@/lib/supabase/client";
import { evaluateMarginHealth } from "@/lib/domain/hpp";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Props {
  store: StoreRow;
  products: ProductRow[];
}

const CATEGORY_PRESETS = ["Cookies", "Saltbread", "Choux"];

export function KatalogClient({ store, products }: Props) {
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Cookies");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [manualHpp, setManualHpp] = useState("0");
  const [sellingPrice, setSellingPrice] = useState("0");
  const [uploading, setUploading] = useState(false);

  const allCategories = Array.from(
    new Set([
      ...CATEGORY_PRESETS,
      ...products.map((p) => p.category || "Cookies"),
    ])
  );
  const filteredProducts =
    categoryFilter === "ALL"
      ? products
      : products.filter((p) => (p.category || "Cookies") === categoryFilter);

  function openNew() {
    setEditId(null);
    setName("");
    setCategory(categoryFilter === "ALL" ? "Cookies" : categoryFilter);
    setImageUrl(null);
    setManualHpp("");
    setSellingPrice("");
    setEditorOpen(true);
  }

  function openEdit(product: ProductRow) {
    setEditId(product.id);
    setName(product.name);
    setCategory(product.category || "Cookies");
    setImageUrl(product.image_url);
    setManualHpp(String(product.manual_hpp ?? 0));
    setSellingPrice(String(product.selling_price));
    setEditorOpen(true);
  }

  async function handleUploadImage(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 2 * 1024 * 1024) {
      setMessage({ type: "err", text: "Ukuran foto produk maksimal 2 MB." });
      return;
    }
    setUploading(true);
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "jpg";
      const filePath = `${store.id}/products/${Date.now()}.${ext}`;
      const { error } = await supabase.storage
        .from("talta-assets")
        .upload(filePath, file, { upsert: true });

      if (error) {
        setMessage({ type: "err", text: `Gagal upload foto: ${error.message}` });
        return;
      }
      const { data } = supabase.storage.from("talta-assets").getPublicUrl(filePath);
      setImageUrl(data.publicUrl);
    } finally {
      setUploading(false);
    }
  }

  const hppNum = Math.max(0, Math.round(Number(manualHpp || 0)));
  const priceNum = Math.max(0, Math.round(Number(sellingPrice || 0)));
  const liveHealth = evaluateMarginHealth(hppNum, priceNum);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);

    startTransition(async () => {
      const res = await saveProductAction({
        id: editId,
        name,
        category: category.trim() || "Cookies",
        image_url: imageUrl,
        manual_hpp: hppNum,
        selling_price: priceNum,
      });

      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }

      setEditorOpen(false);
      setMessage({ type: "ok", text: "Produk berhasil disimpan ke katalog." });
    });
  }

  function handleArchive(product: ProductRow) {
    if (!confirm(`Hapus produk "${product.name}" dari katalog aktif? Riwayat transaksi lama tetap aman.`)) {
      return;
    }
    startTransition(async () => {
      const res = await archiveProductAction(product.id);
      if (res.error) setMessage({ type: "err", text: res.error });
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Katalog Produk</h1>
          <p className="text-sm text-ink-muted">
            Kelola produk, kategori, HPP modal, dan harga jual. Keuntungan &amp; margin dihitung otomatis.
          </p>
        </div>

        <button
          type="button"
          onClick={openNew}
          className="min-h-11 px-4 tactile-btn bg-lilac text-ink font-extrabold text-sm flex items-center justify-center gap-2 shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden={true} />
          <span>Tambah Produk</span>
        </button>
      </div>

      {products.length > 0 && (
        <div className="flex items-center gap-1.5 flex-wrap">
          <button
            type="button"
            onClick={() => setCategoryFilter("ALL")}
            className={cn(
              "min-h-10 px-3.5 rounded-full border-2 border-ink text-xs font-extrabold",
              categoryFilter === "ALL" ? "bg-ink text-white" : "bg-surface text-ink-muted"
            )}
          >
            Semua ({products.length})
          </button>
          {allCategories.map((cat) => {
            const count = products.filter((p) => (p.category || "Cookies") === cat).length;
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={cn(
                  "min-h-10 px-3.5 rounded-full border-2 border-ink text-xs font-extrabold",
                  categoryFilter === cat ? "bg-lilac text-ink" : "bg-surface text-ink-muted"
                )}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>
      )}

      {message && (
        <div
          role="status"
          className={cn(
            "p-3.5 rounded-xl border-2 border-ink text-sm font-bold",
            message.type === "ok"
              ? "bg-[#DCFCE7] text-[#166534]"
              : "bg-[#FEE2E2] text-[#991B1B]"
          )}
        >
          {message.text}
        </div>
      )}

      {filteredProducts.length === 0 ? (
        <div className="tactile-card p-8 text-center space-y-2">
          <p className="font-bold text-ink">
            {products.length === 0
              ? "Belum ada produk di katalog."
              : `Belum ada produk di kategori ${categoryFilter}.`}
          </p>
          <p className="text-sm text-ink-muted">
            Tambahkan produk beserta HPP dan harga jualnya untuk langsung melihat untung bersih per pcs.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {filteredProducts.map((product) => {
            const hpp = product.manual_hpp ?? 0;
            const health = evaluateMarginHealth(hpp, product.selling_price);
            const badgeClass =
              health.status === "HEALTHY"
                ? "bg-[#DCFCE7] text-[#166534]"
                : health.status === "MEDIUM"
                  ? "bg-[#FEF3C7] text-[#92400E]"
                  : "bg-[#FEE2E2] text-[#991B1B]";

            return (
              <article key={product.id} className="tactile-card p-4 flex flex-col justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-14 h-14 rounded-xl border-2 border-ink bg-muted overflow-hidden shrink-0 flex items-center justify-center">
                    {product.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.image_url}
                        alt={product.name}
                        width={56}
                        height={56}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Cookie className="w-6 h-6 text-ink-muted" aria-hidden={true} />
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1.5">
                    <h2 className="font-extrabold text-base text-ink leading-snug break-words">
                      {product.name}
                    </h2>
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold border border-ink bg-lilac/40 text-ink">
                        {product.category || "Cookies"}
                      </span>
                      <span className={cn("px-2.5 py-0.5 rounded-full text-xs font-bold border border-ink", badgeClass)}>
                        {health.label} ({health.marginPct}%)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 p-3 rounded-xl bg-canvas border border-ink/20 text-xs tabular-nums">
                  <div>
                    <p className="text-ink-muted">HPP Modal</p>
                    <p className="font-extrabold text-sm text-ink">{formatRupiah(hpp)}</p>
                  </div>
                  <div>
                    <p className="text-ink-muted">Harga Jual</p>
                    <p className="font-extrabold text-sm text-ink">
                      {formatRupiah(product.selling_price)}
                    </p>
                  </div>
                  <div>
                    <p className="text-ink-muted">Untung / pcs</p>
                    <p
                      className={cn(
                        "font-extrabold text-sm",
                        health.profitPerUnit >= 0 ? "text-[#166534]" : "text-[#991B1B]"
                      )}
                    >
                      {formatRupiah(health.profitPerUnit)}
                    </p>
                  </div>
                </div>

                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => openEdit(product)}
                    className="flex-1 min-h-11 px-3 tactile-btn bg-canvas text-ink font-bold text-sm flex items-center justify-center gap-1.5"
                  >
                    <Pencil className="w-4 h-4" aria-hidden={true} />
                    <span>Edit Produk</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleArchive(product)}
                    aria-label={`Hapus ${product.name}`}
                    className="w-11 h-11 rounded-xl border-2 border-ink bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center"
                  >
                    <Trash2 className="w-4 h-4" aria-hidden={true} />
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Tambah / Edit Produk */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 bg-ink/45 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label={editId ? "Edit Produk" : "Tambah Produk Baru"}
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditorOpen(false);
          }}
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-lg bg-canvas border-2 border-ink rounded-t-3xl sm:rounded-3xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="bg-surface px-5 py-4 border-b-2 border-ink flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-ink">
                {editId ? "Edit Produk" : "Tambah Produk Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Tutup form produk"
                className="w-11 h-11 rounded-xl border-2 border-ink bg-muted flex items-center justify-center"
              >
                <X className="w-5 h-5" aria-hidden={true} />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div>
                <label htmlFor="prod-name" className="block text-xs font-bold mb-1">
                  Nama Produk *
                </label>
                <input
                  id="prod-name"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Contoh: Original Saltbread / Choux Vanilla"
                  className="w-full h-11 px-3 tactile-input text-sm font-semibold"
                />
              </div>

              <div className="space-y-2">
                <label htmlFor="prod-category" className="block text-xs font-bold">
                  Kategori Produk *
                </label>
                <div className="flex items-center gap-1.5 flex-wrap">
                  {allCategories.map((cat) => (
                    <button
                      key={cat}
                      type="button"
                      onClick={() => setCategory(cat)}
                      className={cn(
                        "min-h-9 px-3 rounded-full border-2 border-ink text-xs font-extrabold",
                        category === cat ? "bg-lilac text-ink" : "bg-surface text-ink-muted"
                      )}
                    >
                      {cat}
                    </button>
                  ))}
                </div>
                <input
                  id="prod-category"
                  required
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  placeholder="Atau ketik kategori lain (mis. Cookies, Saltbread, Choux)"
                  className="w-full h-10 px-3 tactile-input text-sm font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label htmlFor="prod-hpp" className="block text-xs font-bold mb-1">
                    Harga Modal / HPP (Rp) *
                  </label>
                  <input
                    id="prod-hpp"
                    type="number"
                    min={0}
                    required
                    value={manualHpp}
                    onChange={(e) => setManualHpp(e.target.value)}
                    placeholder="Contoh: 12000"
                    className="w-full h-11 px-3 tactile-input text-sm font-bold tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="prod-price" className="block text-xs font-bold mb-1">
                    Harga Jual (Rp) *
                  </label>
                  <input
                    id="prod-price"
                    type="number"
                    min={0}
                    required
                    value={sellingPrice}
                    onChange={(e) => setSellingPrice(e.target.value)}
                    placeholder="Contoh: 22000"
                    className="w-full h-11 px-3 tactile-input text-sm font-extrabold tabular-nums"
                  />
                </div>
              </div>

              {/* Live Margin & Profit Preview */}
              <div
                className={cn(
                  "p-3.5 rounded-2xl border-2 border-ink flex items-center justify-between gap-3 tabular-nums",
                  liveHealth.status === "HEALTHY"
                    ? "bg-[#DCFCE7] text-[#166534]"
                    : liveHealth.status === "MEDIUM"
                      ? "bg-[#FEF3C7] text-[#92400E]"
                      : "bg-[#FEE2E2] text-[#991B1B]"
                )}
              >
                <div>
                  <p className="text-[11px] font-bold uppercase opacity-80">
                    Keuntungan Bersih / pcs
                  </p>
                  <p className="text-lg font-extrabold">
                    {formatRupiah(liveHealth.profitPerUnit)}
                  </p>
                </div>
                <div className="text-right">
                  <p className="text-[11px] font-bold uppercase opacity-80">
                    {liveHealth.label}
                  </p>
                  <p className="text-lg font-extrabold">{liveHealth.marginPct}%</p>
                </div>
              </div>

              <div className="flex items-center gap-3">
                <label
                  htmlFor="prod-photo"
                  className="min-h-11 px-3.5 rounded-xl border-2 border-ink bg-surface font-bold text-xs inline-flex items-center gap-2"
                >
                  <Upload className="w-4 h-4" aria-hidden={true} />
                  <span>{uploading ? "Mengupload..." : "Upload Foto (Opsional)"}</span>
                </label>
                <input
                  id="prod-photo"
                  type="file"
                  accept="image/jpeg,image/png,image/webp"
                  onChange={handleUploadImage}
                  className="sr-only"
                />
                {imageUrl && (
                  <span className="text-xs font-bold text-[#166534]">Foto terpasang</span>
                )}
              </div>
            </div>

            <div className="bg-surface px-5 py-3.5 border-t-2 border-ink flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                className="min-h-11 px-4 rounded-xl border-2 border-ink bg-canvas font-bold text-sm"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="min-h-11 px-6 tactile-btn bg-mint text-ink font-extrabold text-sm"
              >
                {isPending ? "Menyimpan..." : "Simpan Produk"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
