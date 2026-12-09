"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/client";

export default function LoginPage() {
  const router = useRouter();
  const configured = isSupabaseConfigured();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);

    if (!configured) {
      setError(
        "Supabase belum dihubungkan. Salin .env.example ke .env.local lalu isi NEXT_PUBLIC_SUPABASE_URL dan NEXT_PUBLIC_SUPABASE_ANON_KEY."
      );
      return;
    }

    setLoading(true);
    try {
      const supabase = createClient();
      const { error: signInError } = await supabase.auth.signInWithPassword({
        email: email.trim(),
        password,
      });

      if (signInError) {
        setError("Email atau kata sandi salah. Silakan periksa kembali.");
        return;
      }

      router.push("/");
      router.refresh();
    } catch {
      setError("Gagal terhubung ke server. Coba beberapa saat lagi.");
    } finally {
      setLoading(false);
    }
  }

  return (
    <main className="min-h-screen flex items-center justify-center p-4 bg-canvas">
      <section className="w-full max-w-md tactile-card-raised p-6 sm:p-8">
        <div className="mb-6 text-center">
          <div className="inline-flex items-center justify-center px-3 py-1 rounded-full bg-lilac border-2 border-ink text-xs font-bold mb-3">
            Bakery POS &amp; HPP
          </div>
          <h1 className="text-2xl font-extrabold tracking-tight text-ink">
            Talta Crumbs
          </h1>
          <p className="text-sm text-ink-muted mt-1">
            Masuk dengan akun pemilik toko untuk mulai mencatat pesanan.
          </p>
        </div>

        {!configured && (
          <div
            role="alert"
            className="mb-5 p-3.5 rounded-xl border-2 border-ink bg-[#FEF3C7] text-[#92400E] text-sm"
          >
            <p className="font-bold">Supabase belum dikonfigurasi</p>
            <p className="mt-1">
              Isi <code className="font-mono text-xs">.env.local</code> dengan URL dan Anon Key
              Supabase (lihat <code className="font-mono text-xs">docs/DEPLOYMENT.md</code>).
            </p>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="mb-5 p-3.5 rounded-xl border-2 border-ink bg-[#FEE2E2] text-[#991B1B] text-sm font-medium"
          >
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label htmlFor="email" className="block text-sm font-bold text-ink mb-1.5">
              Email
            </label>
            <input
              id="email"
              type="email"
              required
              autoComplete="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="owner@taltacrumbs.com"
              className="w-full h-12 px-3.5 tactile-input text-sm text-ink placeholder:text-ink-muted/70"
            />
          </div>

          <div>
            <label htmlFor="password" className="block text-sm font-bold text-ink mb-1.5">
              Kata Sandi
            </label>
            <input
              id="password"
              type="password"
              required
              autoComplete="current-password"
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Masukkan kata sandi"
              className="w-full h-12 px-3.5 tactile-input text-sm text-ink placeholder:text-ink-muted/70"
            />
          </div>

          <button
            type="submit"
            disabled={loading}
            className="w-full h-12 tactile-btn bg-lilac text-ink font-extrabold text-sm mt-2"
          >
            {loading ? "Sedang masuk..." : "Masuk ke Talta Crumbs"}
          </button>
        </form>
      </section>
    </main>
  );
}
