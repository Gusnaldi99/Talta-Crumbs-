"use client";

import { useRef, useState } from "react";
import { toBlob } from "html-to-image";
import { QRCodeSVG } from "qrcode.react";
import { Download, QrCode } from "lucide-react";
import { generateDynamicQris } from "@/lib/domain/qris";
import { formatRupiah } from "@/lib/format";

interface Props {
  storeName: string;
  invoiceCode: string;
  amount: number;
  qrisStaticPayload?: string | null;
  qrisStaticImageUrl?: string | null;
}

export function PublicQrisCard({
  storeName,
  invoiceCode,
  amount,
  qrisStaticPayload,
  qrisStaticImageUrl,
}: Props) {
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const dynamicPayload = qrisStaticPayload
    ? generateDynamicQris(qrisStaticPayload, amount)
    : null;

  if (!dynamicPayload && !qrisStaticImageUrl) {
    return null;
  }

  async function handleDownloadQris() {
    if (!cardRef.current) return;
    setSaving(true);
    setStatusMsg(null);
    try {
      const blob = await toBlob(cardRef.current, {
        pixelRatio: 2,
        backgroundColor: "#FFFFFF",
        cacheBust: true,
      });
      if (!blob) {
        setStatusMsg("Gagal membuat gambar QRIS. Kamu bisa langsung screenshot layar ini.");
        return;
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `QRIS-${invoiceCode}.png`;
      a.click();
      URL.revokeObjectURL(url);
      setStatusMsg("Gambar QRIS tersimpan! Buka m-banking / e-wallet lalu pilih scan dari galeri.");
    } catch {
      setStatusMsg("Gagal menyimpan otomatis. Kamu bisa langsung screenshot QRIS di atas.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <section className="tactile-card p-5 space-y-4">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-extrabold text-ink flex items-center gap-2">
          <QrCode className="w-4 h-4" aria-hidden={true} />
          <span>Bayar via QRIS</span>
        </h2>
        <span className="px-2.5 py-0.5 rounded-full border border-ink bg-[#FEF3C7] text-[#92400E] text-[11px] font-extrabold tabular-nums">
          {formatRupiah(amount)}
        </span>
      </div>

      <div className="flex justify-center">
        <div
          ref={cardRef}
          className="w-full max-w-[300px] bg-white rounded-2xl border-2 border-ink p-4 text-center space-y-2.5"
        >
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wide text-ink">
              {storeName}
            </p>
            <p className="font-mono text-[11px] text-[#57504A]">{invoiceCode}</p>
          </div>

          <div className="flex justify-center">
            {dynamicPayload ? (
              <QRCodeSVG value={dynamicPayload} size={200} level="M" />
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={qrisStaticImageUrl ?? ""}
                alt={`QRIS ${storeName}`}
                width={200}
                height={200}
                className="w-52 h-52 object-contain"
              />
            )}
          </div>

          <div className="pt-1 border-t border-dashed border-ink/25">
            <p className="text-[11px] font-semibold text-[#57504A]">Total Pembayaran</p>
            <p className="text-xl font-extrabold text-ink tabular-nums">
              {formatRupiah(amount)}
            </p>
          </div>
        </div>
      </div>

      <p className="text-xs text-center text-ink-muted">
        {dynamicPayload
          ? "Nominal otomatis terisi saat di-scan. Simpan gambar lalu scan dari galeri di m-banking / e-wallet, kemudian kirim bukti bayar ke toko."
          : `Simpan gambar lalu scan dari galeri dan masukkan nominal ${formatRupiah(amount)}, kemudian kirim bukti bayar ke toko.`}
      </p>

      {statusMsg && (
        <p className="text-xs font-bold text-center text-[#166534]">{statusMsg}</p>
      )}

      <button
        type="button"
        disabled={saving}
        onClick={handleDownloadQris}
        className="w-full min-h-11 px-4 tactile-btn bg-mint text-ink font-extrabold text-sm inline-flex items-center justify-center gap-2"
      >
        <Download className="w-4 h-4" aria-hidden={true} />
        <span>{saving ? "Menyimpan QRIS..." : "Simpan Gambar QRIS"}</span>
      </button>
    </section>
  );
}
