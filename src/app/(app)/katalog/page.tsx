import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";
import { KatalogClient } from "@/components/catalog/KatalogClient";
import type { ProductRow } from "@/lib/supabase/types";

export default async function KatalogPage() {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { data } = await supabase
    .from("products")
    .select("*")
    .eq("store_id", store.id)
    .eq("is_active", true)
    .order("category")
    .order("name");

  return (
    <KatalogClient
      store={store}
      products={(data ?? []) as ProductRow[]}
    />
  );
}
