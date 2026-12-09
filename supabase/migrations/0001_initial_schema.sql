-- Talta Crumbs initial schema (PostgreSQL / Supabase)
-- Money fields use bigint (whole IDR); quantities and conversion rates use numeric(12,3).

create extension if not exists pgcrypto;

create table if not exists public.stores (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references auth.users(id) on delete cascade,
  name text not null default 'Talta Crumbs',
  subtitle text not null default 'Bakery',
  rounding_step integer not null default 500 check (rounding_step in (500, 1000)),
  qris_mode text not null default 'EMVCO_STATIC' check (qris_mode in ('EMVCO_STATIC', 'IMAGE_STATIC', 'RELAY')),
  qris_static_payload text,
  qris_static_image_url text,
  receipt_footer text not null default '(◕‿◕✿) Thank you for buying <3',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (owner_id)
);

create or replace function public.is_my_store(target_store_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.stores s
    where s.id = target_store_id
      and s.owner_id = auth.uid()
  );
$$;

create table if not exists public.customers (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null,
  normalized_name text not null,
  phone text,
  notes text,
  last_order_at timestamptz,
  created_at timestamptz not null default now(),
  unique (store_id, normalized_name)
);

create table if not exists public.ingredients (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null,
  category text not null default 'Umum',
  purchase_unit text not null default 'kg',
  purchase_price bigint not null default 0 check (purchase_price >= 0),
  base_unit text not null default 'gram',
  conversion_rate numeric(12,3) not null default 1000 check (conversion_rate > 0),
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.ingredient_price_history (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id) on delete cascade,
  old_price bigint not null check (old_price >= 0),
  new_price bigint not null check (new_price >= 0),
  changed_at timestamptz not null default now()
);

create table if not exists public.packaging_items (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null,
  pack_price bigint not null default 0 check (pack_price >= 0),
  units_per_pack integer not null default 100 check (units_per_pack > 0),
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.packaging_rules (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  packaging_item_id uuid not null references public.packaging_items(id) on delete cascade,
  rule_type text not null check (rule_type in ('PER_PCS', 'PER_ORDER', 'QTY_RANGE')),
  min_qty integer not null default 1 check (min_qty >= 1),
  max_qty integer check (max_qty is null or max_qty >= min_qty),
  qty_used integer not null default 1 check (qty_used >= 1),
  is_active boolean not null default true
);

create table if not exists public.products (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  name text not null,
  image_url text,
  yield_per_batch integer not null default 1 check (yield_per_batch > 0),
  target_margin_pct numeric(6,2) not null default 40,
  selling_price bigint not null default 0 check (selling_price >= 0),
  is_active boolean not null default true,
  updated_at timestamptz not null default now()
);

create table if not exists public.recipe_items (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  product_id uuid not null references public.products(id) on delete cascade,
  ingredient_id uuid not null references public.ingredients(id) on delete restrict,
  quantity_used numeric(12,3) not null check (quantity_used > 0)
);

create table if not exists public.operational_costs (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  title text not null,
  category text not null default 'Operasional',
  amount bigint not null check (amount >= 0),
  period_month date not null,
  is_recurring boolean not null default false,
  created_at timestamptz not null default now()
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  customer_id uuid references public.customers(id) on delete set null,
  customer_name_snapshot text,
  invoice_code text not null,
  order_type text not null default 'POS' check (order_type in ('POS', 'PREORDER')),
  production_status text not null default 'COMPLETED' check (production_status in ('WAITING', 'BAKING', 'READY', 'COMPLETED', 'ARCHIVED')),
  pickup_at timestamptz,
  payment_method text not null default 'CASH' check (payment_method in ('CASH', 'QRIS', 'UNPAID')),
  payment_status text not null default 'PAID' check (payment_status in ('UNPAID', 'PENDING', 'PAID', 'CANCELLED', 'VOIDED')),
  total_amount bigint not null default 0 check (total_amount >= 0),
  total_hpp bigint not null default 0 check (total_hpp >= 0),
  total_packaging_cost bigint not null default 0 check (total_packaging_cost >= 0),
  packaging_snapshot jsonb not null default '[]'::jsonb,
  cash_received bigint check (cash_received is null or cash_received >= 0),
  change_amount bigint check (change_amount is null or change_amount >= 0),
  void_reason text,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  unique (store_id, invoice_code)
);

create table if not exists public.transaction_items (
  id uuid primary key default gen_random_uuid(),
  store_id uuid not null references public.stores(id) on delete cascade,
  transaction_id uuid not null references public.transactions(id) on delete cascade,
  product_id uuid references public.products(id) on delete set null,
  product_name_snapshot text not null,
  qty integer not null check (qty > 0),
  unit_hpp_snapshot bigint not null default 0 check (unit_hpp_snapshot >= 0),
  unit_price_snapshot bigint not null default 0 check (unit_price_snapshot >= 0)
);

create index if not exists idx_customers_store on public.customers(store_id, last_order_at desc);
create index if not exists idx_ingredients_store on public.ingredients(store_id, is_active);
create index if not exists idx_products_store on public.products(store_id, is_active);
create index if not exists idx_recipe_items_product on public.recipe_items(product_id);
create index if not exists idx_operational_costs_store_month on public.operational_costs(store_id, period_month);
create index if not exists idx_transactions_store_created on public.transactions(store_id, created_at desc);
create index if not exists idx_transactions_store_preorder on public.transactions(store_id, order_type, production_status);
create index if not exists idx_transaction_items_tx on public.transaction_items(transaction_id);

-- Row Level Security
alter table public.stores enable row level security;
alter table public.customers enable row level security;
alter table public.ingredients enable row level security;
alter table public.ingredient_price_history enable row level security;
alter table public.packaging_items enable row level security;
alter table public.packaging_rules enable row level security;
alter table public.products enable row level security;
alter table public.recipe_items enable row level security;
alter table public.operational_costs enable row level security;
alter table public.transactions enable row level security;
alter table public.transaction_items enable row level security;

create policy "stores_owner_all" on public.stores
  for all using (owner_id = auth.uid()) with check (owner_id = auth.uid());

create policy "customers_store_all" on public.customers
  for all using (public.is_my_store(store_id)) with check (public.is_my_store(store_id));

create policy "ingredients_store_all" on public.ingredients
  for all using (public.is_my_store(store_id)) with check (public.is_my_store(store_id));

create policy "ingredient_price_history_store_all" on public.ingredient_price_history
  for all using (public.is_my_store(store_id)) with check (public.is_my_store(store_id));

create policy "packaging_items_store_all" on public.packaging_items
  for all using (public.is_my_store(store_id)) with check (public.is_my_store(store_id));

create policy "packaging_rules_store_all" on public.packaging_rules
  for all using (public.is_my_store(store_id)) with check (public.is_my_store(store_id));

create policy "products_store_all" on public.products
  for all using (public.is_my_store(store_id)) with check (public.is_my_store(store_id));

create policy "recipe_items_store_all" on public.recipe_items
  for all using (public.is_my_store(store_id)) with check (public.is_my_store(store_id));

create policy "operational_costs_store_all" on public.operational_costs
  for all using (public.is_my_store(store_id)) with check (public.is_my_store(store_id));

create policy "transactions_store_all" on public.transactions
  for all using (public.is_my_store(store_id)) with check (public.is_my_store(store_id));

create policy "transaction_items_store_all" on public.transaction_items
  for all using (public.is_my_store(store_id)) with check (public.is_my_store(store_id));

-- Storage bucket policies (create bucket 'talta-assets' in Supabase Storage)
insert into storage.buckets (id, name, public)
values ('talta-assets', 'talta-assets', true)
on conflict (id) do nothing;

create policy "talta_assets_public_read" on storage.objects
  for select using (bucket_id = 'talta-assets');

create policy "talta_assets_owner_write" on storage.objects
  for insert with check (
    bucket_id = 'talta-assets'
    and public.is_my_store((storage.foldername(name))[1]::uuid)
  );

create policy "talta_assets_owner_update" on storage.objects
  for update using (
    bucket_id = 'talta-assets'
    and public.is_my_store((storage.foldername(name))[1]::uuid)
  );

create policy "talta_assets_owner_delete" on storage.objects
  for delete using (
    bucket_id = 'talta-assets'
    and public.is_my_store((storage.foldername(name))[1]::uuid)
  );
