"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import {
  Plus,
  ClipboardList,
  MessageCircle,
  Receipt,
  QrCode,
  Banknote,
  X,
  Cookie,
  Package,
  Clock,
  Minus,
  Share2,
  ExternalLink,
  Pencil,
  Trash2,
  MapPin,
  Phone,
} from "lucide-react";
import type {
  CustomerRow,
  ProductRow,
  StoreRow,
  TransactionItemRow,
  TransactionRow,
} from "@/lib/supabase/types";
import {
  buildPreOrderWhatsAppMessage,
  summarizePoByVariant,
  summarizePoIngredients,
  type ProductRecipeMapEntry,
} from "@/lib/domain/preorder";
import {
  aggregateOrdersPackaging,
  type PackagingRuleInput,
} from "@/lib/domain/packaging";
import {
  bulkUpdateProductionStatusAction,
  createOrderAction,
  deletePreOrderAction,
  markOrderPaidAction,
  updatePreOrderAction,
  updateProductionStatusAction,
} from "@/actions/orders";
import {
  togglePublicPoAction,
  updatePublicPoCategoriesAction,
  updatePublicPoReadyAtAction,
} from "@/actions/store";
import { QrisModal } from "@/components/pos/QrisModal";
import { ReceiptModal } from "@/components/pos/ReceiptCard";
import {
  formatDateTimeId,
  formatDayDateTimeId,
  formatNumberId,
  formatRupiah,
} from "@/lib/format";
import { cn } from "@/lib/utils";

interface Props {
  store: StoreRow;
  orders: TransactionRow[];
  orderItems: TransactionItemRow[];
  products: ProductRow[];
  customers: CustomerRow[];
  recipesByProductId: Record<string, ProductRecipeMapEntry>;
  packagingRules: PackagingRuleInput[];
}

type StatusFilter = "ALL" | "WAITING" | "BAKING" | "READY" | "COMPLETED";
type DateFilter = "ALL" | "TODAY" | "TOMORROW" | "WEEK";

function toLocalDatetimeInput(iso: string | null): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours()
  )}:${pad(d.getMinutes())}`;
}

export function PoClient({
  store,
  orders,
  orderItems,
  products,
  customers,
  recipesByProductId,
  packagingRules,
}: Props) {
  const [isPending, startTransition] = useTransition();
  const [statusTab, setStatusTab] = useState<StatusFilter>("WAITING");
  const [dateFilter, setDateFilter] = useState<DateFilter>("ALL");
  const [search, setSearch] = useState("");
  const [showNeeds, setShowNeeds] = useState(false);
  const [showFormModal, setShowFormModal] = useState(false);
  const [editingOrderId, setEditingOrderId] = useState<string | null>(null);
  const [publicPoOpen, setPublicPoOpen] = useState(store.public_po_enabled ?? true);
  const [publicPoCategories, setPublicPoCategories] = useState<string[]>(
    store.public_po_categories ?? []
  );
  const [publicPoReadyAt, setPublicPoReadyAt] = useState<string | null>(
    store.public_po_ready_at ?? null
  );
  const [readyAtInput, setReadyAtInput] = useState<string>(
    toLocalDatetimeInput(store.public_po_ready_at ?? null)
  );
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const availableCategories = Array.from(
    new Set([
      "Cookies",
      "Saltbread",
      "Choux",
      ...products.map((p) => p.category || "Cookies"),
    ])
  );

  // Create / Edit PO form state
  const [poCustomer, setPoCustomer] = useState("");
  const [poPhone, setPoPhone] = useState("");
  const [poAddress, setPoAddress] = useState("");
  const [poPickupAt, setPoPickupAt] = useState("");
  const [poPaidNow, setPoPaidNow] = useState<"UNPAID" | "CASH" | "QRIS">("UNPAID");
  const [poCart, setPoCart] = useState<Record<string, number>>({});

  // Payment / receipt modals
  const [qrisOrder, setQrisOrder] = useState<TransactionRow | null>(null);
  const [receiptOrder, setReceiptOrder] = useState<{
    transaction: TransactionRow;
    items: TransactionItemRow[];
  } | null>(null);

  const itemsByTx = new Map<string, TransactionItemRow[]>();
  for (const item of orderItems) {
    const arr = itemsByTx.get(item.transaction_id) ?? [];
    arr.push(item);
    itemsByTx.set(item.transaction_id, arr);
  }

  const activeOrders = orders.filter(
    (o) =>
      o.payment_status !== "VOIDED" &&
      o.payment_status !== "CANCELLED" &&
      o.production_status !== "ARCHIVED"
  );

  function matchesDateFilter(pickupAt: string | null): boolean {
    if (dateFilter === "ALL") return true;
    if (!pickupAt) return false;
    const target = new Date(pickupAt);
    const now = new Date();
    const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const startTomorrow = new Date(startToday);
    startTomorrow.setDate(startTomorrow.getDate() + 1);
    const endTomorrow = new Date(startTomorrow);
    endTomorrow.setDate(endTomorrow.getDate() + 1);
    const endWeek = new Date(startToday);
    endWeek.setDate(endWeek.getDate() + 7);

    if (dateFilter === "TODAY") return target >= startToday && target < startTomorrow;
    if (dateFilter === "TOMORROW") return target >= startTomorrow && target < endTomorrow;
    return target >= startToday && target < endWeek;
  }

  const filteredOrders = activeOrders.filter((order) => {
    if (statusTab !== "ALL" && order.production_status !== statusTab) return false;
    if (!matchesDateFilter(order.pickup_at)) return false;

    if (search.trim()) {
      const q = search.toLowerCase();
      const items = itemsByTx.get(order.id) ?? [];
      const hitName = (order.customer_name_snapshot ?? "").toLowerCase().includes(q);
      const hitCode = order.invoice_code.toLowerCase().includes(q);
      const hitMenu = items.some((i) => i.product_name_snapshot.toLowerCase().includes(q));
      if (!hitName && !hitCode && !hitMenu) return false;
    }

    return true;
  });

  const summarySource = filteredOrders.map((order) => ({
    items: (itemsByTx.get(order.id) ?? []).map((i) => ({
      productId: i.product_id,
      productName: i.product_name_snapshot,
      qty: i.qty,
    })),
  }));

  const variantTotals = summarizePoByVariant(summarySource);
  const ingredientNeeds = summarizePoIngredients(summarySource, recipesByProductId);
  const packagingNeeds = aggregateOrdersPackaging(
    summarySource.map((o) => o.items.reduce((s, i) => s + i.qty, 0)),
    packagingRules
  );

  const activeTotalValue = filteredOrders.reduce((s, o) => s + o.total_amount, 0);

  async function handleCopyPublicPoLink() {
    const url = `${window.location.origin}/open-po/${store.id}`;
    try {
      await navigator.clipboard.writeText(url);
      setMessage({
        type: "ok",
        text: "Link Open PO berhasil disalin! Tinggal kirim ke WhatsApp atau pasang di bio.",
      });
    } catch {
      prompt("Salin link Open PO ini untuk dibagikan ke pelanggan:", url);
    }
  }

  async function handleCopyTrackLink() {
    const url = `${window.location.origin}/lacak`;
    try {
      await navigator.clipboard.writeText(url);
      setMessage({
        type: "ok",
        text: "Link cek progres (/lacak) berhasil disalin! Bisa dipasang di IG Story atau WA Status.",
      });
    } catch {
      prompt("Salin link lacak PO untuk pelanggan:", url);
    }
  }

  function handleTogglePublicPo() {
    const next = !publicPoOpen;
    setPublicPoOpen(next);
    startTransition(async () => {
      const res = await togglePublicPoAction(next);
      if (res.error) {
        setPublicPoOpen(!next);
        setMessage({ type: "err", text: res.error });
        return;
      }
      setMessage({
        type: "ok",
        text: next ? "Link Open PO pelanggan dibuka." : "Link Open PO pelanggan ditutup sementara.",
      });
    });
  }

  function savePoCategories(nextCategories: string[]) {
    const prev = publicPoCategories;
    setPublicPoCategories(nextCategories);
    startTransition(async () => {
      const res = await updatePublicPoCategoriesAction(nextCategories);
      if (res.error) {
        setPublicPoCategories(prev);
        setMessage({ type: "err", text: res.error });
        return;
      }
      setMessage({
        type: "ok",
        text:
          nextCategories.length === 0
            ? "Open PO kini menampilkan semua kategori produk."
            : `Open PO diatur khusus untuk: ${nextCategories.join(", ")}.`,
      });
    });
  }

  function handleTogglePoCategory(cat: string) {
    const exists = publicPoCategories.includes(cat);
    const next = exists
      ? publicPoCategories.filter((c) => c !== cat)
      : [...publicPoCategories, cat];
    savePoCategories(next);
  }

  function handleSavePoReadyAt(isoOrNull: string | null) {
    startTransition(async () => {
      const res = await updatePublicPoReadyAtAction(isoOrNull);
      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }
      const saved = res.readyAt ?? null;
      setPublicPoReadyAt(saved);
      setReadyAtInput(toLocalDatetimeInput(saved));
      setMessage({
        type: "ok",
        text: saved
          ? `Jadwal Ready Open PO diatur ke ${formatDayDateTimeId(saved)} WIB.`
          : "Jadwal Ready Open PO dikosongkan.",
      });
    });
  }

  function openCreateModal() {
    setEditingOrderId(null);
    setPoCustomer("");
    setPoPhone("");
    setPoAddress("");
    setPoPickupAt(toLocalDatetimeInput(publicPoReadyAt));
    setPoPaidNow("UNPAID");
    setPoCart({});
    setShowFormModal(true);
  }

  function openEditModal(order: TransactionRow) {
    const items = itemsByTx.get(order.id) ?? [];
    const customer = customers.find((c) => c.id === order.customer_id);
    const nextCart: Record<string, number> = {};
    for (const item of items) {
      if (item.product_id) {
        nextCart[item.product_id] = item.qty;
      }
    }

    setEditingOrderId(order.id);
    setPoCustomer(order.customer_name_snapshot ?? "");
    setPoPhone(customer?.phone ?? "");
    setPoAddress(order.delivery_address_snapshot ?? customer?.address ?? "");
    setPoPickupAt(toLocalDatetimeInput(order.pickup_at));
    setPoCart(nextCart);
    setShowFormModal(true);
  }

  function handleCustomerSelect(nameVal: string) {
    setPoCustomer(nameVal);
    const found = customers.find(
      (c) => c.name.toLowerCase() === nameVal.trim().toLowerCase()
    );
    if (found?.phone) setPoPhone(found.phone);
    if (found?.address) setPoAddress(found.address);
  }

  function handleSubmitPoForm(e: React.FormEvent) {
    e.preventDefault();
    const entries = Object.entries(poCart).filter(([, q]) => q > 0);
    if (entries.length === 0) {
      setMessage({ type: "err", text: "Pilih minimal 1 varian produk untuk PO." });
      return;
    }

    setMessage(null);
    startTransition(async () => {
      if (editingOrderId) {
        const res = await updatePreOrderAction({
          transaction_id: editingOrderId,
          customer_name: poCustomer.trim(),
          customer_phone: poPhone.trim() || null,
          delivery_address: poAddress.trim() || null,
          pickup_at: poPickupAt ? new Date(poPickupAt).toISOString() : null,
          items: entries.map(([product_id, qty]) => ({ product_id, qty })),
        });
        if (res.error) {
          setMessage({ type: "err", text: res.error });
          return;
        }
        setShowFormModal(false);
        setMessage({ type: "ok", text: "Data Pre-Order berhasil diperbarui." });
        return;
      }

      const res = await createOrderAction({
        order_type: "PREORDER",
        customer_name: poCustomer.trim() || "Pelanggan",
        customer_phone: poPhone.trim() || null,
        delivery_address: poAddress.trim() || null,
        pickup_at: poPickupAt ? new Date(poPickupAt).toISOString() : null,
        payment_method: poPaidNow === "UNPAID" ? "UNPAID" : poPaidNow,
        payment_status: poPaidNow === "UNPAID" ? "UNPAID" : "PAID",
        items: entries.map(([product_id, qty]) => ({ product_id, qty })),
      });

      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }

      setShowFormModal(false);
      setMessage({ type: "ok", text: "Pre-Order baru berhasil dicatat!" });
    });
  }

  function handleDeletePo(order: TransactionRow) {
    const label =
      order.payment_status === "PAID"
        ? `Batalkan (Void) PO ${order.invoice_code} milik ${order.customer_name_snapshot ?? "Pelanggan"}?`
        : `Hapus PO ${order.invoice_code} milik ${order.customer_name_snapshot ?? "Pelanggan"}?`;
    if (!confirm(label)) return;

    startTransition(async () => {
      const res = await deletePreOrderAction(order.id);
      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }
      setMessage({ type: "ok", text: `PO ${order.invoice_code} dihapus.` });
    });
  }

  function handleNextStatus(order: TransactionRow) {
    const nextMap: Record<TransactionRow["production_status"], TransactionRow["production_status"]> = {
      WAITING: "BAKING",
      BAKING: "READY",
      READY: "COMPLETED",
      COMPLETED: "COMPLETED",
      ARCHIVED: "ARCHIVED",
    };
    const nextStatus = nextMap[order.production_status];
    startTransition(async () => {
      const res = await updateProductionStatusAction(order.id, nextStatus);
      if (res.error) setMessage({ type: "err", text: res.error });
    });
  }

  function handleBulkNextStatus() {
    if (statusTab !== "WAITING" && statusTab !== "BAKING" && statusTab !== "READY") return;
    if (filteredOrders.length === 0) return;

    const nextMap = {
      WAITING: { next: "BAKING" as const, label: "Sedang Dibuat" },
      BAKING: { next: "READY" as const, label: "Siap Diambil / Diantar" },
      READY: { next: "COMPLETED" as const, label: "Selesai" },
    };
    const target = nextMap[statusTab];
    if (
      !confirm(
        `Ubah status ${filteredOrders.length} pesanan PO yang tampil ke "${target.label}" sekaligus?`
      )
    ) {
      return;
    }

    startTransition(async () => {
      const res = await bulkUpdateProductionStatusAction(
        filteredOrders.map((o) => o.id),
        target.next
      );
      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }
      setMessage({
        type: "ok",
        text: `${res.count} pesanan PO dipindahkan ke "${target.label}". Halaman lacak pelanggan otomatis terupdate.`,
      });
    });
  }

  function handleMarkPaid(order: TransactionRow, method: "CASH" | "QRIS") {
    startTransition(async () => {
      const res = await markOrderPaidAction(order.id, method);
      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }
      setQrisOrder(null);
      setMessage({ type: "ok", text: `PO ${order.invoice_code} ditandai Lunas (${method}).` });
    });
  }

  function handleSendWhatsApp(order: TransactionRow) {
    const items = itemsByTx.get(order.id) ?? [];
    const text = buildPreOrderWhatsAppMessage({
      storeName: store.name,
      customerName: order.customer_name_snapshot ?? "Pelanggan",
      invoiceCode: order.invoice_code,
      pickupLabel: order.pickup_at
        ? `${formatDayDateTimeId(order.pickup_at)} WIB`
        : "Menyusul",
      items: items.map((i) => ({
        name: i.product_name_snapshot,
        qty: i.qty,
        subtotal: i.unit_price_snapshot * i.qty,
      })),
      totalAmount: order.total_amount,
      paymentStatusLabel: order.payment_status === "PAID" ? "Lunas" : "Belum Bayar",
      trackingUrl: `${window.location.origin}/lacak/${encodeURIComponent(order.invoice_code)}`,
    });

    const customer = customers.find((c) => c.id === order.customer_id);
    const cleanPhone = (customer?.phone ?? "").replace(/\D/g, "").replace(/^0/, "62");
    const base = cleanPhone ? `https://wa.me/${cleanPhone}` : "https://wa.me/";
    window.open(`${base}?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
  }

  const countByStatus = (s: StatusFilter) =>
    s === "ALL"
      ? activeOrders.length
      : activeOrders.filter((o) => o.production_status === s).length;

  return (
    <div className="space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Pre-Order (PO)</h1>
          <p className="text-sm text-ink-muted">
            Bagikan link Open PO ke pelanggan, pantau total per varian, dan kelola semua pesanan di sini.
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="min-h-11 px-4 tactile-btn bg-lilac text-ink font-extrabold text-sm flex items-center justify-center gap-2 shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden={true} />
          <span>Tambah PO Baru</span>
        </button>
      </div>

      {/* Share Link Open PO Pelanggan */}
      <section className="tactile-card p-4 bg-surface space-y-3">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h2 className="font-extrabold text-sm text-ink">
                Link Form Open PO Pelanggan
              </h2>
              <span
                className={cn(
                  "px-2.5 py-0.5 rounded-full border border-ink text-[11px] font-extrabold",
                  publicPoOpen
                    ? "bg-[#DCFCE7] text-[#166534]"
                    : "bg-[#FEE2E2] text-[#991B1B]"
                )}
              >
                {publicPoOpen
                  ? publicPoCategories.length > 0
                    ? `Open PO Dibuka · ${publicPoCategories.join(", ")}`
                    : "Open PO Dibuka · Semua"
                  : "Open PO Ditutup"}
              </span>
            </div>
            <p className="text-xs text-ink-muted mt-0.5">
              Atur kategori &amp; jadwal ready Open PO sekali di bawah. Pelanggan langsung melihat jadwal ready-nya di link Open PO, dan pesanan otomatis memakai jadwal tersebut.
            </p>
          </div>

          <div className="flex items-center gap-2 flex-wrap shrink-0">
            <button
              type="button"
              onClick={handleCopyPublicPoLink}
              className="min-h-10 px-3.5 tactile-btn bg-lilac text-ink font-extrabold text-xs inline-flex items-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden={true} />
              <span>Salin Link PO</span>
            </button>
            <button
              type="button"
              onClick={handleCopyTrackLink}
              className="min-h-10 px-3 rounded-xl border-2 border-ink bg-mint text-ink font-bold text-xs inline-flex items-center gap-1.5"
            >
              <Share2 className="w-3.5 h-3.5" aria-hidden={true} />
              <span>Link Lacak</span>
            </button>
            <Link
              href={`/open-po/${store.id}`}
              target="_blank"
              rel="noopener noreferrer"
              className="min-h-10 px-3 rounded-xl border-2 border-ink bg-canvas text-ink font-bold text-xs inline-flex items-center gap-1.5"
            >
              <ExternalLink className="w-3.5 h-3.5" aria-hidden={true} />
              <span>Lihat Form</span>
            </Link>
            <button
              type="button"
              disabled={isPending}
              onClick={handleTogglePublicPo}
              className="min-h-10 px-3 rounded-xl border-2 border-ink bg-muted text-ink font-bold text-xs"
            >
              {publicPoOpen ? "Tutup PO" : "Buka PO"}
            </button>
          </div>
        </div>

        <div className="pt-2.5 border-t border-ink/15 flex items-center gap-1.5 flex-wrap">
          <span className="text-xs font-bold text-ink-muted mr-1">
            Kategori Open PO:
          </span>
          <button
            type="button"
            disabled={isPending}
            onClick={() => savePoCategories([])}
            className={cn(
              "min-h-9 px-3 rounded-full border-2 border-ink text-xs font-extrabold",
              publicPoCategories.length === 0
                ? "bg-ink text-white"
                : "bg-canvas text-ink-muted"
            )}
          >
            Semua
          </button>
          {availableCategories.map((cat) => {
            const active = publicPoCategories.includes(cat);
            return (
              <button
                key={cat}
                type="button"
                disabled={isPending}
                onClick={() => handleTogglePoCategory(cat)}
                className={cn(
                  "min-h-9 px-3 rounded-full border-2 border-ink text-xs font-extrabold",
                  active ? "bg-lilac text-ink" : "bg-canvas text-ink-muted"
                )}
              >
                {cat}
              </button>
            );
          })}
        </div>

        <div className="pt-2.5 border-t border-ink/15 flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
          <div className="flex items-center gap-2 flex-wrap">
            <label htmlFor="po-batch-ready" className="text-xs font-bold text-ink-muted">
              Jadwal Ready Open PO:
            </label>
            <input
              id="po-batch-ready"
              type="datetime-local"
              value={readyAtInput}
              onChange={(e) => setReadyAtInput(e.target.value)}
              className="h-10 px-2.5 tactile-input text-xs font-bold"
            />
            <button
              type="button"
              disabled={isPending}
              onClick={() =>
                handleSavePoReadyAt(
                  readyAtInput ? new Date(readyAtInput).toISOString() : null
                )
              }
              className="min-h-10 px-3 tactile-btn bg-mint text-ink font-extrabold text-xs"
            >
              Simpan Jadwal
            </button>
            {publicPoReadyAt && (
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleSavePoReadyAt(null)}
                className="min-h-10 px-2.5 rounded-xl border-2 border-ink bg-canvas text-ink-muted font-bold text-xs"
              >
                Hapus
              </button>
            )}
          </div>
          {publicPoReadyAt && (
            <span className="text-xs font-extrabold text-ink bg-peach/70 border border-ink px-2.5 py-1 rounded-full">
              Ready: {formatDayDateTimeId(publicPoReadyAt)} WIB
            </span>
          )}
        </div>
      </section>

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

      {/* Status Tabs */}
      <div className="flex gap-1.5 overflow-x-auto pb-1">
        {(
          [
            ["ALL", "Semua"],
            ["WAITING", "Menunggu"],
            ["BAKING", "Dibuat"],
            ["READY", "Siap"],
            ["COMPLETED", "Selesai"],
          ] as Array<[StatusFilter, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setStatusTab(key)}
            className={cn(
              "min-h-10 px-3.5 rounded-full border-2 border-ink text-xs font-extrabold whitespace-nowrap",
              statusTab === key
                ? "bg-lilac shadow-[2px_2px_0px_#1F1B18]"
                : "bg-surface text-ink-muted"
            )}
          >
            {label} ({countByStatus(key)})
          </button>
        ))}
      </div>

      {/* Summary Banner */}
      <section className="tactile-card-raised bg-ink text-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-5 sm:gap-8">
          <div>
            <p className="text-xs text-white/75 font-semibold">PO Ditampilkan</p>
            <p className="text-xl font-extrabold tabular-nums">
              {filteredOrders.length} Pesanan
            </p>
          </div>
          <div className="h-9 w-px bg-white/25" />
          <div>
            <p className="text-xs text-white/75 font-semibold">Total Nilai</p>
            <p className="text-xl font-extrabold tabular-nums">
              {formatRupiah(activeTotalValue)}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          {(statusTab === "WAITING" || statusTab === "BAKING" || statusTab === "READY") &&
            filteredOrders.length > 0 && (
              <button
                type="button"
                disabled={isPending}
                onClick={handleBulkNextStatus}
                className="min-h-11 px-4 rounded-xl border-2 border-white bg-mint text-ink font-extrabold text-xs sm:text-sm"
              >
                {statusTab === "WAITING"
                  ? `Buat Semua (${filteredOrders.length})`
                  : statusTab === "BAKING"
                    ? `Siapkan Semua (${filteredOrders.length})`
                    : `Selesaikan Semua (${filteredOrders.length})`}
              </button>
            )}
          <button
            type="button"
            onClick={() => setShowNeeds(true)}
            className="min-h-11 px-4 rounded-xl border-2 border-white bg-lilac text-ink font-extrabold text-sm flex items-center gap-2"
          >
            <ClipboardList className="w-4 h-4" aria-hidden={true} />
            <span>Bahan &amp; Packing</span>
          </button>
        </div>
      </section>

      {/* Total Pesanan per Varian */}
      {variantTotals.length > 0 && (
        <section className="tactile-card p-4 space-y-2.5">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-extrabold text-ink flex items-center gap-1.5">
              <Cookie className="w-4 h-4" aria-hidden={true} />
              <span>Total Pesanan per Varian</span>
            </h2>
            <span className="text-xs font-bold text-ink-muted tabular-nums">
              Total {variantTotals.reduce((s, v) => s + v.totalQty, 0)} pcs
            </span>
          </div>
          <div className="flex flex-wrap gap-2">
            {variantTotals.map((v) => (
              <div
                key={v.productId ?? v.productName}
                className="px-3 py-1.5 rounded-xl border-2 border-ink bg-canvas text-xs font-extrabold flex items-center gap-2 tabular-nums"
              >
                <span>{v.productName}</span>
                <span className="px-2 py-0.5 rounded-full bg-lilac border border-ink">
                  {v.totalQty} pcs
                </span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Search + Schedule Filter */}
      <div className="space-y-2.5">
        <label htmlFor="po-search" className="sr-only">
          Cari pemesan, No. PO, atau menu
        </label>
        <input
          id="po-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari pemesan / No. PO / menu..."
          className="w-full h-11 px-4 tactile-input text-sm"
        />

        <div className="flex gap-1.5 overflow-x-auto pb-1">
          {(
            [
              ["ALL", "Semua Jadwal"],
              ["TODAY", "Hari Ini"],
              ["TOMORROW", "Besok"],
              ["WEEK", "Minggu Ini"],
            ] as Array<[DateFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setDateFilter(key)}
              className={cn(
                "min-h-9 px-3 rounded-full border-2 border-ink text-xs font-bold whitespace-nowrap",
                dateFilter === key ? "bg-peach text-ink" : "bg-surface text-ink-muted"
              )}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* PO Cards */}
      {filteredOrders.length === 0 ? (
        <div className="tactile-card p-8 text-center space-y-2">
          <p className="font-bold text-ink">Belum ada Pre-Order pada filter ini.</p>
          <p className="text-sm text-ink-muted">
            Bagikan link Open PO ke pelanggan atau tekan <strong>Tambah PO Baru</strong> untuk input manual.
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const items = itemsByTx.get(order.id) ?? [];
            const customer = customers.find((c) => c.id === order.customer_id);
            const isPaid = order.payment_status === "PAID";
            const statusLabel: Record<TransactionRow["production_status"], string> = {
              WAITING: "Menunggu",
              BAKING: "Dibuat (Baking)",
              READY: "Siap Diambil",
              COMPLETED: "Selesai",
              ARCHIVED: "Arsip",
            };
            const nextActionLabel: Partial<Record<TransactionRow["production_status"], string>> = {
              WAITING: "Mulai Buat (Baking)",
              BAKING: "Tandai Siap Diambil",
              READY: "Tandai Selesai",
            };

            return (
              <article key={order.id} className="tactile-card p-4 space-y-3">
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <h3 className="font-extrabold text-base text-ink">
                      {order.customer_name_snapshot || "Pelanggan"}
                    </h3>
                    <div className="flex items-center gap-2 flex-wrap text-xs text-ink-muted mt-0.5">
                      <span className="font-mono font-semibold">{order.invoice_code}</span>
                      {customer?.phone && (
                        <span className="inline-flex items-center gap-1 font-semibold text-ink">
                          <Phone className="w-3 h-3" aria-hidden={true} />
                          {customer.phone}
                        </span>
                      )}
                      {order.pickup_at && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-muted border border-ink/25 font-semibold text-ink">
                          <Clock className="w-3 h-3" aria-hidden={true} />
                          {formatDateTimeId(order.pickup_at)}
                        </span>
                      )}
                    </div>
                    {order.delivery_address_snapshot && (
                      <p className="text-xs text-ink-muted flex items-start gap-1 mt-1">
                        <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden={true} />
                        <span>{order.delivery_address_snapshot}</span>
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="px-2.5 py-1 rounded-full border border-ink bg-[#FEF3C7] text-[#92400E] text-xs font-extrabold">
                      {statusLabel[order.production_status]}
                    </span>
                    <button
                      type="button"
                      onClick={() => openEditModal(order)}
                      aria-label={`Edit PO ${order.invoice_code}`}
                      className="w-10 h-10 rounded-xl border-2 border-ink bg-canvas flex items-center justify-center"
                    >
                      <Pencil className="w-4 h-4" aria-hidden={true} />
                    </button>
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleDeletePo(order)}
                      aria-label={`Hapus PO ${order.invoice_code}`}
                      className="w-10 h-10 rounded-xl border-2 border-ink bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden={true} />
                    </button>
                  </div>
                </div>

                <p className="text-sm font-semibold text-ink">
                  {items
                    .map((i) => `${i.qty}x ${i.product_name_snapshot}`)
                    .join(" • ")}
                </p>

                {order.packaging_snapshot && order.packaging_snapshot.length > 0 && (
                  <p className="text-xs text-ink-muted flex items-center gap-1.5">
                    <Package className="w-3.5 h-3.5 shrink-0" aria-hidden={true} />
                    <span>
                      Packing:{" "}
                      {order.packaging_snapshot
                        .map((p) => `${p.qty}x ${p.name}`)
                        .join(", ")}
                    </span>
                  </p>
                )}

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2">
                    <p className="text-lg font-extrabold text-ink tabular-nums">
                      {formatRupiah(order.total_amount)}
                    </p>
                    <span
                      className={cn(
                        "px-2.5 py-0.5 rounded-full border border-ink text-xs font-extrabold",
                        isPaid
                          ? "bg-[#DCFCE7] text-[#166534]"
                          : "bg-[#FEE2E2] text-[#991B1B]"
                      )}
                    >
                      {isPaid ? `Lunas (${order.payment_method})` : "Belum Bayar"}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5 flex-wrap">
                    <button
                      type="button"
                      onClick={() => handleSendWhatsApp(order)}
                      className="min-h-10 px-3 rounded-xl border-2 border-ink bg-[#DCFCE7] text-[#166534] font-bold text-xs inline-flex items-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5" aria-hidden={true} />
                      <span>WA PO</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setReceiptOrder({ transaction: order, items })}
                      className="min-h-10 px-3 rounded-xl border-2 border-ink bg-canvas text-ink font-bold text-xs inline-flex items-center gap-1.5"
                    >
                      <Receipt className="w-3.5 h-3.5" aria-hidden={true} />
                      <span>Struk PNG</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                  {nextActionLabel[order.production_status] && (
                    <button
                      type="button"
                      disabled={isPending}
                      onClick={() => handleNextStatus(order)}
                      className="min-h-11 px-4 tactile-btn bg-canvas text-ink font-extrabold text-sm"
                    >
                      {nextActionLabel[order.production_status]}
                    </button>
                  )}

                  {!isPaid && (
                    <div className="flex gap-2">
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleMarkPaid(order, "CASH")}
                        className="flex-1 min-h-11 px-3 tactile-btn bg-mint text-ink font-extrabold text-xs flex items-center justify-center gap-1"
                      >
                        <Banknote className="w-4 h-4" aria-hidden={true} />
                        <span>Lunas Cash</span>
                      </button>
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => setQrisOrder(order)}
                        className="flex-1 min-h-11 px-3 tactile-btn bg-lilac text-ink font-extrabold text-xs flex items-center justify-center gap-1"
                      >
                        <QrCode className="w-4 h-4" aria-hidden={true} />
                        <span>Bayar QRIS</span>
                      </button>
                    </div>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Modal Rekap Kebutuhan Bahan & Packing */}
      {showNeeds && (
        <div
          className="fixed inset-0 z-50 bg-ink/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Rekap Kebutuhan Bahan dan Packing PO"
          onClick={() => setShowNeeds(false)}
          onKeyDown={(e) => {
            if (e.key === "Escape") setShowNeeds(false);
          }}
        >
          <div
            className="w-full max-w-lg bg-canvas border-2 border-ink rounded-t-3xl sm:rounded-3xl max-h-[88vh] flex flex-col overflow-hidden"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="bg-surface px-5 py-4 border-b-2 border-ink flex items-center justify-between">
              <h2 className="font-extrabold text-base text-ink">
                Rekap Bahan &amp; Packing ({filteredOrders.length} PO)
              </h2>
              <button
                type="button"
                onClick={() => setShowNeeds(false)}
                aria-label="Tutup rekap bahan"
                className="w-11 h-11 rounded-xl border-2 border-ink bg-muted flex items-center justify-center"
              >
                <X className="w-5 h-5" aria-hidden={true} />
              </button>
            </div>

            <div className="p-5 space-y-5 overflow-y-auto">
              <div className="space-y-2">
                <h3 className="font-extrabold text-sm text-ink">1. Total Bahan Baku Adonan</h3>
                {ingredientNeeds.length === 0 ? (
                  <p className="text-xs text-ink-muted">
                    Belum ada bahan yang terhitung (pastikan produk sudah memiliki resep).
                  </p>
                ) : (
                  <div className="tactile-card divide-y divide-ink/15">
                    {ingredientNeeds.map((ing) => (
                      <div
                        key={ing.ingredientId}
                        className="px-4 py-2.5 flex items-center justify-between text-sm"
                      >
                        <span className="font-bold text-ink">{ing.name}</span>
                        <span className="font-extrabold tabular-nums">
                          {formatNumberId(ing.totalQuantity)} {ing.baseUnit}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="space-y-2">
                <h3 className="font-extrabold text-sm text-ink">
                  2. Total Kebutuhan Packing ({formatRupiah(packagingNeeds.totalPackagingCost)})
                </h3>
                {packagingNeeds.items.length === 0 ? (
                  <p className="text-xs text-ink-muted">Tidak ada item packing aktif.</p>
                ) : (
                  <div className="tactile-card divide-y divide-ink/15">
                    {packagingNeeds.items.map((pack) => (
                      <div
                        key={pack.packagingItemId}
                        className="px-4 py-2.5 flex items-center justify-between text-sm"
                      >
                        <span className="font-bold text-ink">{pack.name}</span>
                        <span className="font-extrabold tabular-nums">
                          {pack.qty} pcs ({formatRupiah(pack.subtotal)})
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* Modal Tambah / Edit PO */}
      {showFormModal && (
        <div
          className="fixed inset-0 z-50 bg-ink/50 flex items-end sm:items-center justify-center p-0 sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label={editingOrderId ? "Edit Pre-Order" : "Tambah Pre-Order Baru"}
          onKeyDown={(e) => {
            if (e.key === "Escape") setShowFormModal(false);
          }}
        >
          <form
            onSubmit={handleSubmitPoForm}
            className="w-full max-w-lg bg-canvas border-2 border-ink rounded-t-3xl sm:rounded-3xl max-h-[92vh] flex flex-col overflow-hidden"
          >
            <div className="bg-surface px-5 py-4 border-b-2 border-ink flex items-center justify-between">
              <h2 className="font-extrabold text-base text-ink">
                {editingOrderId ? "Edit Pre-Order" : "Tambah Pre-Order Baru"}
              </h2>
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                aria-label="Tutup form PO"
                className="w-11 h-11 rounded-xl border-2 border-ink bg-muted flex items-center justify-center"
              >
                <X className="w-5 h-5" aria-hidden={true} />
              </button>
            </div>

            <div className="p-5 space-y-4 overflow-y-auto flex-1">
              <div className="space-y-1.5">
                <label htmlFor="po-cust" className="block text-xs font-bold">
                  Nama Pemesan (pilih dari kontak atau ketik baru)
                </label>
                <input
                  id="po-cust"
                  required
                  list="po-customer-list"
                  value={poCustomer}
                  onChange={(e) => handleCustomerSelect(e.target.value)}
                  placeholder="Contoh: mama / astried / kay"
                  className="w-full h-11 px-3 tactile-input text-sm font-semibold"
                />
                <datalist id="po-customer-list">
                  {customers.map((c) => (
                    <option key={c.id} value={c.name} />
                  ))}
                </datalist>
                {customers.length > 0 && !editingOrderId && (
                  <div className="flex gap-1.5 flex-wrap pt-1">
                    {customers.slice(0, 6).map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => handleCustomerSelect(c.name)}
                        className="px-2.5 min-h-8 rounded-full border border-ink bg-surface text-xs font-bold hover:bg-lilac/40"
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label htmlFor="po-phone" className="block text-xs font-bold mb-1">
                    No. Telepon / WhatsApp
                  </label>
                  <input
                    id="po-phone"
                    value={poPhone}
                    onChange={(e) => setPoPhone(e.target.value)}
                    placeholder="0812..."
                    className="w-full h-11 px-3 tactile-input text-sm"
                  />
                </div>
                <div>
                  <label htmlFor="po-pickup" className="block text-xs font-bold mb-1">
                    Jadwal Pengambilan
                  </label>
                  <input
                    id="po-pickup"
                    type="datetime-local"
                    value={poPickupAt}
                    onChange={(e) => setPoPickupAt(e.target.value)}
                    className="w-full h-11 px-3 tactile-input text-sm"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="po-address" className="block text-xs font-bold mb-1">
                  Alamat (Opsional)
                </label>
                <input
                  id="po-address"
                  value={poAddress}
                  onChange={(e) => setPoAddress(e.target.value)}
                  placeholder="Alamat antar jika ada"
                  className="w-full h-11 px-3 tactile-input text-sm"
                />
              </div>

              {(() => {
                const modalProducts =
                  publicPoCategories.length === 0
                    ? products
                    : products.filter(
                        (p) =>
                          publicPoCategories.includes(p.category || "Cookies") ||
                          (poCart[p.id] ?? 0) > 0
                      );

                return (
                  <div className="space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-xs font-bold">
                        {publicPoCategories.length > 0
                          ? `Pilih Produk (Open PO: ${publicPoCategories.join(", ")})`
                          : "Pilih Produk"}
                      </p>
                    </div>
                    {modalProducts.length === 0 ? (
                      <p className="text-xs text-[#991B1B] font-semibold">
                        {publicPoCategories.length > 0
                          ? `Belum ada produk di kategori ${publicPoCategories.join(", ")}. Tambahkan dulu di halaman Resep.`
                          : "Tambahkan produk dulu di halaman Resep."}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {modalProducts.map((p) => {
                          const q = poCart[p.id] ?? 0;
                          return (
                            <div
                              key={p.id}
                              className="tactile-card p-3 flex items-center justify-between gap-2"
                            >
                              <div>
                                <p className="font-bold text-sm text-ink">{p.name}</p>
                                <p className="text-xs text-ink-muted tabular-nums">
                                  {formatRupiah(p.selling_price)}
                                </p>
                              </div>
                              <div className="flex items-center gap-1.5">
                                <button
                                  type="button"
                                  aria-label={`Kurangi ${p.name}`}
                                  onClick={() =>
                                    setPoCart((prev) => ({
                                      ...prev,
                                      [p.id]: Math.max(0, (prev[p.id] ?? 0) - 1),
                                    }))
                                  }
                                  className="w-10 h-10 rounded-xl border-2 border-ink bg-canvas flex items-center justify-center"
                                >
                                  <Minus className="w-4 h-4" aria-hidden={true} />
                                </button>
                                <span className="w-7 text-center font-extrabold text-sm tabular-nums">
                                  {q}
                                </span>
                                <button
                                  type="button"
                                  aria-label={`Tambah ${p.name}`}
                                  onClick={() =>
                                    setPoCart((prev) => ({
                                      ...prev,
                                      [p.id]: (prev[p.id] ?? 0) + 1,
                                    }))
                                  }
                                  className="w-10 h-10 rounded-xl border-2 border-ink bg-lilac flex items-center justify-center"
                                >
                                  <Plus className="w-4 h-4" aria-hidden={true} />
                                </button>
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })()}

              {!editingOrderId && (
                <div className="space-y-1.5">
                  <span className="block text-xs font-bold">Status Pembayaran Awal</span>
                  <div className="grid grid-cols-3 gap-2">
                    {(
                      [
                        ["UNPAID", "Belum Bayar"],
                        ["CASH", "Lunas Cash"],
                        ["QRIS", "Lunas QRIS"],
                      ] as const
                    ).map(([val, lbl]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => setPoPaidNow(val)}
                        className={cn(
                          "min-h-11 rounded-xl border-2 border-ink text-xs font-extrabold",
                          poPaidNow === val ? "bg-lilac" : "bg-surface"
                        )}
                      >
                        {lbl}
                      </button>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div className="bg-surface px-5 py-3.5 border-t-2 border-ink flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowFormModal(false)}
                className="min-h-11 px-4 rounded-xl border-2 border-ink bg-canvas font-bold text-sm"
              >
                Batal
              </button>
              <button
                type="submit"
                disabled={isPending}
                className="min-h-11 px-6 tactile-btn bg-mint text-ink font-extrabold text-sm"
              >
                {isPending
                  ? "Menyimpan..."
                  : editingOrderId
                    ? "Simpan Perubahan"
                    : "Simpan PO"}
              </button>
            </div>
          </form>
        </div>
      )}

      {qrisOrder && (
        <QrisModal
          store={store}
          amount={qrisOrder.total_amount}
          loading={isPending}
          onConfirmPaid={() => handleMarkPaid(qrisOrder, "QRIS")}
          onClose={() => setQrisOrder(null)}
        />
      )}

      {receiptOrder && (
        <ReceiptModal
          store={store}
          transaction={receiptOrder.transaction}
          items={receiptOrder.items}
          onClose={() => setReceiptOrder(null)}
        />
      )}
    </div>
  );
}
