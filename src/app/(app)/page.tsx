import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";
import { DashboardClient } from "@/components/dashboard/DashboardClient";
import type {
  OperationalCostRow,
  TransactionItemRow,
  TransactionRow,
} from "@/lib/supabase/types";

export default async function DashboardPage() {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const [txRes, itemsRes, costsRes] = await Promise.all([
    supabase
      .from("transactions")
      .select("*")
      .eq("store_id", store.id)
      .order("created_at", { ascending: false })
      .limit(200),
    supabase.from("transaction_items").select("*").eq("store_id", store.id),
    supabase.from("operational_costs").select("*").eq("store_id", store.id),
  ]);

  return (
    <DashboardClient
      store={store}
      transactions={(txRes.data ?? []) as TransactionRow[]}
      transactionItems={(itemsRes.data ?? []) as TransactionItemRow[]}
      operationalCosts={(costsRes.data ?? []) as OperationalCostRow[]}
    />
  );
}
