export interface StoreRow {
  id: string;
  owner_id: string;
  name: string;
  subtitle: string;
  rounding_step: 500 | 1000;
  qris_mode: "EMVCO_STATIC" | "IMAGE_STATIC" | "RELAY";
  qris_static_payload: string | null;
  qris_static_image_url: string | null;
  receipt_footer: string;
  public_po_enabled: boolean;
  public_po_categories: string[];
  public_po_ready_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface CustomerRow {
  id: string;
  store_id: string;
  name: string;
  normalized_name: string;
  phone: string | null;
  address: string | null;
  notes: string | null;
  last_order_at: string | null;
  created_at: string;
}

export interface IngredientRow {
  id: string;
  store_id: string;
  name: string;
  category: string;
  purchase_unit: string;
  purchase_price: number;
  base_unit: string;
  conversion_rate: number;
  is_active: boolean;
  updated_at: string;
}

export interface IngredientPriceHistoryRow {
  id: string;
  store_id: string;
  ingredient_id: string;
  old_price: number;
  new_price: number;
  changed_at: string;
}

export interface PackagingItemRow {
  id: string;
  store_id: string;
  name: string;
  pack_price: number;
  units_per_pack: number;
  is_active: boolean;
  updated_at: string;
}

export interface PackagingRuleRow {
  id: string;
  store_id: string;
  category: string;
  packaging_item_id: string;
  rule_type: "PER_PCS" | "PER_ORDER" | "QTY_RANGE" | "PER_STEP";
  min_qty: number;
  max_qty: number | null;
  step_size: number | null;
  qty_used: number;
  is_active: boolean;
}

export interface ProductRow {
  id: string;
  store_id: string;
  name: string;
  category: string;
  image_url: string | null;
  yield_per_batch: number;
  target_margin_pct: number;
  manual_hpp: number;
  selling_price: number;
  is_active: boolean;
  updated_at: string;
}

export interface RecipeItemRow {
  id: string;
  store_id: string;
  product_id: string;
  ingredient_id: string;
  quantity_used: number;
}

export interface OperationalCostRow {
  id: string;
  store_id: string;
  title: string;
  category: string;
  amount: number;
  period_month: string;
  is_recurring: boolean;
  created_at: string;
}

export interface PackagingSnapshotItem {
  packagingItemId: string;
  name: string;
  qty: number;
  unitCost: number;
  subtotal: number;
}

export interface TransactionRow {
  id: string;
  store_id: string;
  customer_id: string | null;
  customer_name_snapshot: string | null;
  delivery_address_snapshot: string | null;
  invoice_code: string;
  order_type: "POS" | "PREORDER";
  production_status: "WAITING" | "BAKING" | "READY" | "COMPLETED" | "ARCHIVED";
  pickup_at: string | null;
  payment_method: "CASH" | "QRIS" | "UNPAID";
  payment_status: "UNPAID" | "PENDING" | "PAID" | "CANCELLED" | "VOIDED";
  total_amount: number;
  total_hpp: number;
  total_packaging_cost: number;
  packaging_snapshot: PackagingSnapshotItem[];
  cash_received: number | null;
  change_amount: number | null;
  void_reason: string | null;
  paid_at: string | null;
  created_at: string;
}

export interface TransactionItemRow {
  id: string;
  store_id: string;
  transaction_id: string;
  product_id: string | null;
  product_name_snapshot: string;
  qty: number;
  unit_hpp_snapshot: number;
  unit_price_snapshot: number;
}
