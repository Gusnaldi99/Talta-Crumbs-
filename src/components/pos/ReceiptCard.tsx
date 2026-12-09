"use client";

import { useRef, useState } from "react";
import { toBlob } from "html-to-image";
import { Download, Share2, User, X } from "lucide-react";
import type {
  StoreRow,
  TransactionItemRow,
  TransactionRow,
} from "@/lib/supabase/types";
import { formatDateTimeId, formatRupiah } from "@/lib/format";

interface Props {
  store: StoreRow;
  transaction: TransactionRow;
  items: TransactionItemRow[];
  onClose: () => void;
}

export function ReceiptModal({ store, transaction, items, onClose }: Props) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [busy, setBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const methodLabel =
    transaction.payment_status === "PAID"
      ? transaction.payment_method
      : "BELUM BAYAR";

  async function generatePngBlob(): Promise<Blob | null> {
    if (!cardRef.current) return null;
    return toBlob(cardRef.current, {
      pixelRatio: 2,
      backgroundColor: "#FFFFFF",
      cacheBust: true,
    });
  }

  async function handleDownloadPng() {
    setBusy(true);
    setStatusMsg(null);
    try {
      const blob = await generatePngBlob();
      if (!blob) {
        setStatusMsg("Gagal membuat gambar struk.");
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Struk-${transaction.invoice_code}.png`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg("Gambar struk tersimpan!");
    } catch {
      setStatusMsg("Gagal mengekspor gambar struk.");
    } finally {
      setBusy(false);
    }
  }

  async function handleShare() {
    setBusy(true);
    setStatusMsg(null);
    try {
      const blob = await generatePngBlob();
      if (!blob) return;

      const file = new File([blob], `Struk-${transaction.invoice_code}.png`, {
        type: "image/png",
      });

      if (navigator.canShare && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Struk Belanja ${store.name}`,
          files: [file],
        });
        return;
      }

      // Fallback: download PNG + open WhatsApp text summary
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `Struk-${transaction.invoice_code}.png`;
      a.click();
      URL.revokeObjectURL(url);

      const lines = items
        .map(
          (i) =>
            `• ${i.qty}x ${i.product_name_snapshot} (${formatRupiah(
              i.unit_price_snapshot * i.qty
            )})`
        )
        .join("\n");
      const text = `Struk Belanja ${store.name}\nNo: ${transaction.invoice_code}\n${lines}\nTotal: ${formatRupiah(
        transaction.total_amount
      )} (${methodLabel})`;
      window.open(`https://wa.me/?text=${encodeURIComponent(text)}`, "_blank", "noopener,noreferrer");
      setStatusMsg("Gambar struk diunduh & WhatsApp dibuka.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-label="Struk Belanja Talta Crumbs"
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div
        className="w-full max-w-md bg-canvas border-2 border-ink rounded-3xl p-4 sm:p-5 space-y-4"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-extrabold text-base text-ink">
            Struk Belanja {store.name}
          </h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup struk"
            className="w-11 h-11 rounded-xl border-2 border-ink bg-surface flex items-center justify-center"
          >
            <X className="w-5 h-5" aria-hidden={true} />
          </button>
        </div>

        {/* Printable / Exportable Receipt Canvas */}
        <div className="flex justify-center">
          <div
            ref={cardRef}
            className="w-full max-w-[380px] bg-white rounded-[20px] p-6 font-mono text-ink"
            style={{ border: "2.5px dashed #F4A6C1" }}
          >
            <div className="text-center pb-4" style={{ borderBottom: "1.5px dashed #F4A6C1" }}>
              <p className="text-lg font-extrabold tracking-wide uppercase">
                ✦ {store.name} ✦
              </p>
              <p className="text-xs text-[#57504A] mt-0.5">{store.subtitle || "Bakery"}</p>
            </div>

            <div className="py-3 text-xs space-y-2" style={{ borderBottom: "1.5px dashed #F4A6C1" }}>
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold">{transaction.invoice_code}</span>
                <span className="text-[#57504A]">{formatDateTimeId(transaction.created_at)}</span>
              </div>
              {transaction.customer_name_snapshot && (
                <div className="flex items-center gap-1.5 font-semibold">
                  <User className="w-3.5 h-3.5 text-[#7E22CE]" aria-hidden={true} />
                  <span>Pelanggan: {transaction.customer_name_snapshot}</span>
                </div>
              )}
            </div>

            <div className="py-4 space-y-3" style={{ borderBottom: "1.5px dashed #F4A6C1" }}>
              {items.map((item) => (
                <div key={item.id} className="space-y-0.5">
                  <div className="flex items-baseline justify-between gap-2 text-sm font-bold">
                    <span>{item.product_name_snapshot}</span>
                    <span className="tabular-nums shrink-0">
                      {formatRupiah(item.unit_price_snapshot * item.qty)}
                    </span>
                  </div>
                  <p className="text-xs text-[#57504A] tabular-nums">
                    {item.qty}x @ {formatRupiah(item.unit_price_snapshot)}
                  </p>
                </div>
              ))}
            </div>

            <div className="py-4 space-y-2 text-sm" style={{ borderBottom: "1.5px dashed #F4A6C1" }}>
              <div className="flex justify-between text-[#57504A] text-xs">
                <span>Subtotal</span>
                <span className="tabular-nums">{formatRupiah(transaction.total_amount)}</span>
              </div>
              <div className="flex justify-between text-base font-extrabold">
                <span>TOTAL</span>
                <span className="tabular-nums">{formatRupiah(transaction.total_amount)}</span>
              </div>
              <div className="flex justify-between text-xs pt-1">
                <span className="text-[#57504A]">Metode:</span>
                <span className="font-extrabold uppercase">{methodLabel}</span>
              </div>
              {transaction.payment_method === "CASH" &&
                transaction.cash_received !== null &&
                transaction.change_amount !== null && (
                  <div className="flex justify-between text-xs text-[#57504A] tabular-nums">
                    <span>Tunai / Kembali:</span>
                    <span>
                      {formatRupiah(transaction.cash_received)} /{" "}
                      {formatRupiah(transaction.change_amount)}
                    </span>
                  </div>
                )}
            </div>

            <div className="pt-4 text-center space-y-1">
              <p className="text-xs font-medium text-[#57504A]">
                {store.receipt_footer || "(◕‿◕✿) Thank you for buying <3"}
              </p>
            </div>
          </div>
        </div>

        {statusMsg && (
          <p className="text-center text-xs font-bold text-[#166534]">{statusMsg}</p>
        )}

        <div className="grid grid-cols-2 gap-2.5">
          <button
            type="button"
            disabled={busy}
            onClick={handleDownloadPng}
            className="min-h-12 px-3 tactile-btn bg-lilac text-ink font-extrabold text-sm flex items-center justify-center gap-2"
          >
            <Download className="w-4 h-4" aria-hidden={true} />
            <span>Simpan PNG</span>
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={handleShare}
            className="min-h-12 px-3 tactile-btn bg-mint text-ink font-extrabold text-sm flex items-center justify-center gap-2"
          >
            <Share2 className="w-4 h-4" aria-hidden={true} />
            <span>Bagikan WA</span>
          </button>
        </div>
      </div>
    </div>
  );
}
