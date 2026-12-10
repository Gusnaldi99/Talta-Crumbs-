"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2, Package, Sparkles, X } from "lucide-react";
import type {
  PackagingItemRow,
  PackagingRuleRow,
} from "@/lib/supabase/types";
import {
  createPackagingItemAction,
  updatePackagingItemAction,
  savePackagingRuleAction,
  deletePackagingRuleAction,
  seedDefaultCategoryPackingAction,
} from "@/actions/packaging";
import { calculatePackagingUnitCost } from "@/lib/domain/packaging";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

interface Props {
  packagingItems: PackagingItemRow[];
  packagingRules: PackagingRuleRow[];
}

const CATEGORY_PRESETS = ["Cookies", "Saltbread", "Choux"];

function describeRule(rule: PackagingRuleRow): string {
  if (rule.rule_type === "PER_PCS") {
    return `${rule.qty_used} pcs untuk setiap 1 pcs produk`;
  }
  if (rule.rule_type === "PER_ORDER") {
    return `${rule.qty_used} pcs untuk setiap pesanan`;
  }
  if (rule.rule_type === "PER_STEP") {
    const step = rule.step_size ?? 1;
    const rangeLabel = rule.max_qty
      ? `${rule.min_qty}–${rule.max_qty} pcs`
      : `${rule.min_qty} pcs ke atas`;
    return `${rule.qty_used} pcs per kelipatan ${step} pcs (jika ${rangeLabel})`;
  }
  return rule.max_qty
    ? `${rule.qty_used} pcs jika total ${rule.min_qty}–${rule.max_qty} pcs`
    : `${rule.qty_used} pcs jika total ${rule.min_qty} pcs ke atas`;
}

export function PackingClient({ packagingItems, packagingRules }: Props) {
  const [isPending, startTransition] = useTransition();
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);
  const [ruleCategoryFilter, setRuleCategoryFilter] = useState<string>("Cookies");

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

  // Add rule modal/form
  const [showAddRule, setShowAddRule] = useState(false);
  const [ruleForm, setRuleForm] = useState({
    category: "Cookies",
    packaging_item_id: packagingItems[0]?.id ?? "",
    rule_type: "PER_PCS" as PackagingRuleRow["rule_type"],
    min_qty: "1",
    max_qty: "",
    step_size: "3",
    qty_used: "1",
  });

  const packNameById = new Map(packagingItems.map((p) => [p.id, p.name]));
  const allCategories = Array.from(
    new Set([
      ...CATEGORY_PRESETS,
      ...packagingRules.map((r) => r.category || "Cookies"),
    ])
  );
  const visibleRules = packagingRules.filter(
    (r) => (r.category || "Cookies").toLowerCase() === ruleCategoryFilter.toLowerCase()
  );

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
      setMessage({ type: "ok", text: "Harga packing diperbarui." });
    });
  }

  function handleToggleRule(rule: PackagingRuleRow) {
    startTransition(async () => {
      const res = await savePackagingRuleAction(rule.id, {
        category: rule.category || "Cookies",
        packaging_item_id: rule.packaging_item_id,
        rule_type: rule.rule_type,
        min_qty: rule.min_qty,
        max_qty: rule.max_qty,
        step_size: rule.step_size,
        qty_used: rule.qty_used,
        is_active: !rule.is_active,
      });
      if (res.error) {
        setMessage({ type: "err", text: res.error });
      }
    });
  }

  function handleDeleteRule(rule: PackagingRuleRow) {
    const itemName = packNameById.get(rule.packaging_item_id) ?? "aturan ini";
    if (!confirm(`Hapus aturan packing "${itemName}" untuk ${rule.category}?`)) return;
    startTransition(async () => {
      const res = await deletePackagingRuleAction(rule.id);
      if (res.error) setMessage({ type: "err", text: res.error });
    });
  }

  function handleAddRuleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const res = await savePackagingRuleAction(null, {
        category: ruleForm.category.trim() || "Cookies",
        packaging_item_id: ruleForm.packaging_item_id,
        rule_type: ruleForm.rule_type,
        min_qty: Number(ruleForm.min_qty || 1),
        max_qty: ruleForm.max_qty.trim() ? Number(ruleForm.max_qty) : null,
        step_size:
          ruleForm.rule_type === "PER_STEP" ? Number(ruleForm.step_size || 2) : null,
        qty_used: Number(ruleForm.qty_used || 1),
        is_active: true,
      });
      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }
      setRuleCategoryFilter(ruleForm.category.trim() || "Cookies");
      setShowAddRule(false);
      setMessage({ type: "ok", text: "Aturan packing baru berhasil ditambahkan." });
    });
  }

  function handleSeedDefaults() {
    setMessage(null);
    startTransition(async () => {
      const res = await seedDefaultCategoryPackingAction();
      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }
      setMessage({
        type: "ok",
        text: "Item & aturan packing bawaan (Cookies, Saltbread, Choux) berhasil dilengkapi.",
      });
    });
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Packing &amp; Aturan Otomatis</h1>
          <p className="text-sm text-ink-muted">
            Atur harga kemasan dan aturan pemakaian packing otomatis per kategori produk.
          </p>
        </div>

        <button
          type="button"
          disabled={isPending}
          onClick={handleSeedDefaults}
          className="min-h-11 px-4 tactile-btn bg-peach text-ink font-extrabold text-xs sm:text-sm inline-flex items-center justify-center gap-1.5 shrink-0"
        >
          <Sparkles className="w-4 h-4" aria-hidden={true} />
          <span>Lengkapi Aturan Saltbread &amp; Choux</span>
        </button>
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

      {/* Section 1: Aturan Packing Otomatis per Kategori */}
      <section className="space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-lg font-extrabold text-ink">
              Aturan Packing per Kategori
            </h2>
            <p className="text-xs text-ink-muted">
              Setiap kategori punya aturan sendiri saat checkout Kasir &amp; Pre-Order.
            </p>
          </div>
          <button
            type="button"
            disabled={packagingItems.length === 0}
            onClick={() => {
              setRuleForm((prev) => ({
                ...prev,
                category: ruleCategoryFilter,
                packaging_item_id: prev.packaging_item_id || packagingItems[0]?.id || "",
              }));
              setShowAddRule(true);
            }}
            className="min-h-11 px-4 tactile-btn bg-lilac text-ink font-extrabold text-sm inline-flex items-center justify-center gap-1.5 shrink-0"
          >
            <Plus className="w-4 h-4" aria-hidden={true} />
            <span>Tambah Aturan</span>
          </button>
        </div>

        <div className="flex items-center gap-1.5 flex-wrap">
          {allCategories.map((cat) => {
            const count = packagingRules.filter(
              (r) => (r.category || "Cookies").toLowerCase() === cat.toLowerCase()
            ).length;
            const active = ruleCategoryFilter.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                type="button"
                onClick={() => setRuleCategoryFilter(cat)}
                className={cn(
                  "min-h-10 px-3.5 rounded-full border-2 border-ink text-xs font-extrabold",
                  active ? "bg-lilac text-ink" : "bg-surface text-ink-muted"
                )}
              >
                {cat} ({count})
              </button>
            );
          })}
        </div>

        {visibleRules.length === 0 ? (
          <div className="tactile-card p-6 text-center space-y-2">
            <p className="font-bold text-sm text-ink">
              Belum ada aturan packing untuk kategori {ruleCategoryFilter}.
            </p>
            <p className="text-xs text-ink-muted">
              Klik <strong>Tambah Aturan</strong> atau <strong>Lengkapi Aturan Saltbread &amp; Choux</strong> di atas.
            </p>
          </div>
        ) : (
          <div className="space-y-2">
            {visibleRules.map((rule) => {
              const itemName = packNameById.get(rule.packaging_item_id) ?? "Item Packing";
              return (
                <div
                  key={rule.id}
                  className="tactile-card p-3.5 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0">
                    <p className="font-extrabold text-sm text-ink break-words">{itemName}</p>
                    <p className="text-xs text-ink-muted">{describeRule(rule)}</p>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleToggleRule(rule)}
                      className={cn(
                        "min-h-10 px-3 rounded-full border-2 border-ink text-xs font-bold",
                        rule.is_active
                          ? "bg-[#DCFCE7] text-[#166534]"
                          : "bg-muted text-ink-muted"
                      )}
                    >
                      {rule.is_active ? "Aktif" : "Nonaktif"}
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDeleteRule(rule)}
                      aria-label={`Hapus aturan ${itemName}`}
                      className="w-10 h-10 rounded-xl border-2 border-ink bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center"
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

      {/* Section 2: Daftar Harga Item Packing */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-lg font-extrabold text-ink flex items-center gap-2">
            <Package className="w-4 h-4" aria-hidden={true} />
            <span>Harga Item Packing</span>
          </h2>
          <button
            type="button"
            onClick={() => setShowAddPack((v) => !v)}
            className="min-h-11 px-4 tactile-btn bg-surface text-ink font-bold text-sm flex items-center gap-2"
          >
            <Plus className="w-4 h-4" aria-hidden={true} />
            <span>{showAddPack ? "Tutup" : "Tambah Item"}</span>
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
                placeholder="Contoh: Paper Bag M"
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
                onChange={(e) => setPackForm({ ...packForm, pack_price: e.target.value })}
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
      </section>

      {/* Modal Tambah Aturan Packing */}
      {showAddRule && (
        <div
          className="fixed inset-0 z-50 bg-ink/45 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Tambah Aturan Packing"
          onKeyDown={(e) => {
            if (e.key === "Escape") setShowAddRule(false);
          }}
        >
          <form
            onSubmit={handleAddRuleSubmit}
            className="w-full max-w-md bg-canvas border-2 border-ink rounded-t-3xl sm:rounded-3xl overflow-hidden"
          >
            <div className="bg-surface px-5 py-4 border-b-2 border-ink flex items-center justify-between">
              <h2 className="font-extrabold text-base text-ink">Tambah Aturan Packing</h2>
              <button
                type="button"
                onClick={() => setShowAddRule(false)}
                aria-label="Tutup form aturan"
                className="w-10 h-10 rounded-xl border-2 border-ink bg-muted flex items-center justify-center"
              >
                <X className="w-4 h-4" aria-hidden={true} />
              </button>
            </div>

            <div className="p-5 space-y-3.5">
              <div>
                <label htmlFor="rule-cat" className="block text-xs font-bold mb-1">
                  Kategori Produk
                </label>
                <input
                  id="rule-cat"
                  required
                  value={ruleForm.category}
                  onChange={(e) => setRuleForm({ ...ruleForm, category: e.target.value })}
                  placeholder="Cookies / Saltbread / Choux"
                  className="w-full h-11 px-3 tactile-input text-sm font-semibold"
                />
              </div>

              <div>
                <label htmlFor="rule-item" className="block text-xs font-bold mb-1">
                  Item Packing
                </label>
                <select
                  id="rule-item"
                  value={ruleForm.packaging_item_id}
                  onChange={(e) =>
                    setRuleForm({ ...ruleForm, packaging_item_id: e.target.value })
                  }
                  className="w-full h-11 px-3 tactile-input text-sm font-semibold"
                >
                  {packagingItems.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label htmlFor="rule-type" className="block text-xs font-bold mb-1">
                  Jenis Aturan
                </label>
                <select
                  id="rule-type"
                  value={ruleForm.rule_type}
                  onChange={(e) =>
                    setRuleForm({
                      ...ruleForm,
                      rule_type: e.target.value as PackagingRuleRow["rule_type"],
                    })
                  }
                  className="w-full h-11 px-3 tactile-input text-sm font-semibold"
                >
                  <option value="PER_PCS">Per 1 pcs produk</option>
                  <option value="PER_ORDER">Per pesanan (1x per order)</option>
                  <option value="QTY_RANGE">Rentang jumlah produk (min–max)</option>
                  <option value="PER_STEP">Kelipatan per N pcs produk</option>
                </select>
              </div>

              {(ruleForm.rule_type === "QTY_RANGE" || ruleForm.rule_type === "PER_STEP") && (
                <div className="grid grid-cols-2 gap-2.5">
                  <div>
                    <label htmlFor="rule-min" className="block text-xs font-bold mb-1">
                      Minimal Qty
                    </label>
                    <input
                      id="rule-min"
                      type="number"
                      min={1}
                      required
                      value={ruleForm.min_qty}
                      onChange={(e) => setRuleForm({ ...ruleForm, min_qty: e.target.value })}
                      className="w-full h-10 px-3 tactile-input text-sm tabular-nums"
                    />
                  </div>
                  <div>
                    <label htmlFor="rule-max" className="block text-xs font-bold mb-1">
                      Maksimal Qty (kosong = ke atas)
                    </label>
                    <input
                      id="rule-max"
                      type="number"
                      min={1}
                      value={ruleForm.max_qty}
                      onChange={(e) => setRuleForm({ ...ruleForm, max_qty: e.target.value })}
                      placeholder="Tak terbatas"
                      className="w-full h-10 px-3 tactile-input text-sm tabular-nums"
                    />
                  </div>
                </div>
              )}

              <div className="grid grid-cols-2 gap-2.5">
                {ruleForm.rule_type === "PER_STEP" && (
                  <div>
                    <label htmlFor="rule-step" className="block text-xs font-bold mb-1">
                      Setiap Kelipatan (pcs)
                    </label>
                    <input
                      id="rule-step"
                      type="number"
                      min={1}
                      required
                      value={ruleForm.step_size}
                      onChange={(e) => setRuleForm({ ...ruleForm, step_size: e.target.value })}
                      className="w-full h-10 px-3 tactile-input text-sm tabular-nums"
                    />
                  </div>
                )}
                <div>
                  <label htmlFor="rule-qty" className="block text-xs font-bold mb-1">
                    Jumlah Packing Dipakai
                  </label>
                  <input
                    id="rule-qty"
                    type="number"
                    min={1}
                    required
                    value={ruleForm.qty_used}
                    onChange={(e) => setRuleForm({ ...ruleForm, qty_used: e.target.value })}
                    className="w-full h-10 px-3 tactile-input text-sm tabular-nums"
                  />
                </div>
              </div>
            </div>

            <div className="bg-surface px-5 py-3.5 border-t-2 border-ink flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowAddRule(false)}
                className="min-h-11 px-4 rounded-xl border-2 border-ink bg-canvas font-bold text-sm"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="min-h-11 px-5 tactile-btn bg-mint text-ink font-extrabold text-sm"
              >
                {isPending ? "Menyimpan..." : "Simpan Aturan"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
