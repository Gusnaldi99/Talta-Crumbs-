"use client";

export default function AppError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <div
      role="alert"
      className="tactile-card-raised bg-[#FEE2E2] p-6 max-w-lg mx-auto my-8 space-y-3"
    >
      <h2 className="text-lg font-extrabold text-[#991B1B]">
        Terjadi kendala saat memuat halaman
      </h2>
      <p className="text-sm text-[#991B1B]">
        {error.message || "Gagal mengambil data dari server. Periksa koneksi internet kamu."}
      </p>
      <button
        type="button"
        onClick={reset}
        className="min-h-11 px-5 tactile-btn bg-surface text-ink font-extrabold text-sm"
      >
        Coba Lagi
      </button>
    </div>
  );
}
