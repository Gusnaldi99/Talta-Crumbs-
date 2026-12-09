"use client";

import { useState, useTransition } from "react";
import { Plus, Check, Trash2, Package, Boxes } from "lucide-react";
import type {
  IngredientRow,
  PackagingItemRow,
  PackagingRuleRow,
} from "@/lib/supabase/types";
import {
  createIngredientAction,
  updateIngredientPriceAction,
  archiveIngredientAction,
} from "@/actions/ingredients";
import {
  createPackagingItemAction,
  updatePackagingItemAction,
  savePackagingRuleAction,
} from "@/actions/packaging";
import { calculateIngredientUnitCost } from "@/lib/domain/hpp";
import { calculatePackagingUnitCost } from "@/lib/domain/packaging";
import { formatRupiah, formatNumberId } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Props {
  ingredients: IngredientRow[];
  packagingItems: PackagingItemRow[];
  packagingRules: PackagingRuleRow[];
}

export function BahanClient({
  ingredients,
  packagingItems,
  packagingRules,
}: Props) {
  const [tab, setTab] = useState<"bahan" | "packing">("bahan");
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  // Quick inline price edit state
  const [editingPriceId, setEditingPriceId] = useState<string | null>(null);
  const [editingPriceValue, setEditingPriceValue] = useState("");

  // Add ingredient form
  const [showAddIng, setShowAddIng] = useState(false);
  const [ingForm, setIngForm] = useState({
    name: "",
    category: "Bahan Kering",
    purchase_unit: "kg",
    purchase_price: "",
    base_unit: "gram",
    conversion_rate: "1000",
  });

  // Add packaging item form
  const [showAddPack, setShowAddPack] = useState(false);
  const [packForm, setPackForm] = useState({
    name: "",
    pack_price: "",
    units_per_pack: "100",
  });

  // Inline edit packaging item
  const [editingPackId, setEditingPackId] = useState<string | null>(null);
  const [editingPackPrice, setEditingPackPrice] = useState("");
  const [editingPackUnits, setEditingPackUnits] = useState("");

  function handleAddIngredient(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const res = await createIngredientAction({
        name: ingForm.name,
        category: ingForm.category,
        purchase_unit: ingForm.purchase_unit,
        purchase_price: Number(ingForm.purchase_price || 0),
        base_unit: ingForm.base_unit,
        conversion_rate: Number(ingForm.conversion_rate || 1),
      });
      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }
      setIngForm({
        name: "",
        category: "Bahan Kering",
        purchase_unit: "kg",
        purchase_price: "",
        base_unit: "gram",
        conversion_rate: "1000",
      });
      setShowAddIng(false);
      setMessage({ type: "ok", text: "Bahan baku berhasil ditambahkan." });
    });
  }

  function handleSaveInlinePrice(id: string) {
    setMessage(null);
    startTransition(async () => {
      const res = await updateIngredientPriceAction(id, Number(editingPriceValue || 0));
      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }
      setEditingPriceId(null);
      setMessage({ type: "ok", text: "Harga bahan diperbarui dan dicatat di riwayat." });
    });
  }

  function handleArchiveIngredient(id: string, name: string) {
    if (!confirm(`Hapus "${name}" dari daftar aktif? Resep lama tetap aman.`)) return;
    startTransition(async () => {
      const res = await archiveIngredientAction(id);
      if (res.error) {
        setMessage({ type: "err", text: res.error });
      }
    });
  }

  function handleAddPackaging(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const res = await createPackagingItemAction({
        name: packForm.name,
        pack_price: Number(packForm.pack_price || 0),
        units_per_pack: Number(packForm.units_per_pack || 1),
      });
      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }
      setPackForm({ name: "", pack_price: "", units_per_pack: "100" });
      setShowAddPack(false);
      setMessage({ type: "ok", text: "Item packing berhasil ditambahkan." });
    });
  }

  function handleSavePackagingEdit(item: PackagingItemRow) {
    setMessage(null);
    startTransition(async () => {
      const res = await updatePackagingItemAction(item.id, {
        name: item.name,
        pack_price: Number(editingPackPrice || 0),
        units_per_pack: Number(editingPackUnits || 1),
      });
      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }
      setEditingPackId(null);
      setMessage({ type: "ok", text: `Harga ${item.name} diperbarui.` });
    });
  }

  function handleToggleRule(rule: PackagingRuleRow) {
    startTransition(async () => {
      const res = await savePackagingRuleAction(rule.id, {
        packaging_item_id: rule.packaging_item_id,
        rule_type: rule.rule_type,
        min_qty: rule.min_qty,
        max_qty: rule.max_qty,
        qty_used: rule.qty_used,
        is_active: !rule.is_active,
      });
      if (res.error) setMessage({ type: "err", text: res.error });
    });
  }

  const packNameById = new Map(packagingItems.map((p) => [p.id, p.name]));

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Bahan &amp; Packing</h1>
          <p className="text-sm text-ink-muted">
            Atur harga bahan adonan dan kemasan otomatis berdasarkan jumlah pcs pesanan.
          </p>
        </div>

        <div className="flex gap-2">
          <button
            type="button"
            onClick={() => setTab("bahan")}
            className={cn(
              "min-h-11 px-4 rounded-xl border-2 border-ink font-bold text-sm flex items-center gap-2",
              tab === "bahan" ? "bg-lilac shadow-[2px_2px_0px_#1F1B18]" : "bg-surface"
            )}
          >
            <Package className="w-4 h-4" aria-hidden={true} />
            <span>Bahan Baku ({ingredients.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("packing")}
            className={cn(
              "min-h-11 px-4 rounded-xl border-2 border-ink font-bold text-sm flex items-center gap-2",
              tab === "packing" ? "bg-lilac shadow-[2px_2px_0px_#1F1B18]" : "bg-surface"
            )}
          >
            <Boxes className="w-4 h-4" aria-hidden={true} />
            <span>Packing ({packagingItems.length})</span>
          </button>
        </div>
      </div>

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

      {tab === "bahan" && (
        <section className="space-y-4">
          <div className="flex justify-end">
            <button
              type="button"
              onClick={() => setShowAddIng((v) => !v)}
              className="min-h-11 px-4 tactile-btn bg-lilac text-ink font-bold text-sm flex items-center gap-2"
            >
              <Plus className="w-4 h-4" aria-hidden={true} />
              <span>{showAddIng ? "Tutup Form" : "Tambah Bahan"}</span>
            </button>
          </div>

          {showAddIng && (
            <form
              onSubmit={handleAddIngredient}
              className="tactile-card-raised p-5 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4"
            >
              <div>
                <label htmlFor="ing-name" className="block text-xs font-bold mb-1">
                  Nama Bahan
                </label>
                <input
                  id="ing-name"
                  required
                  value={ingForm.name}
                  onChange={(e) => setIngForm({ ...ingForm, name: e.target.value })}
                  placeholder="Contoh: Gula pasir"
                  className="w-full h-11 px-3 tactile-input text-sm"
                />
              </div>

              <div>
                <label htmlFor="ing-cat" className="block text-xs font-bold mb-1">
                  Kategori
                </label>
                <input
                  id="ing-cat"
                  value={ingForm.category}
                  onChange={(e) => setIngForm({ ...ingForm, category: e.target.value })}
                  placeholder="Bahan Kering / Topping"
                  className="w-full h-11 px-3 tactile-input text-sm"
                />
              </div>

              <div>
                <label htmlFor="ing-price" className="block text-xs font-bold mb-1">
                  Harga Beli (Rp)
                </label>
                <input
                  id="ing-price"
                  type="number"
                  min={0}
                  required
                  value={ingForm.purchase_price}
                  onChange={(e) =>
                    setIngForm({ ...ingForm, purchase_price: e.target.value })
                  }
                  placeholder="18000"
                  className="w-full h-11 px-3 tactile-input text-sm tabular-nums"
                />
              </div>

              <div>
                <label htmlFor="ing-punit" className="block text-xs font-bold mb-1">
                  Satuan Beli
                </label>
                <input
                  id="ing-punit"
                  required
                  value={ingForm.purchase_unit}
                  onChange={(e) =>
                    setIngForm({ ...ingForm, purchase_unit: e.target.value })
                  }
                  placeholder="kg / bungkus / pack"
                  className="w-full h-11 px-3 tactile-input text-sm"
                />
              </div>

              <div>
                <label htmlFor="ing-bunit" className="block text-xs font-bold mb-1">
                  Satuan Pakai di Resep
                </label>
                <input
                  id="ing-bunit"
                  required
                  value={ingForm.base_unit}
                  onChange={(e) => setIngForm({ ...ingForm, base_unit: e.target.value })}
                  placeholder="gram / ml / butir"
                  className="w-full h-11 px-3 tactile-input text-sm"
                />
              </div>

              <div>
                <label htmlFor="ing-conv" className="block text-xs font-bold mb-1">
                  Isi per Satuan Beli
                </label>
                <input
                  id="ing-conv"
                  type="number"
                  step="any"
                  min={0.001}
                  required
                  value={ingForm.conversion_rate}
                  onChange={(e) =>
                    setIngForm({ ...ingForm, conversion_rate: e.target.value })
                  }
                  placeholder="1000"
                  className="w-full h-11 px-3 tactile-input text-sm tabular-nums"
                />
              </div>

              <div className="sm:col-span-2 lg:col-span-3 flex justify-end">
                <button
                  type="submit"
                  disabled={isPending}
                  className="min-h-11 px-5 tactile-btn bg-mint text-ink font-extrabold text-sm"
                >
                  {isPending ? "Menyimpan..." : "Simpan Bahan"}
                </button>
              </div>
            </form>
          )}

          {ingredients.length === 0 ? (
            <div className="tactile-card p-8 text-center space-y-2">
              <p className="font-bold text-ink">Belum ada bahan baku.</p>
              <p className="text-sm text-ink-muted">
                Tambahkan bahan seperti tepung, gula pasir, brown sugar, atau mentega untuk menghitung HPP.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {ingredients.map((ing) => {
                const unitCost = calculateIngredientUnitCost(
                  ing.purchase_price,
                  Number(ing.conversion_rate)
                );
                const isEditing = editingPriceId === ing.id;

                return (
                  <div
                    key={ing.id}
                    className="tactile-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h2 className="font-extrabold text-base text-ink">{ing.name}</h2>
                        <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-muted border border-ink">
                          {ing.category}
                        </span>
                      </div>
                      <p className="text-xs text-ink-muted mt-1 tabular-nums">
                        1 {ing.purchase_unit} = {formatNumberId(Number(ing.conversion_rate))}{" "}
                        {ing.base_unit} ({formatRupiah(unitCost)} / {ing.base_unit})
                      </p>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap">
                      {isEditing ? (
                        <>
                          <input
                            type="number"
                            min={0}
                            aria-label={`Harga baru untuk ${ing.name}`}
                            value={editingPriceValue}
                            onChange={(e) => setEditingPriceValue(e.target.value)}
                            className="w-32 h-11 px-3 tactile-input text-sm font-bold tabular-nums"
                          />
                          <button
                            type="button"
                            disabled={isPending}
                            onClick={() => handleSaveInlinePrice(ing.id)}
                            aria-label="Simpan harga baru"
                            className="h-11 px-3 tactile-btn bg-mint text-ink font-bold text-sm flex items-center gap-1"
                          >
                            <Check className="w-4 h-4" aria-hidden={true} />
                            <span>Simpan</span>
                          </button>
                        </>
                      ) : (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPriceId(ing.id);
                            setEditingPriceValue(String(ing.purchase_price));
                          }}
                          className="min-h-11 px-3.5 rounded-xl border-2 border-ink bg-canvas font-extrabold text-sm tabular-nums hover:bg-lilac/40 transition-colors"
                        >
                          {formatRupiah(ing.purchase_price)} / {ing.purchase_unit}
                        </button>
                      )}

                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleArchiveIngredient(ing.id, ing.name)}
                        aria-label={`Hapus ${ing.name}`}
                        className="w-11 h-11 rounded-xl border-2 border-ink bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden={true} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      {tab === "packing" && (
        <section className="space-y-6">
          <div className="space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h2 className="text-lg font-extrabold text-ink">Harga Item Packing</h2>
              <button
                type="button"
                onClick={() => setShowAddPack((v) => !v)}
                className="min-h-11 px-4 tactile-btn bg-lilac text-ink font-bold text-sm flex items-center gap-2"
              >
                <Plus className="w-4 h-4" aria-hidden={true} />
                <span>{showAddPack ? "Tutup" : "Tambah Packing"}</span>
              </button>
            </div>

            {showAddPack && (
              <form
                onSubmit={handleAddPackaging}
                className="tactile-card-raised p-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
              >
                <div>
                  <label htmlFor="pack-name" className="block text-xs font-bold mb-1">
                    Nama Kemasan
                  </label>
                  <input
                    id="pack-name"
                    required
                    value={packForm.name}
                    onChange={(e) => setPackForm({ ...packForm, name: e.target.value })}
                    placeholder="Contoh: Box Hampers"
                    className="w-full h-11 px-3 tactile-input text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="pack-price" className="block text-xs font-bold mb-1">
                    Harga Beli per Pack (Rp)
                  </label>
                  <input
                    id="pack-price"
                    type="number"
                    min={0}
                    required
                    value={packForm.pack_price}
                    onChange={(e) =>
                      setPackForm({ ...packForm, pack_price: e.target.value })
                    }
                    className="w-full h-11 px-3 tactile-input text-sm tabular-nums"
                  />
                </div>
                <div>
                  <label htmlFor="pack-units" className="block text-xs font-bold mb-1">
                    Isi per Pack (pcs/lembar)
                  </label>
                  <input
                    id="pack-units"
                    type="number"
                    min={1}
                    required
                    value={packForm.units_per_pack}
                    onChange={(e) =>
                      setPackForm({ ...packForm, units_per_pack: e.target.value })
                    }
                    className="w-full h-11 px-3 tactile-input text-sm tabular-nums"
                  />
                </div>
                <div className="sm:col-span-3 flex justify-end">
                  <button
                    type="submit"
                    disabled={isPending}
                    className="min-h-11 px-5 tactile-btn bg-mint text-ink font-extrabold text-sm"
                  >
                    Simpan Item Packing
                  </button>
                </div>
              </form>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {packagingItems.map((item) => {
                const unitCost = calculatePackagingUnitCost(
                  item.pack_price,
                  item.units_per_pack
                );
                const isEditing = editingPackId === item.id;

                return (
                  <div key={item.id} className="tactile-card p-4 space-y-2.5">
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <h3 className="font-extrabold text-base text-ink">{item.name}</h3>
                        <p className="text-xs text-ink-muted tabular-nums">
                          {formatRupiah(unitCost)} / pcs ({formatRupiah(item.pack_price)} isi{" "}
                          {item.units_per_pack})
                        </p>
                      </div>
                      {!isEditing && (
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPackId(item.id);
                            setEditingPackPrice(String(item.pack_price));
                            setEditingPackUnits(String(item.units_per_pack));
                          }}
                          className="min-h-11 px-3 rounded-xl border-2 border-ink bg-canvas text-xs font-bold"
                        >
                          Edit Harga
                        </button>
                      )}
                    </div>

                    {isEditing && (
                      <div className="flex flex-wrap items-center gap-2 pt-1">
                        <input
                          type="number"
                          min={0}
                          aria-label={`Harga pack ${item.name}`}
                          value={editingPackPrice}
                          onChange={(e) => setEditingPackPrice(e.target.value)}
                          className="w-28 h-11 px-2.5 tactile-input text-sm tabular-nums"
                          placeholder="Harga pack"
                        />
                        <input
                          type="number"
                          min={1}
                          aria-label={`Isi pack ${item.name}`}
                          value={editingPackUnits}
                          onChange={(e) => setEditingPackUnits(e.target.value)}
                          className="w-24 h-11 px-2.5 tactile-input text-sm tabular-nums"
                          placeholder="Isi"
                        />
                        <button
                          type="button"
                          disabled={isPending}
                          onClick={() => handleSavePackagingEdit(item)}
                          className="h-11 px-3 tactile-btn bg-mint text-ink font-bold text-sm"
                        >
                          Simpan
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>

          <div className="space-y-3">
            <div>
              <h2 className="text-lg font-extrabold text-ink">
                Aturan Packing Otomatis per Pesanan
              </h2>
              <p className="text-xs text-ink-muted">
                Dipakai otomatis saat checkout Kasir dan rekap kebutuhan Pre-Order.
              </p>
            </div>

            <div className="space-y-2">
              {packagingRules.map((rule) => {
                const itemName = packNameById.get(rule.packaging_item_id) ?? "Item Packing";
                const desc =
                  rule.rule_type === "PER_PCS"
                    ? `${rule.qty_used} pcs untuk setiap 1 cookies`
                    : rule.rule_type === "PER_ORDER"
                      ? `${rule.qty_used} pcs untuk setiap pesanan`
                      : rule.max_qty
                        ? `${rule.qty_used} pcs jika total pesanan ${rule.min_qty} sampai ${rule.max_qty} cookies`
                        : `${rule.qty_used} pcs jika total pesanan ${rule.min_qty} cookies ke atas`;

                return (
                  <div
                    key={rule.id}
                    className="tactile-card p-3.5 flex items-center justify-between gap-3"
                  >
                    <div>
                      <p className="font-extrabold text-sm text-ink">{itemName}</p>
                      <p className="text-xs text-ink-muted">{desc}</p>
                    </div>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleToggleRule(rule)}
                      className={cn(
                        "min-h-11 px-3.5 rounded-full border-2 border-ink text-xs font-bold",
                        rule.is_active
                          ? "bg-[#DCFCE7] text-[#166534]"
                          : "bg-muted text-ink-muted"
                      )}
                    >
                      {rule.is_active ? "Aktif" : "Nonaktif"}
                    </button>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}
    </div>
  );
}
