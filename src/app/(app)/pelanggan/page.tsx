import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";
import { PelangganClient } from "@/components/customers/PelangganClient";
import type { CustomerRow } from "@/lib/supabase/types";

export default async function PelangganPage() {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { data } = await supabase
    .from("customers")
    .select("*")
    .eq("store_id", store.id)
    .order("last_order_at", { ascending: false, nullsFirst: false })
    .order("name");

  return <PelangganClient customers={(data ?? []) as CustomerRow[]} />;
}
