"use client";

import { useState, useTransition } from "react";
import jsQR from "jsqr";
import { QRCodeSVG } from "qrcode.react";
import { Upload, QrCode, CheckCircle2 } from "lucide-react";
import type { StoreRow } from "@/lib/supabase/types";
import { updateStoreSettings } from "@/actions/store";
import { createClient } from "@/lib/supabase/client";
import { generateDynamicQris, verifyQrisCrc } from "@/lib/domain/qris";
import { formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

export function SettingsClient({ store }: { store: StoreRow }) {
  const [isPending, startTransition] = useTransition();
  const [name, setName] = useState(store.name);
  const [subtitle, setSubtitle] = useState(store.subtitle);
  const [roundingStep, setRoundingStep] = useState<500 | 1000>(store.rounding_step);
  const [receiptFooter, setReceiptFooter] = useState(store.receipt_footer);
  const [qrisPayload, setQrisPayload] = useState(store.qris_static_payload ?? "");
  const [qrisImageUrl, setQrisImageUrl] = useState(store.qris_static_image_url ?? "");
  const [testAmount, setTestAmount] = useState("13000");
  const [scanStatus, setScanStatus] = useState<string | null>(null);
  const [message, setMessage] = useState<{ type: "ok" | "err"; text: string } | null>(null);

  async function handleQrisImageUpload(e: React.ChangeEvent<HTMLInputElement>) {
    const file = e.target.files?.[0];
    if (!file) return;
    setScanStatus(null);
    setMessage(null);

    if (file.size > 2 * 1024 * 1024) {
      setMessage({ type: "err", text: "Ukuran gambar maksimal 2 MB." });
      return;
    }

    // Decode QR payload locally in browser using Canvas + jsQR
    try {
      const bitmap = await createImageBitmap(file);
      const canvas = document.createElement("canvas");
      canvas.width = bitmap.width;
      canvas.height = bitmap.height;
      const ctx = canvas.getContext("2d");
      if (ctx) {
        ctx.drawImage(bitmap, 0, 0);
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imageData.data, imageData.width, imageData.height);
        if (decoded?.data && verifyQrisCrc(decoded.data)) {
          setQrisPayload(decoded.data);
          setScanStatus("Kode QRIS statis berhasil terbaca otomatis! Nominal akan terisi otomatis saat checkout.");
        } else {
          setScanStatus(
            "Gambar tersimpan sebagai fallback statis, tetapi kode QR belum terbaca otomatis. Pastikan foto QRIS tajam dan tidak terpotong."
          );
        }
      }
    } catch {
      setScanStatus("Gagal membaca gambar QR secara lokal. Kamu tetap bisa tempel string QRIS manual.");
    }

    // Also upload image to Supabase Storage as fallback
    try {
      const supabase = createClient();
      const ext = file.name.split(".").pop() || "png";
      const filePath = `${store.id}/qris/static-qris.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from("talta-assets")
        .upload(filePath, file, { upsert: true });

      if (!uploadError) {
        const { data } = supabase.storage.from("talta-assets").getPublicUrl(filePath);
        setQrisImageUrl(data.publicUrl);
      }
    } catch {
      // Non-fatal: payload string already works without image fallback
    }
  }

  function handleSave(e: React.FormEvent) {
    e.preventDefault();
    setMessage(null);
    startTransition(async () => {
      const res = await updateStoreSettings({
        name,
        subtitle,
        rounding_step: roundingStep,
        qris_mode: qrisPayload.trim() ? "EMVCO_STATIC" : "IMAGE_STATIC",
        qris_static_payload: qrisPayload.trim() || null,
        qris_static_image_url: qrisImageUrl || null,
        receipt_footer: receiptFooter,
      });

      if (res.error) {
        setMessage({ type: "err", text: res.error });
        return;
      }
      setMessage({ type: "ok", text: "Pengaturan toko & QRIS berhasil disimpan." });
    });
  }

  const previewDynamicQris = generateDynamicQris(qrisPayload, Number(testAmount || 0));

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-extrabold text-ink">Pengaturan Toko</h1>
        <p className="text-sm text-ink-muted">
          Atur identitas toko, tampilan struk belanja, dan QRIS Statis Auto-Nominal (tanpa Payment Gateway).
        </p>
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

      <form onSubmit={handleSave} className="space-y-5">
        <section className="tactile-card p-5 space-y-4">
          <h2 className="text-base font-extrabold text-ink">Identitas &amp; Struk Belanja</h2>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="store-name" className="block text-xs font-bold mb-1">
                Nama Toko
              </label>
              <input
                id="store-name"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                className="w-full h-11 px-3 tactile-input text-sm font-semibold"
              />
            </div>

            <div>
              <label htmlFor="store-sub" className="block text-xs font-bold mb-1">
                Subtitle Struk
              </label>
              <input
                id="store-sub"
                value={subtitle}
                onChange={(e) => setSubtitle(e.target.value)}
                placeholder="Bakery"
                className="w-full h-11 px-3 tactile-input text-sm"
              />
            </div>

            <div className="sm:col-span-2">
              <label htmlFor="store-footer" className="block text-xs font-bold mb-1">
                Catatan Bawah Struk (Footer)
              </label>
              <input
                id="store-footer"
                value={receiptFooter}
                onChange={(e) => setReceiptFooter(e.target.value)}
                className="w-full h-11 px-3 tactile-input text-sm font-mono"
              />
            </div>

            <div>
              <span className="block text-xs font-bold mb-1.5">
                Pembulatan Saran Harga Jual
              </span>
              <div className="flex gap-2">
                {([500, 1000] as const).map((step) => (
                  <button
                    key={step}
                    type="button"
                    onClick={() => setRoundingStep(step)}
                    className={cn(
                      "min-h-11 px-4 rounded-xl border-2 border-ink font-bold text-sm tabular-nums",
                      roundingStep === step
                        ? "bg-lilac shadow-[2px_2px_0px_#1F1B18]"
                        : "bg-canvas"
                    )}
                  >
                    {formatRupiah(step)}
                  </button>
                ))}
              </div>
            </div>
          </div>
        </section>

        <section className="tactile-card p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-extrabold text-ink flex items-center gap-2">
                <QrCode className="w-4 h-4" aria-hidden={true} />
                <span>QRIS Statis + Auto-Nominal (EMVCo)</span>
              </h2>
              <p className="text-xs text-ink-muted mt-0.5">
                Upload 1x foto QRIS GoPay Merchant / ShopeePay / Dana milikmu. Saat checkout, nominal belanja otomatis masuk ke QR tanpa biaya PG.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label
              htmlFor="qris-file"
              className="min-h-11 px-4 tactile-btn bg-lilac text-ink font-bold text-sm inline-flex items-center gap-2"
            >
              <Upload className="w-4 h-4" aria-hidden={true} />
              <span>Upload Gambar QRIS Statis</span>
            </label>
            <input
              id="qris-file"
              type="file"
              accept="image/png,image/jpeg,image/webp"
              onChange={handleQrisImageUpload}
              className="sr-only"
            />
          </div>

          {scanStatus && (
            <p className="text-xs font-semibold text-ink bg-muted border border-ink rounded-xl p-3">
              {scanStatus}
            </p>
          )}

          <div>
            <label htmlFor="qris-payload" className="block text-xs font-bold mb-1">
              String Payload QRIS Statis (Otomatis Terisi dari Upload atau Tempel Manual)
            </label>
            <textarea
              id="qris-payload"
              rows={3}
              value={qrisPayload}
              onChange={(e) => setQrisPayload(e.target.value)}
              placeholder="000201010211..."
              className="w-full p-3 tactile-input font-mono text-xs"
            />
          </div>

          {previewDynamicQris && (
            <div className="p-4 rounded-2xl bg-canvas border-2 border-ink flex flex-col sm:flex-row items-center gap-5">
              <div className="bg-white p-4 rounded-xl border-2 border-ink shrink-0">
                <QRCodeSVG value={previewDynamicQris} size={150} level="M" />
              </div>
              <div className="space-y-2 text-center sm:text-left">
                <p className="inline-flex items-center gap-1.5 text-xs font-bold text-[#166534] bg-[#DCFCE7] px-2.5 py-1 rounded-full border border-ink">
                  <CheckCircle2 className="w-3.5 h-3.5" aria-hidden={true} />
                  <span>QRIS Auto-Nominal Valid</span>
                </p>
                <p className="text-sm font-bold text-ink">
                  Coba scan QR di samping untuk memastikan nominal otomatis terisi:
                </p>
                <div className="flex items-center justify-center sm:justify-start gap-2">
                  <label htmlFor="test-amt" className="text-xs font-bold">
                    Nominal Tes (Rp):
                  </label>
                  <input
                    id="test-amt"
                    type="number"
                    min={100}
                    value={testAmount}
                    onChange={(e) => setTestAmount(e.target.value)}
                    className="w-28 h-10 px-2.5 tactile-input text-sm font-bold tabular-nums"
                  />
                </div>
              </div>
            </div>
          )}
        </section>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={isPending}
            className="min-h-12 px-6 tactile-btn bg-mint text-ink font-extrabold text-sm"
          >
            {isPending ? "Menyimpan..." : "Simpan Pengaturan"}
          </button>
        </div>
      </form>
    </div>
  );
}
