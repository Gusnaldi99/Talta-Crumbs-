-- 0006_public_po_qris.sql
-- Exposes store QRIS payload/image on unpaid public PO tracking & Open PO submission
-- so customers can pay with auto-nominal QRIS directly from the tracking/confirmation screen.

create or replace function public.get_public_po_status(p_invoice_code text)
returns jsonb
language plpgsql
stable
security definer
set search_path = public
as $$
declare
  v_clean_code text;
  v_tx record;
  v_items jsonb;
  v_can_pay boolean;
begin
  v_clean_code := upper(trim(coalesce(p_invoice_code, '')));
  if v_clean_code = '' or char_length(v_clean_code) > 40 then
    return null;
  end if;

  select
    t.id,
    t.invoice_code,
    t.customer_name_snapshot,
    t.production_status,
    t.payment_status,
    t.pickup_at,
    t.total_amount,
    t.created_at,
    s.name as store_name,
    s.subtitle as store_subtitle,
    s.qris_static_payload,
    s.qris_static_image_url
  into v_tx
  from public.transactions t
  join public.stores s on s.id = t.store_id
  where upper(t.invoice_code) = v_clean_code
    and t.order_type = 'PREORDER'
  limit 1;

  if not found then
    return null;
  end if;

  v_can_pay := v_tx.payment_status in ('UNPAID', 'PENDING');

  select coalesce(
    jsonb_agg(
      jsonb_build_object(
        'product_name', ti.product_name_snapshot,
        'qty', ti.qty,
        'subtotal', ti.unit_price_snapshot * ti.qty
      )
      order by ti.id
    ),
    '[]'::jsonb
  )
  into v_items
  from public.transaction_items ti
  where ti.transaction_id = v_tx.id;

  return jsonb_build_object(
    'invoice_code', v_tx.invoice_code,
    'store_name', v_tx.store_name,
    'store_subtitle', v_tx.store_subtitle,
    'customer_name', coalesce(v_tx.customer_name_snapshot, 'Pelanggan'),
    'production_status', v_tx.production_status,
    'payment_status', v_tx.payment_status,
    'pickup_at', v_tx.pickup_at,
    'total_amount', v_tx.total_amount,
    'created_at', v_tx.created_at,
    'qris_static_payload', case when v_can_pay then v_tx.qris_static_payload else null end,
    'qris_static_image_url', case when v_can_pay then v_tx.qris_static_image_url else null end,
    'items', v_items
  );
end;
$$;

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
  v_rule record;
  v_rule_qty integer;
  v_rule_unit_cost bigint;
  v_rule_sub bigint;
  v_invoice_code text;
  v_tx_id uuid;
  v_items_out jsonb := '[]'::jsonb;
begin
  select id, name, public_po_enabled, public_po_categories, qris_static_payload, qris_static_image_url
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

    select p.id, p.name, p.selling_price, p.yield_per_batch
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

    select coalesce(
      round(
        sum((i.purchase_price::numeric / nullif(i.conversion_rate, 0)) * ri.quantity_used)
        / nullif(v_prod.yield_per_batch, 0)
      )::bigint,
      0
    )
    into v_unit_hpp
    from public.recipe_items ri
    join public.ingredients i on i.id = ri.ingredient_id
    where ri.product_id = v_prod.id
      and ri.store_id = p_store_id;

    v_total_amount := v_total_amount + (v_prod.selling_price * v_qty);
    v_total_hpp := v_total_hpp + (v_unit_hpp * v_qty);
    v_total_qty := v_total_qty + v_qty;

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

  for v_rule in
    select r.rule_type, r.min_qty, r.max_qty, r.qty_used, pi.id as item_id, pi.name, pi.pack_price, pi.units_per_pack
    from public.packaging_rules r
    join public.packaging_items pi on pi.id = r.packaging_item_id
    where r.store_id = p_store_id
      and r.is_active = true
      and pi.is_active = true
  loop
    v_rule_qty := 0;
    if v_rule.rule_type = 'PER_PCS' then
      v_rule_qty := v_total_qty * v_rule.qty_used;
    elsif v_rule.rule_type = 'PER_ORDER' then
      v_rule_qty := v_rule.qty_used;
    elsif v_rule.rule_type = 'QTY_RANGE' then
      if v_total_qty >= v_rule.min_qty and (v_rule.max_qty is null or v_total_qty <= v_rule.max_qty) then
        v_rule_qty := v_rule.qty_used;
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

  v_invoice_code := 'PO-' || to_char(now() at time zone 'Asia/Jakarta', 'YYMMDD') || '-' || upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 6));

  insert into public.transactions (
    store_id,
    customer_id,
    customer_name_snapshot,
    delivery_address_snapshot,
    invoice_code,
    order_type,
    production_status,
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
    'total_amount', v_total_amount,
    'qris_static_payload', v_store.qris_static_payload,
    'qris_static_image_url', v_store.qris_static_image_url,
    'items', v_items_out
  );
end;
$$;

grant execute on function public.get_public_po_status(text) to anon, authenticated;
grant execute on function public.submit_public_preorder(uuid, text, text, text, jsonb) to anon, authenticated;
