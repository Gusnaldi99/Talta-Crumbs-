import type { Metadata } from "next";
import { createClient, isSupabaseConfigured } from "@/lib/supabase/server";
import { PublicOpenPoClient } from "@/components/po/PublicOpenPoClient";

export const dynamic = "force-dynamic";

export const metadata: Metadata = {
  title: "Form Open Pre-Order | Talta Crumbs",
  description: "Pesan produk fresh baked Talta Crumbs langsung dari link Open PO.",
};

interface PublicCatalogResponse {
  store: {
    id: string;
    name: string;
    subtitle: string;
    public_po_enabled: boolean;
    public_po_categories?: string[];
    public_po_ready_at?: string | null;
  };
  products: Array<{
    id: string;
    name: string;
    category?: string;
    image_url: string | null;
    selling_price: number;
  }>;
}

export default async function PublicOpenPoPage({
  params,
}: {
  params: Promise<{ storeId: string }>;
}) {
  const { storeId } = await params;

  if (!isSupabaseConfigured()) {
    return (
      <main className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <div className="max-w-md w-full tactile-card-raised p-6 text-center space-y-2">
          <h1 className="text-xl font-extrabold text-ink">Form Open PO Belum Siap</h1>
          <p className="text-sm text-ink-muted">
            Koneksi database belum dikonfigurasi oleh pemilik toko.
          </p>
        </div>
      </main>
    );
  }

  const uuidRegex =
    /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
  if (!uuidRegex.test(storeId)) {
    return (
      <main className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <div className="max-w-md w-full tactile-card-raised p-6 text-center space-y-2">
          <h1 className="text-xl font-extrabold text-ink">Link Open PO Tidak Valid</h1>
          <p className="text-sm text-ink-muted">
            Pastikan kamu membuka link pemesanan yang benar dari pemilik toko.
          </p>
        </div>
      </main>
    );
  }

  const supabase = await createClient();
  const { data, error } = await supabase.rpc("get_public_po_catalog", {
    p_store_id: storeId,
  });

  if (error || !data) {
    return (
      <main className="min-h-screen bg-canvas flex items-center justify-center p-4">
        <div className="max-w-md w-full tactile-card-raised p-6 text-center space-y-2">
          <h1 className="text-xl font-extrabold text-ink">Toko Tidak Ditemukan</h1>
          <p className="text-sm text-ink-muted">
            Link Open PO ini tidak ditemukan atau belum aktif.
          </p>
        </div>
      </main>
    );
  }

  const catalog = data as PublicCatalogResponse;

  return (
    <PublicOpenPoClient store={catalog.store} products={catalog.products} />
  );
}
