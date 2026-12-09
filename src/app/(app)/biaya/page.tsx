import { createClient } from "@/lib/supabase/server";
import { getAuthAndStore } from "@/actions/store";
import { BiayaClient } from "@/components/costs/BiayaClient";
import type { OperationalCostRow } from "@/lib/supabase/types";

export default async function BiayaPage() {
  const { store } = await getAuthAndStore();
  const supabase = await createClient();

  const { data } = await supabase
    .from("operational_costs")
    .select("*")
    .eq("store_id", store.id)
    .order("created_at", { ascending: false });

  return <BiayaClient costs={(data ?? []) as OperationalCostRow[]} />;
}
