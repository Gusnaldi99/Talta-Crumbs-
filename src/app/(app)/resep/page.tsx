import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";
import { ResepClient } from "@/components/recipes/ResepClient";
import { calculatePackagingUnitCost } from "@/lib/domain/packaging";
import type {
  IngredientRow,
  PackagingItemRow,
  ProductRow,
  RecipeItemRow,
} from "@/lib/supabase/types";

export default async function ResepPage() {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const [prodRes, recipeRes, ingRes, packRes] = await Promise.all([
    supabase
      .from("products")
      .select("*")
      .eq("store_id", store.id)
      .eq("is_active", true)
      .order("name"),
    supabase.from("recipe_items").select("*").eq("store_id", store.id),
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
      .eq("is_active", true),
  ]);

  const opp = ((packRes.data ?? []) as PackagingItemRow[]).find((p) =>
    p.name.toLowerCase().includes("opp")
  );
  const estimatedOppCost = opp
    ? calculatePackagingUnitCost(opp.pack_price, opp.units_per_pack)
    : 0;

  return (
    <ResepClient
      store={store}
      products={(prodRes.data ?? []) as ProductRow[]}
      recipeItems={(recipeRes.data ?? []) as RecipeItemRow[]}
      ingredients={(ingRes.data ?? []) as IngredientRow[]}
      estimatedOppCost={estimatedOppCost}
    />
  );
}
