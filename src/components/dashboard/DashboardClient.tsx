"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { Download, Receipt, Ban, ShoppingBag, ClipboardList } from "lucide-react";
import type {
  OperationalCostRow,
  StoreRow,
  TransactionItemRow,
  TransactionRow,
} from "@/lib/supabase/types";
import { voidOrderAction } from "@/actions/orders";
import { ReceiptModal } from "@/components/pos/ReceiptCard";
import {
  formatDateShortId,
  formatDateTimeId,
  formatRupiah,
  getJakartaMonthStart,
} from "@/lib/format";
import { cn } from "@/lib/utils";

interface Props {
  store: StoreRow;
  range: RangeFilter;
  transactions: TransactionRow[];
  transactionItems: TransactionItemRow[];
  operationalCosts: OperationalCostRow[];
}

export type RangeFilter = "TODAY" | "WEEK" | "MONTH" | "ALL";

export function DashboardClient({
  store,
  range,
  transactions,
  transactionItems,
  operationalCosts,
}: Props) {
  const router = useRouter();
  const [isPending, startTransition] = useTransition();
  const [visibleCount, setVisibleCount] = useState(20);
  const [receiptData, setReceiptData] = useState<{
    transaction: TransactionRow;
    items: TransactionItemRow[];
  } | null>(null);
  const [msg, setMsg] = useState<string | null>(null);

  const scopedTxs = transactions;
  const paidTxs = scopedTxs.filter((t) => t.payment_status === "PAID");

  const totalOmzet = paidTxs.reduce((s, t) => s + t.total_amount, 0);
  const totalHpp = paidTxs.reduce((s, t) => s + t.total_hpp, 0);
  const totalPacking = paidTxs.reduce((s, t) => s + t.total_packaging_cost, 0);
  const labaKotor = totalOmzet - totalHpp - totalPacking;

  const currentMonthStr = getJakartaMonthStart();
  const scopedOpCost =
    range === "ALL"
      ? operationalCosts.reduce((s, c) => s + c.amount, 0)
      : operationalCosts
          .filter((c) => c.period_month === currentMonthStr)
          .reduce((s, c) => s + c.amount, 0);

  const labaBersih = labaKotor - scopedOpCost;

  // Payment method split
  const cashTotal = paidTxs
    .filter((t) => t.payment_method === "CASH")
    .reduce((s, t) => s + t.total_amount, 0);
  const qrisTotal = paidTxs
    .filter((t) => t.payment_method === "QRIS")
    .reduce((s, t) => s + t.total_amount, 0);

  // Daily chart data
  const byDay = new Map<string, { label: string; omzet: number; laba: number }>();
  for (const tx of paidTxs) {
    const label = formatDateShortId(tx.created_at);
    const cur = byDay.get(label) ?? { label, omzet: 0, laba: 0 };
    cur.omzet += tx.total_amount;
    cur.laba += tx.total_amount - tx.total_hpp - tx.total_packaging_cost;
    byDay.set(label, cur);
  }
  const chartData = Array.from(byDay.values()).reverse().slice(-10);

  // Product ranking
  const paidIds = new Set(paidTxs.map((t) => t.id));
  const itemsByTx = new Map<string, TransactionItemRow[]>();
  const productStats = new Map<
    string,
    { name: string; qty: number; revenue: number; grossProfit: number }
  >();

  for (const item of transactionItems) {
    const arr = itemsByTx.get(item.transaction_id) ?? [];
    arr.push(item);
    itemsByTx.set(item.transaction_id, arr);

    if (!paidIds.has(item.transaction_id)) continue;
    const key = item.product_id ?? item.product_name_snapshot;
    const cur = productStats.get(key) ?? {
      name: item.product_name_snapshot,
      qty: 0,
      revenue: 0,
      grossProfit: 0,
    };
    cur.qty += item.qty;
    cur.revenue += item.unit_price_snapshot * item.qty;
    cur.grossProfit += (item.unit_price_snapshot - item.unit_hpp_snapshot) * item.qty;
    productStats.set(key, cur);
  }

  const topProducts = Array.from(productStats.values())
    .sort((a, b) => b.qty - a.qty)
    .slice(0, 6);

  function handleExportCsv() {
    const header = [
      "No_Order",
      "Tanggal",
      "Tipe",
      "Pelanggan",
      "Metode",
      "Status",
      "Omzet",
      "HPP_Adonan",
      "Biaya_Packing",
      "Laba_Kotor",
    ];
    const rows = scopedTxs.map((t) => [
      t.invoice_code,
      formatDateTimeId(t.created_at),
      t.order_type,
      t.customer_name_snapshot ?? "-",
      t.payment_method,
      t.payment_status,
      t.total_amount,
      t.total_hpp,
      t.total_packaging_cost,
      t.total_amount - t.total_hpp - t.total_packaging_cost,
    ]);
    const csv = [header, ...rows]
      .map((r) => r.map((v) => `"${String(v).replace(/"/g, '""')}"`).join(","))
      .join("\n");

    const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Laporan-Talta-Crumbs-${range.toLowerCase()}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleVoid(tx: TransactionRow) {
    const reason = prompt(`Alasan membatalkan (Void) transaksi ${tx.invoice_code}:`);
    if (!reason) return;
    startTransition(async () => {
      const res = await voidOrderAction(tx.id, reason);
      if (res.error) setMsg(res.error);
      else setMsg(`Transaksi ${tx.invoice_code} berhasil di-void.`);
    });
  }

  return (
    <div className="space-y-5">
      {/* Header + Quick Shortcuts */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">{store.name}</h1>
          <p className="text-sm text-ink-muted">
            Ringkasan omzet, HPP adonan, biaya packing, dan laba bersih.
          </p>
        </div>

        <div className="flex gap-2 flex-wrap">
          <Link
            href="/kasir"
            className="min-h-11 px-4 tactile-btn bg-lilac text-ink font-extrabold text-sm inline-flex items-center gap-2"
          >
            <ShoppingBag className="w-4 h-4" aria-hidden={true} />
            <span>Catat Penjualan</span>
          </Link>
          <Link
            href="/po"
            className="min-h-11 px-4 tactile-btn bg-surface text-ink font-extrabold text-sm inline-flex items-center gap-2"
          >
            <ClipboardList className="w-4 h-4" aria-hidden={true} />
            <span>Pre-Order</span>
          </Link>
        </div>
      </div>

      {msg && (
        <div
          role="status"
          className="p-3.5 rounded-xl border-2 border-ink bg-[#DCFCE7] text-[#166534] text-sm font-bold"
        >
          {msg}
        </div>
      )}

      {/* Filter Bar + CSV */}
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <div className="flex gap-1.5 overflow-x-auto">
          {(
            [
              ["TODAY", "Hari Ini"],
              ["WEEK", "7 Hari"],
              ["MONTH", "Bulan Ini"],
              ["ALL", "Semua"],
            ] as Array<[RangeFilter, string]>
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => {
                setVisibleCount(20);
                router.push(key === "MONTH" ? "/" : `/?range=${key}`);
              }}
              className={cn(
                "min-h-10 px-3.5 rounded-full border-2 border-ink text-xs font-extrabold",
                range === key
                  ? "bg-ink text-white"
                  : "bg-surface text-ink-muted"
              )}
            >
              {label}
            </button>
          ))}
        </div>

        <button
          type="button"
          onClick={handleExportCsv}
          className="min-h-10 px-3.5 tactile-btn bg-canvas text-ink font-bold text-xs inline-flex items-center gap-1.5"
        >
          <Download className="w-4 h-4" aria-hidden={true} />
          <span>Export CSV</span>
        </button>
      </div>

      {/* 3 Tactile Metric Blocks (inspired by user reference) */}
      <section className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="tactile-card-raised bg-mint p-4">
          <p className="text-xs font-extrabold text-ink">Total Omzet (Lunas)</p>
          <p className="text-2xl font-extrabold text-ink tabular-nums mt-1">
            {formatRupiah(totalOmzet)}
          </p>
          <p className="text-xs font-semibold text-ink/80 mt-1 tabular-nums">
            {paidTxs.length} transaksi lunas
          </p>
        </div>

        <div className="tactile-card-raised bg-coral p-4">
          <p className="text-xs font-extrabold text-ink">Modal (HPP + Packing)</p>
          <p className="text-2xl font-extrabold text-ink tabular-nums mt-1">
            {formatRupiah(totalHpp + totalPacking)}
          </p>
          <p className="text-xs font-semibold text-ink/80 mt-1 tabular-nums">
            Adonan {formatRupiah(totalHpp)} + Packing {formatRupiah(totalPacking)}
          </p>
        </div>

        <div className="tactile-card-raised bg-peach p-4">
          <p className="text-xs font-extrabold text-ink">Laba Bersih</p>
          <p className="text-2xl font-extrabold text-ink tabular-nums mt-1">
            {formatRupiah(labaBersih)}
          </p>
          <p className="text-xs font-semibold text-ink/80 mt-1 tabular-nums">
            Laba Kotor {formatRupiah(labaKotor)} - Biaya {formatRupiah(scopedOpCost)}
          </p>
        </div>
      </section>

      {/* Chart + Payment Ratio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        <section className="lg:col-span-8 tactile-card p-4 space-y-3">
          <h2 className="font-extrabold text-sm text-ink">Tren Omzet vs Laba Kotor</h2>
          {chartData.length === 0 ? (
            <p className="text-sm text-ink-muted py-10 text-center">
              Belum ada transaksi lunas pada rentang waktu ini.
            </p>
          ) : (
            <div className="w-full h-56">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#D6CFC2" />
                  <XAxis dataKey="label" tick={{ fontSize: 11, fill: "#57504A" }} />
                  <YAxis tick={{ fontSize: 11, fill: "#57504A" }} />
                  <Tooltip
                    formatter={(value: number) => formatRupiah(value)}
                    contentStyle={{
                      borderRadius: "12px",
                      border: "2px solid #1F1B18",
                      fontSize: "12px",
                    }}
                  />
                  <Bar dataKey="omzet" name="Omzet" fill="#E3B8FF" stroke="#1F1B18" strokeWidth={1.5} radius={[6, 6, 0, 0]} />
                  <Bar dataKey="laba" name="Laba Kotor" fill="#5CE08B" stroke="#1F1B18" strokeWidth={1.5} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </section>

        <section className="lg:col-span-4 tactile-card p-4 space-y-4">
          <div>
            <h2 className="font-extrabold text-sm text-ink mb-2">Metode Pembayaran</h2>
            <div className="space-y-2 text-xs tabular-nums">
              <div className="p-3 rounded-xl bg-canvas border border-ink/25 flex justify-between">
                <span className="font-bold">Tunai (Cash)</span>
                <span className="font-extrabold">{formatRupiah(cashTotal)}</span>
              </div>
              <div className="p-3 rounded-xl bg-canvas border border-ink/25 flex justify-between">
                <span className="font-bold">QRIS</span>
                <span className="font-extrabold">{formatRupiah(qrisTotal)}</span>
              </div>
            </div>
          </div>

          <div>
            <h2 className="font-extrabold text-sm text-ink mb-2">Cookies Terlaris</h2>
            {topProducts.length === 0 ? (
              <p className="text-xs text-ink-muted">Belum ada data penjualan.</p>
            ) : (
              <div className="space-y-1.5 text-xs tabular-nums">
                {topProducts.map((p) => (
                  <div
                    key={p.name}
                    className="flex items-center justify-between gap-2 py-1 border-b border-muted last:border-0"
                  >
                    <span className="font-bold text-ink truncate">
                      {p.name} ({p.qty} pcs)
                    </span>
                    <span className="font-extrabold text-[#166534] shrink-0">
                      +{formatRupiah(p.grossProfit)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>

      {/* Recent Transactions */}
      <section className="tactile-card p-4 space-y-3">
        <h2 className="font-extrabold text-base text-ink">Riwayat Transaksi Terbaru</h2>
        {scopedTxs.length === 0 ? (
          <p className="text-sm text-ink-muted py-4 text-center">
            Belum ada transaksi pada periode ini.
          </p>
        ) : (
          <div className="space-y-2.5">
            {scopedTxs.slice(0, visibleCount).map((tx) => {
              const items = itemsByTx.get(tx.id) ?? [];
              const isVoided = tx.payment_status === "VOIDED";

              return (
                <div
                  key={tx.id}
                  className={cn(
                    "p-3.5 rounded-xl border-2 border-ink flex flex-col sm:flex-row sm:items-center justify-between gap-3",
                    isVoided ? "bg-muted opacity-75" : "bg-canvas"
                  )}
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono text-xs font-extrabold">
                        {tx.invoice_code}
                      </span>
                      <span className="text-xs font-bold px-2 py-0.5 rounded-full border border-ink bg-surface">
                        {tx.order_type}
                      </span>
                      <span
                        className={cn(
                          "text-xs font-extrabold px-2 py-0.5 rounded-full border border-ink",
                          tx.payment_status === "PAID"
                            ? "bg-[#DCFCE7] text-[#166534]"
                            : tx.payment_status === "VOIDED"
                              ? "bg-[#FEE2E2] text-[#991B1B]"
                              : "bg-[#FEF3C7] text-[#92400E]"
                        )}
                      >
                        {tx.payment_status === "PAID"
                          ? `Lunas (${tx.payment_method})`
                          : tx.payment_status === "VOIDED"
                            ? "Void"
                            : "Belum Bayar"}
                      </span>
                    </div>
                    <p className="text-xs text-ink-muted mt-1">
                      {tx.customer_name_snapshot ? `${tx.customer_name_snapshot} • ` : ""}
                      {formatDateTimeId(tx.created_at)}
                    </p>
                    {isVoided && tx.void_reason && (
                      <p className="text-xs text-[#991B1B] font-semibold mt-0.5">
                        Alasan void: {tx.void_reason}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 flex-wrap">
                    <p className="font-extrabold text-sm text-ink tabular-nums mr-1">
                      {formatRupiah(tx.total_amount)}
                    </p>
                    <button
                      type="button"
                      onClick={() => setReceiptData({ transaction: tx, items })}
                      className="min-h-10 px-3 rounded-xl border-2 border-ink bg-surface text-xs font-bold inline-flex items-center gap-1"
                    >
                      <Receipt className="w-3.5 h-3.5" aria-hidden={true} />
                      <span>Struk</span>
                    </button>
                    {!isVoided && (
                      <button
                        type="button"
                        disabled={isPending}
                        onClick={() => handleVoid(tx)}
                        className="min-h-10 px-3 rounded-xl border-2 border-ink bg-[#FEE2E2] text-[#991B1B] text-xs font-bold inline-flex items-center gap-1"
                      >
                        <Ban className="w-3.5 h-3.5" aria-hidden={true} />
                        <span>Void</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
            {scopedTxs.length > visibleCount && (
              <div className="pt-2 text-center">
                <button
                  type="button"
                  onClick={() => setVisibleCount((prev) => prev + 20)}
                  className="min-h-11 px-5 tactile-btn bg-surface text-ink font-bold text-xs"
                >
                  Tampilkan Lebih Banyak ({scopedTxs.length - visibleCount} tersisa)
                </button>
              </div>
            )}
          </div>
        )}
      </section>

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
