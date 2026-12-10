import type { Metadata } from "next";
import Link from "next/link";
import {
  CheckCircle2,
  Clock,
  Flame,
  PackageCheck,
  RefreshCw,
  Search,
  XCircle,
} from "lucide-react";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { PublicQrisCard } from "@/components/po/PublicQrisCard";
import { PublicPoAutoRefresh } from "@/components/po/PublicPoAutoRefresh";
import { formatDateTimeId, formatDayDateTimeId, formatRupiah } from "@/lib/format";
import { cn } from "@/lib/utils";

export const dynamic = "force-dynamic";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ invoiceCode: string }>;
}): Promise<Metadata> {
  const { invoiceCode } = await params;
  const code = decodeURIComponent(invoiceCode).trim().toUpperCase();
  return {
    title: `Progres & Pembayaran ${code} | Talta Crumbs`,
    description:
      "Cek progres produksi Pre-Order dan lakukan pembayaran QRIS pesanan kamu di Talta Crumbs.",
  };
}

interface PublicPoStatus {
  invoice_code: string;
  store_name: string;
  store_subtitle: string;
  customer_name: string;
  production_status: "WAITING" | "BAKING" | "READY" | "COMPLETED" | "ARCHIVED";
  payment_status: "UNPAID" | "PENDING" | "PAID" | "CANCELLED" | "VOIDED";
  pickup_at: string | null;
  total_amount: number;
  created_at: string;
  qris_static_payload?: string | null;
  qris_static_image_url?: string | null;
  items: Array<{
    product_name: string;
    qty: number;
    subtotal: number;
  }>;
}

const STEPS = [
  {
    key: "WAITING",
    title: "Pesanan Masuk",
    desc: "Pesanan kamu sudah tercatat dan masuk antrean produksi.",
    Icon: Clock,
  },
  {
    key: "BAKING",
    title: "Sedang Dibuat",
    desc: "Pesanan kamu sedang disiapkan dan dipanggang fresh.",
    Icon: Flame,
  },
  {
    key: "READY",
    title: "Siap Diambil / Diantar",
    desc: "Pesanan sudah matang, dikemas, dan siap diterima.",
    Icon: PackageCheck,
  },
  {
    key: "COMPLETED",
    title: "Selesai",
    desc: "Pesanan sudah diterima. Terima kasih sudah memesan!",
    Icon: CheckCircle2,
  },
] as const;

function getStepIndex(status: PublicPoStatus["production_status"]): number {
  if (status === "WAITING") return 0;
  if (status === "BAKING") return 1;
  if (status === "READY") return 2;
  return 3;
}

export default async function PublicPoTrackingPage({
  params,
}: {
  params: Promise<{ invoiceCode: string }>;
}) {
  const { invoiceCode } = await params;
  const decodedCode = decodeURIComponent(invoiceCode).trim().toUpperCase();

  if (!isSupabaseConfigured()) {
    return (
      <main className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <section className="max-w-md w-full tactile-card-raised p-6 text-center space-y-2">
          <h1 className="text-xl font-extrabold text-ink">Layanan Belum Siap</h1>
          <p className="text-sm text-ink-muted">
            Koneksi database belum dikonfigurasi oleh pemilik toko.
          </p>
        </section>
      </main>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_po_status", {
    p_invoice_code: decodedCode,
  });

  if (error || !data) {
    return (
      <main className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <section className="max-w-md w-full tactile-card-raised p-6 text-center space-y-4">
          <h1 className="text-xl font-extrabold text-ink">Pesanan Tidak Ditemukan</h1>
          <p className="text-sm text-ink-muted">
            Nomor pesanan <code className="font-mono font-bold text-ink">{decodedCode}</code> tidak ditemukan. Pastikan kode yang kamu masukkan sudah benar.
          </p>
          <Link
            href="/lacak"
            className="inline-flex items-center justify-center gap-2 min-h-11 px-5 tactile-btn bg-lilac text-ink font-extrabold text-sm"
          >
            <Search className="w-4 h-4" aria-hidden={true} />
            <span>Coba Nomor Lain</span>
          </Link>
        </section>
      </main>
    );
  }

  const po = data as PublicPoStatus;
  const isCancelled = po.payment_status === "VOIDED" || po.payment_status === "CANCELLED";
  const activeStep = getStepIndex(po.production_status);
  const shouldAutoRefresh =
    !isCancelled && (po.payment_status !== "PAID" || po.production_status !== "COMPLETED");

  return (
    <main className="min-h-screen bg-canvas py-6 px-4">
      <PublicPoAutoRefresh active={shouldAutoRefresh} />
      <div className="max-w-lg mx-auto space-y-5">
        <header className="tactile-card-raised bg-lilac p-5 text-center space-y-1">
          <p className="text-xs font-extrabold uppercase tracking-wide text-ink/80">
            Progres Pre-Order
          </p>
          <h1 className="text-2xl font-extrabold text-ink">{po.store_name}</h1>
          <p className="font-mono text-sm font-extrabold text-ink">{po.invoice_code}</p>
        </header>

        {/* Status Pembayaran & Ringkasan Pemesan */}
        <section className="tactile-card p-5 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <div>
              <p className="text-xs font-bold text-ink-muted">Pemesan</p>
              <p className="text-base font-extrabold text-ink">{po.customer_name}</p>
            </div>
            <span
              className={cn(
                "px-3 py-1 rounded-full border-2 border-ink text-xs font-extrabold",
                po.payment_status === "PAID"
                  ? "bg-[#DCFCE7] text-[#166534]"
                  : isCancelled
                    ? "bg-[#FEE2E2] text-[#991B1B]"
                    : "bg-[#FEF3C7] text-[#92400E]"
              )}
            >
              {po.payment_status === "PAID"
                ? "Lunas"
                : isCancelled
                  ? "Dibatalkan"
                  : "Belum Bayar"}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-2 border-t border-ink/15 text-xs">
            <div>
              <span className="text-ink-muted">Tanggal Pesan: </span>
              <span className="font-bold text-ink">{formatDateTimeId(po.created_at)} WIB</span>
            </div>
            <div>
              <span className="text-ink-muted">Jadwal Ready: </span>
              <span className="font-bold text-ink">
                {po.pickup_at ? `${formatDayDateTimeId(po.pickup_at)} WIB` : "Menyusul info toko"}
              </span>
            </div>
          </div>
        </section>

        {/* QRIS Auto-Nominal untuk PO yang belum bayar */}
        {!isCancelled && po.payment_status !== "PAID" && (
          <PublicQrisCard
            storeName={po.store_name}
            invoiceCode={po.invoice_code}
            amount={po.total_amount}
            qrisStaticPayload={po.qris_static_payload}
            qrisStaticImageUrl={po.qris_static_image_url}
          />
        )}

        {/* Timeline Progres */}
        <section className="tactile-card p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-base font-extrabold text-ink">Status Produksi</h2>
            <a
              href={`/lacak/${encodeURIComponent(po.invoice_code)}`}
              className="min-h-9 px-3 rounded-xl border-2 border-ink bg-canvas text-xs font-bold inline-flex items-center gap-1.5"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden={true} />
              <span>Muat Ulang</span>
            </a>
          </div>

          {isCancelled ? (
            <div className="p-4 rounded-2xl border-2 border-ink bg-[#FEE2E2] text-[#991B1B] flex items-start gap-3">
              <XCircle className="w-5 h-5 shrink-0 mt-0.5" aria-hidden={true} />
              <div className="text-sm">
                <p className="font-extrabold">Pesanan Dibatalkan</p>
                <p className="text-xs mt-0.5">
                  Pesanan PO ini telah dibatalkan. Hubungi pemilik toko jika ada pertanyaan.
                </p>
              </div>
            </div>
          ) : (
            <ol className="space-y-3">
              {STEPS.map((step, idx) => {
                const done = idx < activeStep;
                const current = idx === activeStep;
                const Icon = step.Icon;

                return (
                  <li
                    key={step.key}
                    className={cn(
                      "p-3.5 rounded-2xl border-2 flex items-start gap-3",
                      current
                        ? "border-ink bg-mint/45 shadow-[2px_2px_0px_#1F1B18]"
                        : done
                          ? "border-ink bg-surface"
                          : "border-ink/25 bg-canvas/70 opacity-65"
                    )}
                  >
                    <div
                      className={cn(
                        "w-9 h-9 rounded-xl border-2 border-ink flex items-center justify-center shrink-0",
                        current ? "bg-mint" : done ? "bg-lilac" : "bg-muted"
                      )}
                    >
                      <Icon className="w-4 h-4 text-ink" aria-hidden={true} />
                    </div>
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <p className="text-sm font-extrabold text-ink">{step.title}</p>
                        {current && (
                          <span className="px-2 py-0.5 rounded-full bg-ink text-white text-[10px] font-extrabold">
                            Sekarang
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-ink-muted mt-0.5">{step.desc}</p>
                    </div>
                  </li>
                );
              })}
            </ol>
          )}
        </section>

        {/* Rincian Pesanan */}
        <section className="tactile-card p-5 space-y-3">
          <h2 className="text-base font-extrabold text-ink">Rincian Pesanan</h2>
          <div className="space-y-2 text-sm">
            {po.items.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between gap-2">
                <span className="font-semibold text-ink">
                  {item.qty}x {item.product_name}
                </span>
                <span className="font-bold tabular-nums text-ink">
                  {formatRupiah(item.subtotal)}
                </span>
              </div>
            ))}
          </div>
          <div className="pt-3 border-t-2 border-dashed border-ink/25 flex items-center justify-between text-base font-extrabold text-ink">
            <span>Total</span>
            <span className="tabular-nums">{formatRupiah(po.total_amount)}</span>
          </div>
        </section>

        <div className="text-center pb-4">
          <Link
            href="/lacak"
            className="inline-flex items-center justify-center gap-1.5 min-h-11 px-4 rounded-xl border-2 border-ink bg-surface text-xs font-bold text-ink"
          >
            <Search className="w-3.5 h-3.5" aria-hidden={true} />
            <span>Cek Nomor Pesanan Lain</span>
          </Link>
        </div>
      </div>
    </main>
  );
}
