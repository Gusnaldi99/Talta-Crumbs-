import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";
import { PoClient } from "@/components/po/PoClient";
import {
  calculatePackagingUnitCost,
  type PackagingRuleInput,
} from "@/lib/domain/packaging";
import type { ProductRecipeMapEntry } from "@/lib/domain/preorder";
import type {
  CustomerRow,
  IngredientRow,
  PackagingItemRow,
  PackagingRuleRow,
  ProductRow,
  RecipeItemRow,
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
    recipesRes,
    ingredientsRes,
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
    supabase.from("recipe_items").select("*").eq("store_id", store.id),
    supabase.from("ingredients").select("*").eq("store_id", store.id),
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
  const recipes = (recipesRes.data ?? []) as RecipeItemRow[];
  const ingMap = new Map(
    ((ingredientsRes.data ?? []) as IngredientRow[]).map((i) => [i.id, i])
  );

  const recipesByProductId: Record<string, ProductRecipeMapEntry> = {};
  for (const prod of products) {
    recipesByProductId[prod.id] = {
      yieldPerBatch: prod.yield_per_batch,
      recipeItems: recipes
        .filter((r) => r.product_id === prod.id)
        .map((r) => {
          const ing = ingMap.get(r.ingredient_id);
          return {
            ingredientId: r.ingredient_id,
            name: ing?.name ?? "Bahan",
            baseUnit: ing?.base_unit ?? "gram",
            quantityUsed: Number(r.quantity_used),
          };
        }),
    };
  }

  const packItemMap = new Map(
    ((packItemsRes.data ?? []) as PackagingItemRow[]).map((p) => [p.id, p])
  );
  const packagingRules: PackagingRuleInput[] = ((packRulesRes.data ?? []) as PackagingRuleRow[])
    .map((rule) => {
      const item = packItemMap.get(rule.packaging_item_id);
      if (!item) return null;
      return {
        packagingItemId: item.id,
        name: item.name,
        unitCost: calculatePackagingUnitCost(item.pack_price, item.units_per_pack),
        ruleType: rule.rule_type,
        minQty: rule.min_qty,
        maxQty: rule.max_qty,
        qtyUsed: rule.qty_used,
        isActive: rule.is_active,
      };
    })
    .filter((r): r is PackagingRuleInput => r !== null);

  return (
    <PoClient
      store={store}
      orders={orders}
      orderItems={orderItems}
      products={products}
      customers={(customersRes.data ?? []) as CustomerRow[]}
      recipesByProductId={recipesByProductId}
      packagingRules={packagingRules}
    />
  );
}
