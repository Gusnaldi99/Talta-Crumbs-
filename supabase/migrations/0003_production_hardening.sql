  -- 0003_production_hardening.sql
  -- Hardens public Open PO RPC (limits, phone preservation, WIB invoice date)
  -- and adds atomic multi-table RPCs for orders and product recipes.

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
    select id, name, public_po_enabled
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
      raise exception 'Pilih minimal 1 varian cookies.';
    end if;
    if jsonb_array_length(p_items) > 50 then
      raise exception 'Maksimal 50 varian dalam satu pesanan.';
    end if;

    -- Preserve existing phone/address so unauthenticated callers cannot overwrite another customer's contact.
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
        and p.is_active = true;

      if not found then
        raise exception 'Salah satu varian cookies tidak tersedia.';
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
      raise exception 'Pilih minimal 1 varian cookies.';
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
      'items', v_items_out
    );
  end;
  $$;

  -- Atomic order creation (runs as SECURITY INVOKER so table RLS policies apply).
  create or replace function public.create_order_atomic(
    p_store_id uuid,
    p_customer_id uuid,
    p_customer_name_snapshot text,
    p_delivery_address_snapshot text,
    p_invoice_code text,
    p_order_type text,
    p_production_status text,
    p_pickup_at timestamptz,
    p_payment_method text,
    p_payment_status text,
    p_total_amount bigint,
    p_total_hpp bigint,
    p_total_packaging_cost bigint,
    p_packaging_snapshot jsonb,
    p_cash_received bigint,
    p_change_amount bigint,
    p_paid_at timestamptz,
    p_items jsonb
  )
  returns jsonb
  language plpgsql
  security invoker
  set search_path = public
  as $$
  declare
    v_tx public.transactions;
    v_items jsonb;
  begin
    if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
      raise exception 'Pesanan harus memiliki minimal 1 item.';
    end if;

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
      packaging_snapshot,
      cash_received,
      change_amount,
      paid_at
    )
    values (
      p_store_id,
      p_customer_id,
      p_customer_name_snapshot,
      p_delivery_address_snapshot,
      p_invoice_code,
      p_order_type,
      p_production_status,
      p_pickup_at,
      p_payment_method,
      p_payment_status,
      p_total_amount,
      p_total_hpp,
      p_total_packaging_cost,
      coalesce(p_packaging_snapshot, '[]'::jsonb),
      p_cash_received,
      p_change_amount,
      p_paid_at
    )
    returning * into v_tx;

    with inserted as (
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
        v_tx.id,
        (elem->>'product_id')::uuid,
        elem->>'product_name_snapshot',
        (elem->>'qty')::integer,
        (elem->>'unit_hpp_snapshot')::bigint,
        (elem->>'unit_price_snapshot')::bigint
      from jsonb_array_elements(p_items) as elem
      returning *
    )
    select coalesce(jsonb_agg(to_jsonb(inserted)), '[]'::jsonb)
    into v_items
    from inserted;

    return jsonb_build_object(
      'transaction', to_jsonb(v_tx),
      'items', v_items
    );
  end;
  $$;

  -- Atomic Pre-Order update: guards PREORDER + non-VOIDED and replaces items in one transaction.
  create or replace function public.update_preorder_atomic(
    p_store_id uuid,
    p_transaction_id uuid,
    p_customer_id uuid,
    p_customer_name_snapshot text,
    p_delivery_address_snapshot text,
    p_pickup_at timestamptz,
    p_total_amount bigint,
    p_total_hpp bigint,
    p_total_packaging_cost bigint,
    p_packaging_snapshot jsonb,
    p_items jsonb
  )
  returns void
  language plpgsql
  security invoker
  set search_path = public
  as $$
  begin
    if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then
      raise exception 'Pesanan PO harus memiliki minimal 1 item.';
    end if;

    update public.transactions
    set
      customer_id = p_customer_id,
      customer_name_snapshot = p_customer_name_snapshot,
      delivery_address_snapshot = p_delivery_address_snapshot,
      pickup_at = p_pickup_at,
      total_amount = p_total_amount,
      total_hpp = p_total_hpp,
      total_packaging_cost = p_total_packaging_cost,
      packaging_snapshot = coalesce(p_packaging_snapshot, '[]'::jsonb)
    where id = p_transaction_id
      and store_id = p_store_id
      and order_type = 'PREORDER'
      and payment_status <> 'VOIDED';

    if not found then
      raise exception 'Pesanan PO tidak ditemukan atau sudah di-void.';
    end if;

    delete from public.transaction_items
    where transaction_id = p_transaction_id
      and store_id = p_store_id;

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
      p_transaction_id,
      (elem->>'product_id')::uuid,
      elem->>'product_name_snapshot',
      (elem->>'qty')::integer,
      (elem->>'unit_hpp_snapshot')::bigint,
      (elem->>'unit_price_snapshot')::bigint
    from jsonb_array_elements(p_items) as elem;
  end;
  $$;

  -- Atomic product + recipe upsert so recipe_items cannot be wiped on partial failure.
  create or replace function public.save_product_with_recipe(
    p_store_id uuid,
    p_product_id uuid,
    p_name text,
    p_image_url text,
    p_yield_per_batch integer,
    p_target_margin_pct numeric,
    p_selling_price bigint,
    p_recipe_items jsonb
  )
  returns uuid
  language plpgsql
  security invoker
  set search_path = public
  as $$
  declare
    v_product_id uuid;
  begin
    if p_product_id is not null then
      update public.products
      set
        name = p_name,
        image_url = p_image_url,
        yield_per_batch = p_yield_per_batch,
        target_margin_pct = p_target_margin_pct,
        selling_price = p_selling_price,
        updated_at = now()
      where id = p_product_id
        and store_id = p_store_id
      returning id into v_product_id;

      if not found then
        raise exception 'Produk tidak ditemukan.';
      end if;

      delete from public.recipe_items
      where product_id = v_product_id
        and store_id = p_store_id;
    else
      insert into public.products (
        store_id,
        name,
        image_url,
        yield_per_batch,
        target_margin_pct,
        selling_price
      )
      values (
        p_store_id,
        p_name,
        p_image_url,
        p_yield_per_batch,
        p_target_margin_pct,
        p_selling_price
      )
      returning id into v_product_id;
    end if;

    if p_recipe_items is not null
      and jsonb_typeof(p_recipe_items) = 'array'
      and jsonb_array_length(p_recipe_items) > 0 then
      insert into public.recipe_items (
        store_id,
        product_id,
        ingredient_id,
        quantity_used
      )
      select
        p_store_id,
        v_product_id,
        (elem->>'ingredient_id')::uuid,
        (elem->>'quantity_used')::numeric(12,3)
      from jsonb_array_elements(p_recipe_items) as elem;
    end if;

    return v_product_id;
  end;
  $$;

  grant execute on function public.submit_public_preorder(uuid, text, text, text, jsonb) to anon, authenticated;
  grant execute on function public.create_order_atomic(uuid, uuid, text, text, text, text, text, timestamptz, text, text, bigint, bigint, bigint, jsonb, bigint, bigint, timestamptz, jsonb) to authenticated;
  grant execute on function public.update_preorder_atomic(uuid, uuid, uuid, text, text, timestamptz, bigint, bigint, bigint, jsonb, jsonb) to authenticated;
  grant execute on function public.save_product_with_recipe(uuid, uuid, text, text, integer, numeric, bigint, jsonb) to authenticated;
