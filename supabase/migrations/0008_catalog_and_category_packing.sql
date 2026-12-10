-- 0008_catalog_and_category_packing.sql
-- 1. Adds manual_hpp on products so owner can input HPP directly without managing recipes/ingredients.
-- 2. Adds category + step_size + PER_STEP rule support on packaging_rules.
-- 3. Updates submit_public_preorder to use manual_hpp and category-scoped packaging rules.

alter table public.products
  add column if not exists manual_hpp bigint not null default 0 check (manual_hpp >= 0);

-- Backfill manual_hpp from existing recipe_items + ingredients so existing products keep their HPP.
update public.products p
set manual_hpp = coalesce(
  (
    select round(
      sum((i.purchase_price::numeric / nullif(i.conversion_rate, 0)) * ri.quantity_used)
      / nullif(p.yield_per_batch, 0)
    )::bigint
    from public.recipe_items ri
    join public.ingredients i on i.id = ri.ingredient_id
    where ri.product_id = p.id
  ),
  0
)
where p.manual_hpp = 0;

alter table public.packaging_rules
  add column if not exists category text not null default 'Cookies';

alter table public.packaging_rules
  add column if not exists step_size integer check (step_size is null or step_size >= 1);

alter table public.packaging_rules
  drop constraint if exists packaging_rules_rule_type_check;

alter table public.packaging_rules
  add constraint packaging_rules_rule_type_check
  check (rule_type in ('PER_PCS', 'PER_ORDER', 'QTY_RANGE', 'PER_STEP'));

create index if not exists idx_packaging_rules_store_category
  on public.packaging_rules(store_id, category, is_active);

-- Helper RPC to seed preset packaging items & rules for Cookies, Saltbread, and Choux.
create or replace function public.seed_default_category_packing(p_store_id uuid)
returns void
language plpgsql
security invoker
set search_path = public
as $$
declare
  v_opp10 uuid;
  v_opp15 uuid;
  v_label uuid;
  v_bawang uuid;
  v_kresek uuid;
  v_paper_m uuid;
  v_paper_l uuid;
begin
  if not public.is_my_store(p_store_id) then
    raise exception 'Akses ditolak.';
  end if;

  -- Ensure all required packaging items exist
  select id into v_opp10 from public.packaging_items where store_id = p_store_id and lower(name) in ('plastik opp 10x10', 'plastik opp') limit 1;
  if v_opp10 is null then
    insert into public.packaging_items (store_id, name, pack_price, units_per_pack)
    values (p_store_id, 'Plastik OPP 10x10', 10000, 100) returning id into v_opp10;
  end if;

  select id into v_opp15 from public.packaging_items where store_id = p_store_id and lower(name) like 'plastik opp 10x15%' limit 1;
  if v_opp15 is null then
    insert into public.packaging_items (store_id, name, pack_price, units_per_pack)
    values (p_store_id, 'Plastik OPP 10x15', 15000, 100) returning id into v_opp15;
  end if;

  select id into v_label from public.packaging_items where store_id = p_store_id and lower(name) = 'label nama' limit 1;
  if v_label is null then
    insert into public.packaging_items (store_id, name, pack_price, units_per_pack)
    values (p_store_id, 'Label Nama', 15000, 100) returning id into v_label;
  end if;

  select id into v_bawang from public.packaging_items where store_id = p_store_id and lower(name) = 'plastik bawang' limit 1;
  if v_bawang is null then
    insert into public.packaging_items (store_id, name, pack_price, units_per_pack)
    values (p_store_id, 'Plastik Bawang', 10000, 50) returning id into v_bawang;
  end if;

  select id into v_kresek from public.packaging_items where store_id = p_store_id and lower(name) = 'plastik kresek' limit 1;
  if v_kresek is null then
    insert into public.packaging_items (store_id, name, pack_price, units_per_pack)
    values (p_store_id, 'Plastik Kresek', 15000, 50) returning id into v_kresek;
  end if;

  select id into v_paper_m from public.packaging_items where store_id = p_store_id and lower(name) = 'paper bag m' limit 1;
  if v_paper_m is null then
    insert into public.packaging_items (store_id, name, pack_price, units_per_pack)
    values (p_store_id, 'Paper Bag M', 25000, 25) returning id into v_paper_m;
  end if;

  select id into v_paper_l from public.packaging_items where store_id = p_store_id and lower(name) = 'paper bag l' limit 1;
  if v_paper_l is null then
    insert into public.packaging_items (store_id, name, pack_price, units_per_pack)
    values (p_store_id, 'Paper Bag L', 30000, 25) returning id into v_paper_l;
  end if;

  -- Seed Saltbread rules if none exist yet
  if not exists (select 1 from public.packaging_rules where store_id = p_store_id and category = 'Saltbread') then
    insert into public.packaging_rules (store_id, category, packaging_item_id, rule_type, min_qty, max_qty, step_size, qty_used) values
      (p_store_id, 'Saltbread', v_opp15,   'QTY_RANGE', 1, 1,    null, 1),
      (p_store_id, 'Saltbread', v_label,   'PER_ORDER', 1, null, null, 1),
      (p_store_id, 'Saltbread', v_paper_m, 'QTY_RANGE', 2, 3,    null, 1),
      (p_store_id, 'Saltbread', v_paper_l, 'QTY_RANGE', 4, 5,    null, 1),
      (p_store_id, 'Saltbread', v_paper_m, 'PER_STEP',  6, null, 3,    1),
      (p_store_id, 'Saltbread', v_kresek,  'QTY_RANGE', 7, null, null, 1);
  end if;

  -- Seed Choux rules if none exist yet
  if not exists (select 1 from public.packaging_rules where store_id = p_store_id and category = 'Choux') then
    insert into public.packaging_rules (store_id, category, packaging_item_id, rule_type, min_qty, max_qty, step_size, qty_used) values
      (p_store_id, 'Choux', v_opp10,   'PER_PCS',   1, null, null, 1),
      (p_store_id, 'Choux', v_label,   'PER_ORDER', 1, null, null, 1),
      (p_store_id, 'Choux', v_paper_m, 'QTY_RANGE', 2, 3,    null, 1),
      (p_store_id, 'Choux', v_paper_l, 'QTY_RANGE', 4, 5,    null, 1),
      (p_store_id, 'Choux', v_paper_m, 'PER_STEP',  6, null, 3,    1),
      (p_store_id, 'Choux', v_kresek,  'QTY_RANGE', 6, null, null, 1);
  end if;
end;
$$;

-- Update public preorder submission to use manual_hpp and category-based packaging rules.
create or replace function public.submit_public_preorder(
  p_store_id uuid,
  p_customer_name text,
  p_customer_phone text,
  p_address text,
  p_items jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_store record;
  v_clean_name text;
  v_normalized_name text;
  v_clean_phone text;
  v_clean_address text;
  v_customer_id uuid;
  v_item jsonb;
  v_prod record;
  v_qty integer;
  v_unit_hpp bigint;
  v_total_amount bigint := 0;
  v_total_hpp bigint := 0;
  v_total_qty integer := 0;
  v_total_packaging bigint := 0;
  v_packaging_snapshot jsonb := '[]'::jsonb;
  v_cat record;
  v_rule record;
  v_rule_qty integer;
  v_rule_unit_cost bigint;
  v_rule_sub bigint;
  v_invoice_code text;
  v_tx_id uuid;
  v_items_out jsonb := '[]'::jsonb;
  v_cat_qtys jsonb := '{}'::jsonb;
begin
  select
    id,
    name,
    public_po_enabled,
    public_po_categories,
    public_po_ready_at,
    qris_static_payload,
    qris_static_image_url
  into v_store
  from public.stores
  where id = p_store_id;

  if not found then
    raise exception 'Toko tidak ditemukan.';
  end if;

  if not v_store.public_po_enabled then
    raise exception 'Open PO sedang ditutup sementara.';
  end if;

  v_clean_name := trim(coalesce(p_customer_name, ''));
  v_clean_phone := trim(coalesce(p_customer_phone, ''));
  v_clean_address := nullif(trim(coalesce(p_address, '')), '');

  if v_clean_name = '' or char_length(v_clean_name) > 80 then
    raise exception 'Nama pemesan wajib diisi (maks 80 karakter).';
  end if;
  if v_clean_phone = '' or char_length(v_clean_phone) > 30 then
    raise exception 'Nomor telepon / WhatsApp wajib diisi (maks 30 karakter).';
  end if;
  if v_clean_address is not null and char_length(v_clean_address) > 250 then
    raise exception 'Alamat terlalu panjang (maks 250 karakter).';
  end if;
  if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
    raise exception 'Pilih minimal 1 varian produk.';
  end if;
  if jsonb_array_length(p_items) > 50 then
    raise exception 'Maksimal 50 varian dalam satu pesanan.';
  end if;

  v_normalized_name := lower(regexp_replace(v_clean_name, '\s+', ' ', 'g'));
  insert into public.customers (store_id, name, normalized_name, phone, address, last_order_at)
  values (p_store_id, v_clean_name, v_normalized_name, v_clean_phone, v_clean_address, now())
  on conflict (store_id, normalized_name)
  do update set
    name = excluded.name,
    phone = coalesce(public.customers.phone, excluded.phone),
    address = coalesce(public.customers.address, excluded.address),
    last_order_at = now()
  returning id into v_customer_id;

  for v_item in select * from jsonb_array_elements(p_items)
  loop
    v_qty := coalesce((v_item->>'qty')::integer, 0);
    if v_qty < 1 or v_qty > 500 then
      raise exception 'Jumlah tiap varian harus antara 1 sampai 500 pcs.';
    end if;

    select p.id, p.name, p.category, p.selling_price, p.manual_hpp
    into v_prod
    from public.products p
    where p.id = (v_item->>'product_id')::uuid
      and p.store_id = p_store_id
      and p.is_active = true
      and (
        coalesce(cardinality(v_store.public_po_categories), 0) = 0
        or p.category = any(v_store.public_po_categories)
      );

    if not found then
      raise exception 'Salah satu produk tidak tersedia pada Open PO kali ini.';
    end if;

    v_unit_hpp := coalesce(v_prod.manual_hpp, 0);
    v_total_amount := v_total_amount + (v_prod.selling_price * v_qty);
    v_total_hpp := v_total_hpp + (v_unit_hpp * v_qty);
    v_total_qty := v_total_qty + v_qty;

    v_cat_qtys := jsonb_set(
      v_cat_qtys,
      array[coalesce(nullif(v_prod.category, ''), 'Cookies')],
      to_jsonb(coalesce((v_cat_qtys->>coalesce(nullif(v_prod.category, ''), 'Cookies'))::integer, 0) + v_qty)
    );

    v_items_out := v_items_out || jsonb_build_object(
      'product_id', v_prod.id,
      'product_name', v_prod.name,
      'qty', v_qty,
      'unit_price', v_prod.selling_price,
      'unit_hpp', v_unit_hpp,
      'subtotal', v_prod.selling_price * v_qty
    );
  end loop;

  if v_total_qty <= 0 then
    raise exception 'Pilih minimal 1 varian produk.';
  end if;

  -- Evaluate packaging rules per ordered category
  for v_cat in select key as category_name, value::integer as cat_qty from jsonb_each_text(v_cat_qtys)
  loop
    for v_rule in
      select r.rule_type, r.min_qty, r.max_qty, r.step_size, r.qty_used, pi.id as item_id, pi.name, pi.pack_price, pi.units_per_pack
      from public.packaging_rules r
      join public.packaging_items pi on pi.id = r.packaging_item_id
      where r.store_id = p_store_id
        and r.is_active = true
        and pi.is_active = true
        and lower(r.category) = lower(v_cat.category_name)
    loop
      v_rule_qty := 0;
      if v_rule.rule_type = 'PER_PCS' then
        v_rule_qty := v_cat.cat_qty * v_rule.qty_used;
      elsif v_rule.rule_type = 'PER_ORDER' then
        v_rule_qty := v_rule.qty_used;
      elsif v_rule.rule_type = 'QTY_RANGE' then
        if v_cat.cat_qty >= v_rule.min_qty and (v_rule.max_qty is null or v_cat.cat_qty <= v_rule.max_qty) then
          v_rule_qty := v_rule.qty_used;
        end if;
      elsif v_rule.rule_type = 'PER_STEP' then
        if v_cat.cat_qty >= v_rule.min_qty and (v_rule.max_qty is null or v_cat.cat_qty <= v_rule.max_qty) then
          v_rule_qty := ceil(v_cat.cat_qty::numeric / greatest(1, coalesce(v_rule.step_size, 1)))::integer * v_rule.qty_used;
        end if;
      end if;

      if v_rule_qty > 0 then
        v_rule_unit_cost := coalesce(round(v_rule.pack_price::numeric / nullif(v_rule.units_per_pack, 0))::bigint, 0);
        v_rule_sub := v_rule_qty * v_rule_unit_cost;
        v_total_packaging := v_total_packaging + v_rule_sub;
        v_packaging_snapshot := v_packaging_snapshot || jsonb_build_object(
          'packagingItemId', v_rule.item_id,
          'name', v_rule.name,
          'qty', v_rule_qty,
          'unitCost', v_rule_unit_cost,
          'subtotal', v_rule_sub
        );
      end if;
    end loop;
  end loop;

  v_invoice_code := 'PO-' || to_char(now() at time zone 'Asia/Jakarta', 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.transactions (
    store_id,
    customer_id,
    customer_name_snapshot,
    delivery_address_snapshot,
    invoice_code,
    order_type,
    production_status,
    pickup_at,
    payment_method,
    payment_status,
    total_amount,
    total_hpp,
    total_packaging_cost,
    packaging_snapshot
  )
  values (
    p_store_id,
    v_customer_id,
    v_clean_name,
    v_clean_address,
    v_invoice_code,
    'PREORDER',
    'WAITING',
    v_store.public_po_ready_at,
    'UNPAID',
    'UNPAID',
    v_total_amount,
    v_total_hpp,
    v_total_packaging,
    v_packaging_snapshot
  )
  returning id into v_tx_id;

  insert into public.transaction_items (
    store_id,
    transaction_id,
    product_id,
    product_name_snapshot,
    qty,
    unit_hpp_snapshot,
    unit_price_snapshot
  )
  select
    p_store_id,
    v_tx_id,
    (elem->>'product_id')::uuid,
    elem->>'product_name',
    (elem->>'qty')::integer,
    (elem->>'unit_hpp')::bigint,
    (elem->>'unit_price')::bigint
  from jsonb_array_elements(v_items_out) as elem;

  return jsonb_build_object(
    'invoice_code', v_invoice_code,
    'store_name', v_store.name,
    'customer_name', v_clean_name,
    'customer_phone', v_clean_phone,
    'address', v_clean_address,
    'pickup_at', v_store.public_po_ready_at,
    'total_amount', v_total_amount,
    'qris_static_payload', v_store.qris_static_payload,
    'qris_static_image_url', v_store.qris_static_image_url,
    'items', v_items_out
  );
end;
$$;

grant execute on function public.seed_default_category_packing(uuid) to authenticated;
grant execute on function public.submit_public_preorder(uuid, text, text, text, jsonb) to anon, authenticated;
