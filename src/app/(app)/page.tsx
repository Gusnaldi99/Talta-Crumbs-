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

type TransactionWithItems = TransactionRow & {
  transaction_items?: TransactionItemRow[];
};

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
    .select("*, transaction_items(*)")
    .eq("store_id", store.id)
    .order("created_at", { ascending: false });

  if (startIso) {
    txQuery = txQuery.gte("created_at", startIso);
  }

  const [txRes, costsRes] = await Promise.all([
    txQuery,
    supabase.from("operational_costs").select("*").eq("store_id", store.id),
  ]);

  const rawTransactions = (txRes.data ?? []) as TransactionWithItems[];
  const transactions: TransactionRow[] = [];
  const transactionItems: TransactionItemRow[] = [];

  for (const row of rawTransactions) {
    const { transaction_items, ...tx } = row;
    transactions.push(tx);
    if (transaction_items && transaction_items.length > 0) {
      transactionItems.push(...transaction_items);
    }
  }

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
