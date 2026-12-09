import { isSupabaseConfigured } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";
import { AppShell } from "@/components/layout/AppShell";
import Link from "next/link";

export const dynamic = "force-dynamic";

export default async function AppLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  if (!isSupabaseConfigured()) {
    return (
      <main className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <div className="max-w-lg w-full tactile-card-raised p-6 space-y-4">
          <h1 className="text-xl font-extrabold text-ink">
            Hubungkan Supabase Terlebih Dahulu
          </h1>
          <p className="text-sm text-ink-muted">
            Aplikasi Talta Crumbs sudah siap jalan, tetapi variabel lingkungan Supabase belum diisi.
          </p>
          <ol className="list-decimal list-inside text-sm space-y-1.5 text-ink">
            <li>Salin <code className="font-mono bg-muted px-1.5 py-0.5 rounded">.env.example</code> menjadi <code className="font-mono bg-muted px-1.5 py-0.5 rounded">.env.local</code>.</li>
            <li>Isi <code className="font-mono bg-muted px-1.5 py-0.5 rounded">NEXT_PUBLIC_SUPABASE_URL</code> dan <code className="font-mono bg-muted px-1.5 py-0.5 rounded">NEXT_PUBLIC_SUPABASE_ANON_KEY</code>.</li>
            <li>Jalankan SQL di <code className="font-mono bg-muted px-1.5 py-0.5 rounded">supabase/migrations/0001_initial_schema.sql</code> pada Supabase SQL Editor.</li>
          </ol>
          <Link
            href="/login"
            className="inline-flex items-center justify-center h-11 px-4 tactile-btn bg-lilac text-ink font-bold text-sm"
          >
            Buka Halaman Login
          </Link>
        </div>
      </main>
    );
  }

  const { store } = await getAuthAndStore();
  return <AppShell storeName={store.name}>{children}</AppShell>;
}
