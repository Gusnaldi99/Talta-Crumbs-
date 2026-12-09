-- 0005_public_po_tracking.sql
-- Adds public Pre-Order progress tracking RPC (privacy-safe: no phone, address, or HPP exposed).

create index if not exists idx_transactions_invoice_code_upper
  on public.transactions (upper(invoice_code));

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
    s.subtitle as store_subtitle
  into v_tx
  from public.transactions t
  join public.stores s on s.id = t.store_id
  where upper(t.invoice_code) = v_clean_code
    and t.order_type = 'PREORDER'
  limit 1;

  if not found then
    return null;
  end if;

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
    'items', v_items
  );
end;
$$;

grant execute on function public.get_public_po_status(text) to anon, authenticated;
