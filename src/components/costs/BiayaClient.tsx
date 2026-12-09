"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2, Copy, Repeat } from "lucide-react";
import type { OperationalCostRow } from "@/lib/supabase/types";
import {
  createOperationalCostAction,
  deleteOperationalCostAction,
  copyRecurringCostsAction,
} from "@/actions/operational-costs";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

function currentMonthIso(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-01`;
}

export function BiayaClient({ costs }: { costs: OperationalCostRow[] }) {
  const [isPending, startTransition] = useTransition();
  const [month, setMonth] = useState(currentMonthIso().slice(0, 7));
  const [title, setTitle] = useState("");
  const [category, setCategory] = useState("Listrik & Gas");
  const [amount, setAmount] = useState("");
  const [isRecurring, setIsRecurring] = useState(true);
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const periodMonth = `${month}-01`;
  const filtered = costs.filter((c) => c.period_month === periodMonth);
  const totalMonth = filtered.reduce((s, c) => s + c.amount, 0);

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    startTransition(async () => {
      const res = await createOperationalCostAction({
        title,
        category,
        amount: Number(amount || 0),
        period_month: periodMonth,
        is_recurring: isRecurring,
      });
      if (res.error) {
        setMsg({ type: "err", text: res.error });
        return;
      }
      setTitle("");
      setAmount("");
      setMsg({ type: "ok", text: "Biaya operasional berhasil dicatat." });
    });
  }

  function handleCopyRecurring() {
    setMsg(null);
    startTransition(async () => {
      const res = await copyRecurringCostsAction(periodMonth);
      if (res.error) {
        setMsg({ type: "err", text: res.error });
        return;
      }
      setMsg({
        type: "ok",
        text: `${res.count ?? 0} biaya berulang dari bulan lalu berhasil disalin.`,
      });
    });
  }

  function handleDelete(cost: OperationalCostRow) {
    if (!confirm(`Hapus biaya "${cost.title}"?`)) return;
    startTransition(async () => {
      const res = await deleteOperationalCostAction(cost.id);
      if (res.error) setMsg({ type: "err", text: res.error });
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Biaya Operasional</h1>
          <p className="text-sm text-ink-muted">
            Catat listrik, gas, ongkir bahan, dan pengeluaran rutin di luar HPP cookies.
          </p>
        </div>

        <div className="flex items-center gap-2 flex-wrap">
          <label htmlFor="cost-month" className="sr-only">
            Pilih bulan
          </label>
          <input
            id="cost-month"
            type="month"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            className="h-11 px-3 tactile-input text-sm font-bold"
          />
          <button
            type="button"
            disabled={isPending}
            onClick={handleCopyRecurring}
            className="min-h-11 px-3.5 tactile-btn bg-canvas text-ink font-bold text-xs flex items-center gap-1.5"
          >
            <Copy className="w-4 h-4" aria-hidden={true} />
            <span>Salin Rutin Bulan Lalu</span>
          </button>
        </div>
      </div>

      {msg && (
        <div
          role="status"
          className={cn(
            "p-3.5 rounded-xl border-2 border-ink text-sm font-bold",
            msg.type === "ok"
              ? "bg-[#DCFCE7] text-[#166534]"
              : "bg-[#FEE2E2] text-[#991B1B]"
          )}
        >
          {msg.text}
        </div>
      )}

      <div className="tactile-card-raised bg-coral p-4 flex items-center justify-between">
        <p className="font-extrabold text-sm text-ink">Total Biaya Bulan Ini</p>
        <p className="text-2xl font-extrabold text-ink tabular-nums">
          {formatRupiah(totalMonth)}
        </p>
      </div>

      <form
        onSubmit={handleAdd}
        className="tactile-card p-4 grid grid-cols-1 sm:grid-cols-4 gap-3 items-end"
      >
        <div className="sm:col-span-2">
          <label htmlFor="cost-title" className="block text-xs font-bold mb-1">
            Nama Pengeluaran
          </label>
          <input
            id="cost-title"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Contoh: Gas LPG / Token Listrik / Ongkir Bahan"
            className="w-full h-11 px-3 tactile-input text-sm"
          />
        </div>
        <div>
          <label htmlFor="cost-cat" className="block text-xs font-bold mb-1">
            Kategori
          </label>
          <input
            id="cost-cat"
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full h-11 px-3 tactile-input text-sm"
          />
        </div>
        <div>
          <label htmlFor="cost-amt" className="block text-xs font-bold mb-1">
            Nominal (Rp)
          </label>
          <input
            id="cost-amt"
            type="number"
            min={0}
            required
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="50000"
            className="w-full h-11 px-3 tactile-input text-sm font-bold tabular-nums"
          />
        </div>

        <div className="sm:col-span-3 flex items-center gap-2">
          <input
            id="cost-rec"
            type="checkbox"
            checked={isRecurring}
            onChange={(e) => setIsRecurring(e.target.checked)}
            className="w-5 h-5"
          />
          <label htmlFor="cost-rec" className="text-xs font-bold text-ink">
            Tandai sebagai biaya rutin bulanan (bisa disalin bulan depan)
          </label>
        </div>

        <button
          type="submit"
          disabled={isPending}
          className="min-h-11 px-4 tactile-btn bg-lilac text-ink font-extrabold text-sm flex items-center justify-center gap-1.5"
        >
          <Plus className="w-4 h-4" aria-hidden={true} />
          <span>Tambah Biaya</span>
        </button>
      </form>

      {filtered.length === 0 ? (
        <div className="tactile-card p-8 text-center space-y-1.5">
          <p className="font-bold text-ink">Belum ada biaya operasional di bulan ini.</p>
          <p className="text-sm text-ink-muted">
            Catat biaya baru di form atas atau salin biaya rutin dari bulan sebelumnya.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filtered.map((c) => (
            <div
              key={c.id}
              className="tactile-card p-4 flex items-center justify-between gap-3"
            >
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-extrabold text-sm text-ink">{c.title}</p>
                  <span className="px-2.5 py-0.5 rounded-full text-xs font-bold bg-muted border border-ink">
                    {c.category}
                  </span>
                  {c.is_recurring && (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-lilac/60 border border-ink">
                      <Repeat className="w-3 h-3" aria-hidden={true} />
                      Rutin
                    </span>
                  )}
                </div>
              </div>

              <div className="flex items-center gap-3">
                <p className="font-extrabold text-sm text-ink tabular-nums">
                  {formatRupiah(c.amount)}
                </p>
                <button
                  type="button"
                  disabled={isPending}
                  onClick={() => handleDelete(c)}
                  aria-label={`Hapus ${c.title}`}
                  className="w-11 h-11 rounded-xl border-2 border-ink bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center"
                >
                  <Trash2 className="w-4 h-4" aria-hidden={true} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
