"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { Search } from "lucide-react";

export default function LacakPoLookupPage() {
  const router = useRouter();
  const [code, setCode] = useState("");
  const [error, setError] = useState<string | null>(null);

  function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    const cleaned = code.trim().toUpperCase();
    if (!cleaned) {
      setError("Masukkan nomor pesanan terlebih dahulu (contoh: PO-261209-A1B2C3).");
      return;
    }
    setError(null);
    router.push(`/lacak/${encodeURIComponent(cleaned)}`);
  }

  return (
    <main className="min-h-screen bg-canvas flex items-center justify-center p-4">
      <section className="w-full max-w-md tactile-card-raised p-6 sm:p-7 space-y-5">
        <div className="text-center space-y-1.5">
          <p className="inline-block px-3 py-1 rounded-full bg-lilac border-2 border-ink text-xs font-extrabold">
            Lacak Pre-Order
          </p>
          <h1 className="text-2xl font-extrabold text-ink">Cek Progres Pesanan</h1>
          <p className="text-sm text-ink-muted">
            Masukkan nomor pesanan PO kamu untuk melihat status produksi terbaru.
          </p>
        </div>

        {error && (
          <div
            role="alert"
            className="p-3 rounded-xl border-2 border-ink bg-[#FEE2E2] text-[#991B1B] text-xs font-bold"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="po-code" className="block text-xs font-bold text-ink mb-1.5">
              Nomor Pesanan
            </label>
            <input
              id="po-code"
              type="text"
              required
              autoComplete="off"
              value={code}
              onChange={(e) => setCode(e.target.value)}
              placeholder="Contoh: PO-261209-A1B2C3"
              className="w-full h-12 px-3.5 tactile-input font-mono text-sm font-bold uppercase"
            />
          </div>

          <button
            type="submit"
            className="w-full min-h-12 tactile-btn bg-mint text-ink font-extrabold text-sm inline-flex items-center justify-center gap-2"
          >
            <Search className="w-4 h-4" aria-hidden={true} />
            <span>Cek Progres PO</span>
          </button>
        </form>
      </section>
    </main>
  );
}
