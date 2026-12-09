import { cache } from "react";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { StoreRow } from "@/lib/supabase/types";

// Deduplicated per server request so layout + page do not repeat auth/store queries.
export const getAuthAndStoreCached = cache(
  async (): Promise<{ userId: string; store: StoreRow }> => {
    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      redirect("/login");
    }

    const { data: existingStore } = await supabase
      .from("stores")
      .select("*")
      .eq("owner_id", user.id)
      .maybeSingle();

    if (existingStore) {
      return { userId: user.id, store: existingStore as StoreRow };
    }

    const { data: createdStore, error: createError } = await supabase
      .from("stores")
      .insert({
        owner_id: user.id,
        name: "Talta Crumbs",
        subtitle: "Bakery",
        rounding_step: 500,
        qris_mode: "EMVCO_STATIC",
        receipt_footer: "(◕‿◕✿) Thank you for buying <3",
      })
      .select("*")
      .single();

    if (createError || !createdStore) {
      throw new Error(createError?.message ?? "Gagal menginisialisasi toko.");
    }

    const store = createdStore as StoreRow;

    const { data: defaultPackaging } = await supabase
      .from("packaging_items")
      .insert([
        { store_id: store.id, name: "Plastik OPP", pack_price: 10000, units_per_pack: 100 },
        { store_id: store.id, name: "Label Nama", pack_price: 15000, units_per_pack: 100 },
        { store_id: store.id, name: "Plastik Bawang", pack_price: 10000, units_per_pack: 50 },
        { store_id: store.id, name: "Plastik Kresek", pack_price: 15000, units_per_pack: 50 },
      ])
      .select("id, name");

    if (defaultPackaging && defaultPackaging.length > 0) {
      const byName = new Map(defaultPackaging.map((p) => [p.name, p.id]));
      const rules = [
        byName.get("Plastik OPP") && {
          store_id: store.id,
          packaging_item_id: byName.get("Plastik OPP"),
          rule_type: "PER_PCS",
          min_qty: 1,
          max_qty: null,
          qty_used: 1,
        },
        byName.get("Label Nama") && {
          store_id: store.id,
          packaging_item_id: byName.get("Label Nama"),
          rule_type: "PER_ORDER",
          min_qty: 1,
          max_qty: null,
          qty_used: 1,
        },
        byName.get("Plastik Bawang") && {
          store_id: store.id,
          packaging_item_id: byName.get("Plastik Bawang"),
          rule_type: "QTY_RANGE",
          min_qty: 2,
          max_qty: 5,
          qty_used: 1,
        },
        byName.get("Plastik Kresek") && {
          store_id: store.id,
          packaging_item_id: byName.get("Plastik Kresek"),
          rule_type: "QTY_RANGE",
          min_qty: 6,
          max_qty: null,
          qty_used: 1,
        },
      ].filter(Boolean);

      if (rules.length > 0) {
        await supabase.from("packaging_rules").insert(rules);
      }
    }

    return { userId: user.id, store };
  }
);
