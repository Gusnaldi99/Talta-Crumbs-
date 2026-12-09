import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";
import { DashboardClient, type RangeFilter } from "@/components/dashboard/DashboardClient";
import { getJakartaRangeStartIso } from "@/lib/format";
import type {
  OperationalCostRow,
  TransactionItemRow,
  TransactionRow,
} from "@/lib/supabase/types";

const VALID_RANGES = new Set<RangeFilter>(["TODAY", "WEEK", "MONTH", "ALL"]);

function parseRange(raw?: string): RangeFilter {
  const upper = raw?.toUpperCase() as RangeFilter | undefined;
  return upper && VALID_RANGES.has(upper) ? upper : "MONTH";
}

async function fetchTransactionItemsByTxIds(
  supabase: Awaited<ReturnType<typeof createClient>>,
  storeId: string,
  txIds: string[]
): Promise<TransactionItemRow[]> {
  if (txIds.length === 0) return [];
  const results: TransactionItemRow[] = [];
  const chunkSize = 200;

  for (let i = 0; i < txIds.length; i += chunkSize) {
    const chunk = txIds.slice(i, i + chunkSize);
    const { data } = await supabase
      .from("transaction_items")
      .select("*")
      .eq("store_id", storeId)
      .in("transaction_id", chunk);
    if (data) results.push(...(data as TransactionItemRow[]));
  }

  return results;
}

export default async function DashboardPage({
  searchParams,
}: {
  searchParams: Promise<{ range?: string }>;
}) {
  const { range: rawRange } = await searchParams;
  const range = parseRange(rawRange);
  const startIso = getJakartaRangeStartIso(range);

  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  let txQuery = supabase
    .from("transactions")
    .select("*")
    .eq("store_id", store.id)
    .order("created_at", { ascending: false });

  if (startIso) {
    txQuery = txQuery.gte("created_at", startIso);
  }

  const [txRes, costsRes] = await Promise.all([
    txQuery,
    supabase.from("operational_costs").select("*").eq("store_id", store.id),
  ]);

  const transactions = (txRes.data ?? []) as TransactionRow[];
  const transactionItems = await fetchTransactionItemsByTxIds(
    supabase,
    store.id,
    transactions.map((t) => t.id)
  );

  return (
    <DashboardClient
      store={store}
      range={range}
      transactions={transactions}
      transactionItems={transactionItems}
      operationalCosts={(costsRes.data ?? []) as OperationalCostRow[]}
    />
  );
}
