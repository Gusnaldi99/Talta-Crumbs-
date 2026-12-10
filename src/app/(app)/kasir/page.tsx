import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";
import { KasirClient } from "@/components/pos/KasirClient";
import {
  calculatePackagingUnitCost,
  type PackagingRuleInput,
} from "@/lib/domain/packaging";
import type {
  CustomerRow,
  PackagingItemRow,
  PackagingRuleRow,
  ProductRow,
} from "@/lib/supabase/types";

export default async function KasirPage() {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const [prodRes, custRes, packItemRes, packRuleRes] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .eq("store_id", store.id)
      .eq("is_active", true)
      .order("name"),
    supabase
      .from("customers")
      .select("*")
      .eq("store_id", store.id)
      .order("last_order_at", { ascending: false, nullsFirst: false })
      .order("name"),
    supabase
      .from("packaging_items")
      .select("*")
      .eq("store_id", store.id)
      .eq("is_active", true),
    supabase
      .from("packaging_rules")
      .select("*")
      .eq("store_id", store.id)
      .eq("is_active", true),
  ]);

  const packItemMap = new Map(
    ((packItemRes.data ?? []) as PackagingItemRow[]).map((p) => [p.id, p])
  );

  const packagingRules: PackagingRuleInput[] = ((packRuleRes.data ?? []) as PackagingRuleRow[]).flatMap(
    (rule) => {
      const item = packItemMap.get(rule.packaging_item_id);
      if (!item) return [];
      return [
        {
          packagingItemId: item.id,
          name: item.name,
          category: rule.category || "Cookies",
          unitCost: calculatePackagingUnitCost(item.pack_price, item.units_per_pack),
          ruleType: rule.rule_type,
          minQty: rule.min_qty,
          maxQty: rule.max_qty,
          stepSize: rule.step_size,
          qtyUsed: rule.qty_used,
          isActive: rule.is_active,
        },
      ];
    }
  );

  return (
    <KasirClient
      store={store}
      products={(prodRes.data ?? []) as ProductRow[]}
      customers={(custRes.data ?? []) as CustomerRow[]}
      packagingRules={packagingRules}
    />
  );
}
