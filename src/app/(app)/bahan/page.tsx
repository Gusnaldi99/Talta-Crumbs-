import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";
import { BahanClient } from "@/components/ingredients/BahanClient";
import type {
  IngredientRow,
  PackagingItemRow,
  PackagingRuleRow,
} from "@/lib/supabase/types";

export default async function BahanPage() {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const [ingRes, packRes, rulesRes] = await Promise.all([
    supabase
      .from("ingredients")
      .select("*")
      .eq("store_id", store.id)
      .eq("is_active", true)
      .order("name"),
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
      .order("min_qty"),
  ]);

  return (
    <BahanClient
      ingredients={(ingRes.data ?? []) as IngredientRow[]}
      packagingItems={(packRes.data ?? []) as PackagingItemRow[]}
      packagingRules={(rulesRes.data ?? []) as PackagingRuleRow[]}
    />
  );
}
