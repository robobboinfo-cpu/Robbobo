-- ============================================================
-- ROBBOBO — PRODUCTS RLS FIX
-- Run in: Supabase Dashboard → SQL Editor
--
-- Problem: "new row violates row-level security policy"
-- Cause:   The admin client has no Supabase auth session when
--          using local admin mode — RLS blocks anonymous writes.
-- Fix:     Ensure RLS policies are correct AND the admin must
--          always sign in with the real Supabase admin account.
-- ============================================================


-- ── 1. Products table — RLS policies ────────────────────────

alter table products enable row level security;

-- Drop any conflicting policies first
drop policy if exists "Anyone can read products"              on products;
drop policy if exists "Authenticated users can insert products" on products;
drop policy if exists "Authenticated users can update products" on products;
drop policy if exists "Authenticated users can delete products" on products;
drop policy if exists "Admin can insert products"             on products;
drop policy if exists "Admin can update products"             on products;
drop policy if exists "Admin can delete products"             on products;

-- Storefront: anyone (anon + logged-in) can browse
create policy "Anyone can read products"
  on products for select
  to anon, authenticated
  using (true);

-- Admin: must hold a valid Supabase session to write
create policy "Authenticated users can insert products"
  on products for insert
  to authenticated
  with check (
    auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
    or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
  );

create policy "Authenticated users can update products"
  on products for update
  to authenticated
  using (
    auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
    or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
  )
  with check (
    auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
    or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
  );

create policy "Authenticated users can delete products"
  on products for delete
  to authenticated
  using (
    auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
    or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
  );


-- ── 2. Supabase Storage — product-images bucket ─────────────
--
-- Run these only if your storage bucket is named 'product-images'.
-- Replace bucket name if different.
--
-- Option A — allow approved admin uploads (recommended):
insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update set public = true;

drop policy if exists "Approved admins can upload product images" on storage.objects;
drop policy if exists "Approved admins can update product images" on storage.objects;
drop policy if exists "Approved admins can delete product images" on storage.objects;
drop policy if exists "Anyone can read product images" on storage.objects;

create policy "Approved admins can upload product images"
  on storage.objects for insert
  to authenticated
  with check (
    bucket_id = 'product-images'
    and (
      auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
      or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
    )
  );

create policy "Approved admins can update product images"
  on storage.objects for update
  to authenticated
  using (
    bucket_id = 'product-images'
    and (
      auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
      or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
    )
  )
  with check (
    bucket_id = 'product-images'
    and (
      auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
      or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
    )
  );

create policy "Approved admins can delete product images"
  on storage.objects for delete
  to authenticated
  using (
    bucket_id = 'product-images'
    and (
      auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
      or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
    )
  );

create policy "Anyone can read product images"
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'product-images');
--
-- Option B — use the Supabase dashboard:
--   Storage → product-images bucket → Policies → Add policy
--   Allow INSERT for role: authenticated
--   Allow SELECT for role: anon, authenticated


-- ── 3. Orders — admin_note column ───────────────────────────

alter table orders add column if not exists admin_note text;


-- ── 4. Orders — RLS policies ────────────────────────────────

alter table orders enable row level security;

drop policy if exists "Anyone can insert orders"                 on orders;
drop policy if exists "Authenticated users can read all orders"  on orders;
drop policy if exists "Authenticated users can update orders"    on orders;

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


-- ── IMPORTANT — Admin sign-in requirement ───────────────────
--
-- The admin app has two modes:
--   supabase  — real Supabase auth session (writes work)
--   local     — offline fallback (writes BLOCKED by RLS)
--
-- Always sign in with the real admin email/password at:
--   Admin app → Login page
-- so the Supabase client holds an authenticated JWT.
-- The admin app will now display a red warning when in local
-- mode and block product saves before they reach Supabase.
-- ============================================================
