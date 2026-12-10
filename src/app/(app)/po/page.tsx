import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";
import { PoClient } from "@/components/po/PoClient";
import {
  calculatePackagingUnitCost,
  type PackagingRuleInput,
} from "@/lib/domain/packaging";
import type {
  CustomerRow,
  PackagingItemRow,
  PackagingRuleRow,
  ProductRow,
  TransactionItemRow,
  TransactionRow,
} from "@/lib/supabase/types";

export default async function PoPage() {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const [
    ordersRes,
    productsRes,
    customersRes,
    packItemsRes,
    packRulesRes,
  ] = await Promise.all([
    supabase
      .from("transactions")
      .select("*, transaction_items(*)")
      .eq("store_id", store.id)
      .eq("order_type", "PREORDER")
      .order("pickup_at", { ascending: true, nullsFirst: false })
      .order("created_at", { ascending: false }),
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
      .order("last_order_at", { ascending: false, nullsFirst: false }),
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

  const rawOrders = (ordersRes.data ?? []) as Array<
    TransactionRow & { transaction_items?: TransactionItemRow[] }
  >;
  const orders: TransactionRow[] = [];
  const orderItems: TransactionItemRow[] = [];
  for (const row of rawOrders) {
    const { transaction_items, ...order } = row;
    orders.push(order);
    if (transaction_items && transaction_items.length > 0) {
      orderItems.push(...transaction_items);
    }
  }

  const products = (productsRes.data ?? []) as ProductRow[];
  const packItemMap = new Map(
    ((packItemsRes.data ?? []) as PackagingItemRow[]).map((p) => [p.id, p])
  );
  const packagingRules: PackagingRuleInput[] = ((packRulesRes.data ?? []) as PackagingRuleRow[]).flatMap(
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
    <PoClient
      store={store}
      orders={orders}
      orderItems={orderItems}
      products={products}
      customers={(customersRes.data ?? []) as CustomerRow[]}
      packagingRules={packagingRules}
    />
  );
}
