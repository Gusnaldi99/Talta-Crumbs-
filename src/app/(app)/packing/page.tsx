import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";
import { PackingClient } from "@/components/packaging/PackingClient";
import type { PackagingItemRow, PackagingRuleRow } from "@/lib/supabase/types";

export default async function PackingPage() {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const [packRes, rulesRes] = await Promise.all([
    supabase
      .from("packaging_items")
      .select("*")
      .eq("store_id", store.id)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("packaging_rules")
      .select("*")
      .eq("store_id", store.id)
      .order("category")
      .order("min_qty"),
  ]);

  return (
    <PackingClient
      packagingItems={(packRes.data ?? []) as PackagingItemRow[]}
      packagingRules={(rulesRes.data ?? []) as PackagingRuleRow[]}
    />
  );
}
