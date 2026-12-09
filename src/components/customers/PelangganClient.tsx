"use client";

import { useState, useTransition } from "react";
import { Plus, Trash2, Phone, User } from "lucide-react";
import type { CustomerRow } from "@/lib/supabase/types";
import { saveCustomerAction, deleteCustomerAction } from "@/actions/customers";
import { formatDateShortId } from "@/lib/format";
import { cn } from "@/lib/utils";

export function PelangganClient({ customers }: { customers: CustomerRow[] }) {
  const [isPending, startTransition] = useTransition();
  const [search, setSearch] = useState("");
  const [showAdd, setShowAdd] = useState(false);
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [notes, setNotes] = useState("");
  const [msg, setMsg] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  const filtered = customers.filter(
    (c) =>
      c.name.toLowerCase().includes(search.toLowerCase()) ||
      (c.phone ?? "").includes(search)
  );

  function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    setMsg(null);
    startTransition(async () => {
      const res = await saveCustomerAction({ name, phone, notes });
      if (res.error) {
        setMsg({ type: "err", text: res.error });
        return;
      }
      setName("");
      setPhone("");
      setNotes("");
      setShowAdd(false);
      setMsg({ type: "ok", text: "Kontak pelanggan tersimpan untuk repeat order." });
    });
  }

  function handleDelete(c: CustomerRow) {
    if (!confirm(`Hapus kontak "${c.name}"? Riwayat transaksi lama tetap tersimpan.`)) return;
    startTransition(async () => {
      const res = await deleteCustomerAction(c.id);
      if (res.error) setMsg({ type: "err", text: res.error });
    });
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-extrabold text-ink">Kontak Pelanggan</h1>
          <p className="text-sm text-ink-muted">
            Nama pelanggan otomatis tersimpan agar repeat order di Kasir &amp; PO cukup pilih tanpa ketik ulang.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowAdd((v) => !v)}
          className="min-h-11 px-4 tactile-btn bg-lilac text-ink font-extrabold text-sm flex items-center justify-center gap-2 shrink-0"
        >
          <Plus className="w-4 h-4" aria-hidden={true} />
          <span>{showAdd ? "Tutup" : "Tambah Kontak"}</span>
        </button>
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

      {showAdd && (
        <form
          onSubmit={handleAdd}
          className="tactile-card-raised p-4 grid grid-cols-1 sm:grid-cols-3 gap-3"
        >
          <div>
            <label htmlFor="cust-name" className="block text-xs font-bold mb-1">
              Nama Pelanggan
            </label>
            <input
              id="cust-name"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Contoh: Talitha"
              className="w-full h-11 px-3 tactile-input text-sm"
            />
          </div>
          <div>
            <label htmlFor="cust-phone" className="block text-xs font-bold mb-1">
              Nomor WhatsApp (Opsional)
            </label>
            <input
              id="cust-phone"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="0812..."
              className="w-full h-11 px-3 tactile-input text-sm"
            />
          </div>
          <div>
            <label htmlFor="cust-notes" className="block text-xs font-bold mb-1">
              Catatan (Opsional)
            </label>
            <input
              id="cust-notes"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Suka S'mores"
              className="w-full h-11 px-3 tactile-input text-sm"
            />
          </div>
          <div className="sm:col-span-3 flex justify-end">
            <button
              type="submit"
              disabled={isPending}
              className="min-h-11 px-5 tactile-btn bg-mint text-ink font-extrabold text-sm"
            >
              Simpan Kontak
            </button>
          </div>
        </form>
      )}

      <div>
        <label htmlFor="cust-search" className="sr-only">
          Cari pelanggan
        </label>
        <input
          id="cust-search"
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Cari nama atau nomor WA..."
          className="w-full h-11 px-4 tactile-input text-sm"
        />
      </div>

      {filtered.length === 0 ? (
        <div className="tactile-card p-8 text-center space-y-2">
          <p className="font-bold text-ink">Belum ada kontak pelanggan.</p>
          <p className="text-sm text-ink-muted">
            Kontak akan otomatis tersimpan saat kamu memasukkan nama pemesan di Kasir atau Pre-Order.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {filtered.map((c) => (
            <div
              key={c.id}
              className="tactile-card p-4 flex items-center justify-between gap-3"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-11 h-11 rounded-xl border-2 border-ink bg-lilac flex items-center justify-center shrink-0">
                  <User className="w-5 h-5 text-ink" aria-hidden={true} />
                </div>
                <div className="min-w-0">
                  <p className="font-extrabold text-sm text-ink truncate">{c.name}</p>
                  {c.phone && (
                    <p className="text-xs text-ink-muted flex items-center gap-1">
                      <Phone className="w-3 h-3" aria-hidden={true} />
                      <span>{c.phone}</span>
                    </p>
                  )}
                  {c.last_order_at && (
                    <p className="text-[11px] text-ink-muted">
                      Terakhir pesan: {formatDateShortId(c.last_order_at)}
                    </p>
                  )}
                </div>
              </div>

              <button
                type="button"
                disabled={isPending}
                onClick={() => handleDelete(c)}
                aria-label={`Hapus ${c.name}`}
                className="w-11 h-11 rounded-xl border-2 border-ink bg-[#FEE2E2] text-[#991B1B] flex items-center justify-center shrink-0"
              >
                <Trash2 className="w-4 h-4" aria-hidden={true} />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
