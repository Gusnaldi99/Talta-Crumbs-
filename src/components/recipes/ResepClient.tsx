"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2, Pencil, Cookie, Upload, X } from "lucide-react";
import type {
  IngredientRow,
  ProductRow,
  RecipeItemRow,
  StoreRow,
} from "@/lib/supabase/types";
import { saveProductAction, archiveProductAction } from "@/actions/products";
import { createClient } from "@/lib/supabase/client";
import {
  calculateBatchHpp,
  calculateIngredientUnitCost,
  evaluateMarginHealth,
  suggestSellingPrice,
} from "@/lib/domain/hpp";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Props {
  store: StoreRow;
  products: ProductRow[];
  recipeItems: RecipeItemRow[];
  ingredients: IngredientRow[];
  estimatedOppCost: number;
}

const CATEGORY_PRESETS = ["Cookies", "Saltbread", "Choux"];

interface DraftRecipeRow {
  ingredient_id: string;
  quantity_used: string;
}

export function ResepClient({
  store,
  products,
  recipeItems,
  ingredients,
  estimatedOppCost,
}: Props) {
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [editorOpen, setEditorOpen] = useState(false);
  const [categoryFilter, setCategoryFilter] = useState<string>("ALL");

  const [editId, setEditId] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [category, setCategory] = useState("Cookies");
  const [imageUrl, setImageUrl] = useState<string | null>(null);
  const [yieldPerBatch, setYieldPerBatch] = useState("12");
  const [simMode, setSimMode] = useState<"margin_pct" | "profit_idr">("margin_pct");
  const [targetMarginPct, setTargetMarginPct] = useState("45");
  const [targetProfitIdr, setTargetProfitIdr] = useState("3000");
  const [sellingPrice, setSellingPrice] = useState("6000");
  const [draftRows, setDraftRows] = useState<DraftRecipeRow[]>([]);
  const [uploading, setUploading] = useState(false);

  const ingById = new Map(ingredients.map((i) => [i.id, i]));

  function getProductHpp(productId: string, yieldCount: number) {
    const items = recipeItems
      .filter((r) => r.product_id === productId)
      .map((r) => {
        const ing = ingById.get(r.ingredient_id);
        return {
          purchasePrice: ing?.purchase_price ?? 0,
          conversionRate: Number(ing?.conversion_rate ?? 1),
          quantityUsed: Number(r.quantity_used),
        };
      });
    return calculateBatchHpp(items, yieldCount);
  }

  function openNew() {
    setEditId(null);
    setName("");
    setCategory(categoryFilter === "ALL" ? "Cookies" : categoryFilter);
    setImageUrl(null);
    setYieldPerBatch("12");
    setSimMode("margin_pct");
    setTargetMarginPct("45");
    setTargetProfitIdr("3000");
    setSellingPrice("6000");
    setDraftRows(
      ingredients[0] ? [{ ingredient_id: ingredients[0].id, quantity_used: "100" }] : []
    );
    setEditorOpen(true);
  }

  function openEdit(product: ProductRow) {
    setEditId(product.id);
    setName(product.name);
    setCategory(product.category || "Cookies");
    setImageUrl(product.image_url);
    setYieldPerBatch(String(product.yield_per_batch));
    setSimMode("margin_pct");
    setTargetMarginPct(String(product.target_margin_pct ?? 45));
    setSellingPrice(String(product.selling_price));
    const existing = recipeItems
      .filter((r) => r.product_id === product.id)
      .map((r) => ({
        ingredient_id: r.ingredient_id,
        quantity_used: String(r.quantity_used),
      }));
    setDraftRows(existing);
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

  // Live HPP inside editor
  const liveBatch = calculateBatchHpp(
    draftRows.map((row) => {
      const ing = ingById.get(row.ingredient_id);
      return {
        purchasePrice: ing?.purchase_price ?? 0,
        conversionRate: Number(ing?.conversion_rate ?? 1),
        quantityUsed: Number(row.quantity_used || 0),
      };
    }),
    Number(yieldPerBatch || 0)
  );

  const suggestedPrice = suggestSellingPrice(
    liveBatch.unitHpp,
    simMode === "margin_pct"
      ? { mode: "margin_pct", value: Number(targetMarginPct || 0) }
      : { mode: "profit_idr", value: Number(targetProfitIdr || 0) },
    store.rounding_step
  );

  const liveHealth = evaluateMarginHealth(liveBatch.unitHpp, Number(sellingPrice || 0));

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);

    const cleanItems = draftRows
      .filter((r) => r.ingredient_id && Number(r.quantity_used) > 0)
      .map((r) => ({
        ingredient_id: r.ingredient_id,
        quantity_used: Number(r.quantity_used),
      }));

    startTransition(async () => {
      const res = await saveProductAction({
        id: editId,
        name,
        category: category.trim() || "Cookies",
        image_url: imageUrl,
        yield_per_batch: Number(yieldPerBatch || 1),
        target_margin_pct: Number(targetMarginPct || 40),
        selling_price: Number(sellingPrice || 0),
        recipe_items: cleanItems,
      });

      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }

      setEditorOpen(false);
      setMessage({ type: "ok", text: "Resep & harga jual berhasil disimpan." });
    });
  }

  function handleArchive(product: ProductRow) {
    if (!confirm(`Arsipkan produk "${product.name}"? Riwayat transaksi lama tetap aman.`)) return;
    startTransition(async () => {
      const res = await archiveProductAction(product.id);
      if (res.error) setMessage({ type: "err", text: res.error });
    });
  }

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

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Resep &amp; Live HPP</h1>
          <p className="text-sm text-ink-muted">
            HPP adonan terhitung otomatis dari harga bahan baku. Biaya packing (OPP, Bawang, Kresek, Label) dihitung per pesanan saat checkout.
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
              ? "Belum ada produk."
              : `Belum ada produk di kategori ${categoryFilter}.`}
          </p>
          <p className="text-sm text-ink-muted">
            Tambahkan varian produk beserta komposisi bahan per batch untuk melihat HPP dan saran harga jual.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {filteredProducts.map((product) => {
            const hpp = getProductHpp(product.id, product.yield_per_batch);
            const health = evaluateMarginHealth(hpp.unitHpp, product.selling_price);
            const badgeClass =
              health.status === "HEALTHY"
                ? "bg-[#DCFCE7] text-[#166534]"
                : health.status === "MEDIUM"
                  ? "bg-[#FEF3C7] text-[#92400E]"
                  : "bg-[#FEE2E2] text-[#991B1B]";

            return (
              <article key={product.id} className="tactile-card p-4 flex flex-col justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-16 h-16 rounded-xl border-2 border-ink bg-muted overflow-hidden shrink-0 flex items-center justify-center">
                    {product.image_url ? (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img
                        src={product.image_url}
                        alt={product.name}
                        width={64}
                        height={64}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <Cookie className="w-7 h-7 text-ink-muted" aria-hidden={true} />
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <h2 className="font-extrabold text-base text-ink truncate">
                      {product.name}
                    </h2>
                    <p className="text-xs text-ink-muted">
                      1 batch = {product.yield_per_batch} pcs (modal batch {formatRupiah(hpp.batchCost)})
                    </p>
                    <div className="mt-2 flex items-center gap-2 flex-wrap">
                      <span className="px-2.5 py-0.5 rounded-full text-xs font-bold border border-ink bg-lilac/40 text-ink">
                        {product.category || "Cookies"}
                      </span>
                      <span className={cn("px-2.5 py-0.5 rounded-full text-xs font-bold border border-ink", badgeClass)}>
                        {health.label} ({health.marginPct}%)
                      </span>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2 p-3 rounded-xl bg-canvas border border-ink/20 text-xs tabular-nums">
                  <div>
                    <p className="text-ink-muted">HPP Adonan / pcs</p>
                    <p className="font-extrabold text-sm text-ink">{formatRupiah(hpp.unitHpp)}</p>
                    {estimatedOppCost > 0 && (
                      <p className="text-[11px] text-ink-muted">
                        + ~{formatRupiah(estimatedOppCost)} OPP
                      </p>
                    )}
                  </div>
                  <div>
                    <p className="text-ink-muted">Harga Jual</p>
                    <p className="font-extrabold text-sm text-ink">
                      {formatRupiah(product.selling_price)}
                    </p>
                    <p className="text-[11px] text-[#166534] font-bold">
                      Untung {formatRupiah(health.profitPerUnit)}/pcs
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
                    <span>Edit Resep &amp; Harga</span>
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

      {/* Recipe & Live HPP Modal */}
      {editorOpen && (
        <div
          className="fixed inset-0 z-50 bg-ink/45 flex items-end sm:items-center justify-center p-0 sm:p-4 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          aria-label="Edit Resep dan HPP"
          onKeyDown={(e) => {
            if (e.key === "Escape") setEditorOpen(false);
          }}
        >
          <form
            onSubmit={handleSubmit}
            className="w-full max-w-2xl bg-canvas border-2 border-ink rounded-t-3xl sm:rounded-3xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="bg-surface px-5 py-4 border-b-2 border-ink flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-ink">
                {editId ? "Edit Resep & Harga" : "Tambah Produk Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setEditorOpen(false)}
                aria-label="Tutup editor resep"
                className="w-11 h-11 rounded-xl border-2 border-ink bg-muted flex items-center justify-center"
              >
                <X className="w-5 h-5" aria-hidden={true} />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto flex-1">
              <div className="tactile-card p-4 space-y-3">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label htmlFor="prod-name" className="block text-xs font-bold mb-1">
                      Nama Produk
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
                  <div>
                    <label htmlFor="prod-yield" className="block text-xs font-bold mb-1">
                      Hasil 1 Batch Produksi (pcs)
                    </label>
                    <input
                      id="prod-yield"
                      type="number"
                      min={1}
                      required
                      value={yieldPerBatch}
                      onChange={(e) => setYieldPerBatch(e.target.value)}
                      className="w-full h-11 px-3 tactile-input text-sm font-bold tabular-nums"
                    />
                  </div>
                </div>

                <div className="space-y-2">
                  <label htmlFor="prod-category" className="block text-xs font-bold">
                    Kategori Produk
                  </label>
                  <div className="flex items-center gap-1.5 flex-wrap">
                    {allCategories.map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setCategory(cat)}
                        className={cn(
                          "min-h-9 px-3 rounded-full border-2 border-ink text-xs font-extrabold",
                          category === cat ? "bg-lilac text-ink" : "bg-canvas text-ink-muted"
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

                <div className="flex items-center gap-3">
                  <label
                    htmlFor="prod-photo"
                    className="min-h-11 px-3.5 rounded-xl border-2 border-ink bg-muted font-bold text-xs inline-flex items-center gap-2"
                  >
                    <Upload className="w-4 h-4" aria-hidden={true} />
                    <span>{uploading ? "Mengupload..." : "Upload Foto Produk"}</span>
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

              <div className="tactile-card p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="font-extrabold text-sm text-ink">Bahan Baku per Batch</h3>
                    <p className="text-xs text-ink-muted">
                      Masukkan takaran untuk 1 batch adonan
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={ingredients.length === 0}
                    onClick={() =>
                      setDraftRows([
                        ...draftRows,
                        { ingredient_id: ingredients[0]?.id ?? "", quantity_used: "" },
                      ])
                    }
                    className="min-h-11 px-3 rounded-xl border-2 border-ink bg-lilac font-bold text-xs flex items-center gap-1"
                  >
                    <Plus className="w-3.5 h-3.5" aria-hidden={true} />
                    <span>Tambah</span>
                  </button>
                </div>

                {ingredients.length === 0 ? (
                  <p className="text-xs text-[#991B1B] font-semibold">
                    Tambahkan bahan baku terlebih dahulu di menu Bahan &amp; Packing.
                  </p>
                ) : (
                  <div className="space-y-2.5">
                    {draftRows.map((row, idx) => {
                      const ing = ingById.get(row.ingredient_id);
                      const rowCost = ing
                        ? Math.round(
                            calculateIngredientUnitCost(
                              ing.purchase_price,
                              Number(ing.conversion_rate)
                            ) * Number(row.quantity_used || 0)
                          )
                        : 0;

                      return (
                        <div
                          key={idx}
                          className="p-3 rounded-xl bg-muted border border-ink/30 space-y-2"
                        >
                          <div className="flex items-center gap-2">
                            <select
                              aria-label="Pilih bahan"
                              value={row.ingredient_id}
                              onChange={(e) => {
                                const next = [...draftRows];
                                next[idx] = { ...row, ingredient_id: e.target.value };
                                setDraftRows(next);
                              }}
                              className="flex-1 h-11 px-2.5 tactile-input text-sm font-semibold"
                            >
                              {ingredients.map((item) => (
                                <option key={item.id} value={item.id}>
                                  {item.name} ({item.base_unit})
                                </option>
                              ))}
                            </select>
                            <button
                              type="button"
                              aria-label="Hapus baris bahan"
                              onClick={() =>
                                setDraftRows(draftRows.filter((_, i) => i !== idx))
                              }
                              className="w-11 h-11 rounded-xl border-2 border-ink bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center shrink-0"
                            >
                              <Trash2 className="w-4 h-4" aria-hidden={true} />
                            </button>
                          </div>

                          <div className="flex items-center justify-between gap-3">
                            <div className="flex items-center gap-2">
                              <input
                                type="number"
                                step="any"
                                min={0}
                                aria-label="Jumlah takaran"
                                value={row.quantity_used}
                                onChange={(e) => {
                                  const next = [...draftRows];
                                  next[idx] = { ...row, quantity_used: e.target.value };
                                  setDraftRows(next);
                                }}
                                placeholder="0"
                                className="w-28 h-10 px-2.5 tactile-input text-sm font-bold tabular-nums"
                              />
                              <span className="text-xs font-bold text-ink-muted">
                                {ing?.base_unit ?? "gram"}
                              </span>
                            </div>
                            <p className="text-sm font-extrabold text-ink tabular-nums">
                              {formatRupiah(rowCost)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Live HPP + Simulator Harga */}
              <div className="tactile-card p-4 space-y-4 bg-surface">
                <div className="grid grid-cols-2 gap-3 p-3 rounded-xl bg-canvas border-2 border-ink tabular-nums">
                  <div>
                    <p className="text-xs text-ink-muted">Modal 1 Batch</p>
                    <p className="text-lg font-extrabold text-ink">
                      {formatRupiah(liveBatch.batchCost)}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-ink-muted">HPP Adonan / pcs</p>
                    <p className="text-lg font-extrabold text-ink">
                      {formatRupiah(liveBatch.unitHpp)}
                    </p>
                  </div>
                </div>

                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-2 flex-wrap">
                    <h3 className="font-extrabold text-sm text-ink">
                      Simulator Harga Jual
                    </h3>
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => setSimMode("margin_pct")}
                        className={cn(
                          "px-3 min-h-9 rounded-full border-2 border-ink text-xs font-bold",
                          simMode === "margin_pct" ? "bg-lilac" : "bg-canvas"
                        )}
                      >
                        Target Margin (%)
                      </button>
                      <button
                        type="button"
                        onClick={() => setSimMode("profit_idr")}
                        className={cn(
                          "px-3 min-h-9 rounded-full border-2 border-ink text-xs font-bold",
                          simMode === "profit_idr" ? "bg-lilac" : "bg-canvas"
                        )}
                      >
                        Target Untung (Rp)
                      </button>
                    </div>
                  </div>

                  {simMode === "margin_pct" ? (
                    <div className="flex items-center gap-3">
                      <input
                        type="range"
                        min={10}
                        max={85}
                        aria-label="Slider target margin persen"
                        value={targetMarginPct}
                        onChange={(e) => setTargetMarginPct(e.target.value)}
                        className="flex-1"
                      />
                      <span className="w-16 text-right font-extrabold text-sm tabular-nums">
                        {targetMarginPct}%
                      </span>
                    </div>
                  ) : (
                    <div>
                      <label htmlFor="target-profit" className="block text-xs font-bold mb-1">
                        Target Untung per pcs (Rp)
                      </label>
                      <input
                        id="target-profit"
                        type="number"
                        min={0}
                        value={targetProfitIdr}
                        onChange={(e) => setTargetProfitIdr(e.target.value)}
                        className="w-full h-11 px-3 tactile-input text-sm font-bold tabular-nums"
                      />
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3 p-3 rounded-xl bg-muted border border-ink">
                    <div>
                      <p className="text-xs text-ink-muted">
                        Saran Harga (dibulatkan ke {formatRupiah(store.rounding_step)})
                      </p>
                      <p className="text-base font-extrabold text-ink tabular-nums">
                        {formatRupiah(suggestedPrice)}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSellingPrice(String(suggestedPrice))}
                      className="min-h-10 px-3 rounded-xl border-2 border-ink bg-lilac font-bold text-xs"
                    >
                      Pakai Saran
                    </button>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-end">
                    <div>
                      <label htmlFor="final-price" className="block text-xs font-bold mb-1">
                        Harga Jual Final (Rp)
                      </label>
                      <input
                        id="final-price"
                        type="number"
                        min={0}
                        required
                        value={sellingPrice}
                        onChange={(e) => setSellingPrice(e.target.value)}
                        className="w-full h-11 px-3 tactile-input text-base font-extrabold tabular-nums"
                      />
                    </div>
                    <div
                      className={cn(
                        "h-11 px-3 rounded-xl border-2 border-ink flex items-center justify-between text-xs font-extrabold tabular-nums",
                        liveHealth.status === "HEALTHY"
                          ? "bg-[#DCFCE7] text-[#166534]"
                          : liveHealth.status === "MEDIUM"
                            ? "bg-[#FEF3C7] text-[#92400E]"
                            : "bg-[#FEE2E2] text-[#991B1B]"
                      )}
                    >
                      <span>{liveHealth.label}</span>
                      <span>
                        {liveHealth.marginPct}% ({formatRupiah(liveHealth.profitPerUnit)})
                      </span>
                    </div>
                  </div>
                </div>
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
                {isPending ? "Menyimpan..." : "Simpan Resep"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
