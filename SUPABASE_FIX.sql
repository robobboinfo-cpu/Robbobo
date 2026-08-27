-- ============================================================
-- ROBBOBO SUPABASE FIX
-- Run this in: Supabase Dashboard → SQL Editor
-- ============================================================


-- ── 1. PRODUCTS — RLS policies ──────────────────────────────

alter table products enable row level security;

drop policy if exists "Anyone can read products" on products;
drop policy if exists "Authenticated users can insert products" on products;
drop policy if exists "Authenticated users can update products" on products;
drop policy if exists "Authenticated users can delete products" on products;

-- Storefront: anyone can browse products
create policy "Anyone can read products"
  on products for select
  to anon, authenticated
  using (true);

-- Admin: must be logged in to create/edit/delete
create policy "Authenticated users can insert products"
  on products for insert
  to authenticated
  with check (true);

create policy "Authenticated users can update products"
  on products for update
  to authenticated
  using (true)
  with check (true);

create policy "Authenticated users can delete products"
  on products for delete
  to authenticated
  using (true);


-- ── 2. ORDERS — RLS policies ────────────────────────────────

alter table orders enable row level security;

drop policy if exists "Anyone can insert orders" on orders;
drop policy if exists "Authenticated users can read all orders" on orders;
drop policy if exists "Authenticated users can update orders" on orders;

create policy "Anyone can insert orders"
  on orders for insert
  to anon, authenticated
  with check (true);

create policy "Authenticated users can read all orders"
  on orders for select
  to authenticated
  using (true);

create policy "Authenticated users can update orders"
  on orders for update
  to authenticated
  using (true)
  with check (true);


-- ── 3. CONTACTS — RLS policies ──────────────────────────────

alter table contacts enable row level security;

drop policy if exists "Anyone can submit contact form" on contacts;
drop policy if exists "Authenticated users can read contacts" on contacts;

create policy "Anyone can submit contact form"
  on contacts for insert
  to anon, authenticated
  with check (true);

create policy "Authenticated users can read contacts"
  on contacts for select
  to authenticated
  using (true);


-- ── 4. HOMEPAGE BANNERS — RLS policies ──────────────────────

alter table homepage_banners enable row level security;

drop policy if exists "Anyone can read active banners" on homepage_banners;
drop policy if exists "Authenticated users can manage banners" on homepage_banners;

create policy "Anyone can read active banners"
  on homepage_banners for select
  to anon, authenticated
  using (true);

create policy "Authenticated users can manage banners"
  on homepage_banners for all
  to authenticated
  using (true)
  with check (true);


-- ── 5. ORDERS — add admin_note column ───────────────────────

alter table orders add column if not exists admin_note text;


-- ── 6. REALTIME — enable for live notifications ──────────────
-- Run this to enable realtime on orders and contacts tables:
-- (You can also do this via: Supabase Dashboard → Database → Replication → Tables)

alter publication supabase_realtime add table orders;
alter publication supabase_realtime add table contacts;
