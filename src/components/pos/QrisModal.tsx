"use client";

import { QRCodeSVG } from "qrcode.react";
import { CheckCircle2, X } from "lucide-react";
import type { StoreRow } from "@/lib/supabase/types";
import { generateDynamicQris } from "@/lib/domain/qris";
import { formatRupiah } from "@/lib/format";

interface Props {
  store: StoreRow;
  amount: number;
  loading: boolean;
  onConfirmPaid: () => void;
  onClose: () => void;
}

export function QrisModal({
  store,
  amount,
  loading,
  onConfirmPaid,
  onClose,
}: Props) {
  const dynamicPayload = store.qris_static_payload
    ? generateDynamicQris(store.qris_static_payload, amount)
    : null;

  return (
    <div
      className="fixed inset-0 z-50 bg-ink/50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-label="Pembayaran QRIS"
      onClick={onClose}
      onKeyDown={(e) => {
        if (e.key === "Escape") onClose();
      }}
    >
      <div
        className="w-full max-w-sm bg-surface border-2 border-ink rounded-3xl p-5 space-y-4 text-center"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between">
          <h2 className="font-extrabold text-base text-ink">Bayar dengan QRIS</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label="Tutup modal QRIS"
            className="w-11 h-11 rounded-xl border-2 border-ink bg-muted flex items-center justify-center"
          >
            <X className="w-5 h-5" aria-hidden={true} />
          </button>
        </div>

        <div className="p-3 rounded-2xl bg-canvas border-2 border-ink">
          <p className="text-xs font-bold text-ink-muted">Total Tagihan</p>
          <p className="text-3xl font-extrabold text-ink tabular-nums mt-0.5">
            {formatRupiah(amount)}
          </p>
        </div>

        <div className="flex flex-col items-center justify-center">
          {dynamicPayload ? (
            <>
              <div className="bg-white p-4 rounded-2xl border-2 border-ink">
                <QRCodeSVG value={dynamicPayload} size={210} level="M" />
              </div>
              <p className="text-xs font-bold text-[#166534] bg-[#DCFCE7] border border-ink px-3 py-1 rounded-full mt-3">
                Nominal otomatis terisi saat di-scan
              </p>
            </>
          ) : store.qris_static_image_url ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={store.qris_static_image_url}
                alt="QRIS Statis Toko"
                width={220}
                height={220}
                className="w-56 h-56 object-contain rounded-2xl border-2 border-ink bg-white p-2"
              />
              <p className="text-xs text-ink-muted mt-2">
                QRIS statis aktif. Minta pembeli memasukkan nominal {formatRupiah(amount)}.
              </p>
            </>
          ) : (
            <div className="p-4 rounded-2xl bg-[#FEF3C7] border-2 border-ink text-[#92400E] text-xs font-semibold">
              QRIS belum diatur. Upload foto QRIS statis di menu <strong>Pengaturan</strong> agar QR otomatis muncul di sini.
            </div>
          )}
        </div>

        <div className="space-y-2 pt-1">
          <button
            type="button"
            disabled={loading}
            onClick={onConfirmPaid}
            className="w-full min-h-13 px-4 tactile-btn bg-mint text-ink font-extrabold text-sm flex items-center justify-center gap-2"
          >
            <CheckCircle2 className="w-5 h-5" aria-hidden={true} />
            <span>{loading ? "Menyimpan..." : "Uang Sudah Masuk (Lunas)"}</span>
          </button>
          <button
            type="button"
            disabled={loading}
            onClick={onClose}
            className="w-full min-h-11 rounded-xl border-2 border-ink bg-canvas font-bold text-sm"
          >
            Batalkan
          </button>
        </div>
      </div>
    </div>
  );
}
