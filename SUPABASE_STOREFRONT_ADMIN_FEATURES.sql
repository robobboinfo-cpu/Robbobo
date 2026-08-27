-- ============================================================
-- ROBBOBO — STOREFRONT VISITS + MENU MANAGEMENT
-- Run in: Supabase Dashboard → SQL Editor
-- ============================================================

-- 1. Public website menu items controlled by admin
create table if not exists public.store_navigation (
  id uuid primary key default gen_random_uuid(),
  label text not null,
  path text not null,
  section text not null default 'subnav',
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

alter table public.store_navigation enable row level security;

drop policy if exists "Anyone can read store navigation" on public.store_navigation;
drop policy if exists "Approved admins can manage store navigation" on public.store_navigation;

create policy "Anyone can read store navigation"
on public.store_navigation
for select
to anon, authenticated
using (is_active = true);

create policy "Approved admins can manage store navigation"
on public.store_navigation
for all
to authenticated
using (
  auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
  or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
)
with check (
  auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
  or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
);

insert into public.store_navigation (label, path, section, sort_order, is_active)
values
  ('Today''s Deals', '/products?deals=true', 'subnav', 1, true),
  ('New Arrivals', '/products?sort=newest', 'subnav', 2, true),
  ('Top Picks', '/products?sort=popular', 'subnav', 3, true),
  ('Customer Service', '/contact', 'subnav', 4, true),
  ('Track Order', '/track', 'subnav', 5, true),
  ('Electronics', '/category/Electronics', 'subnav', 6, true),
  ('Fashion', '/category/Fashion', 'subnav', 7, true),
  ('Home & Living', '/category/Home%20%26%20Living', 'subnav', 8, true),
  ('Beauty', '/category/Beauty', 'subnav', 9, true)
on conflict do nothing;

-- 2. Live storefront visit notifications for admin
create table if not exists public.storefront_visits (
  id uuid primary key default gen_random_uuid(),
  page_path text not null,
  page_title text,
  visitor_token text,
  session_token text,
  user_email text,
  referrer text,
  user_agent text,
  created_at timestamptz not null default now()
);

alter table public.storefront_visits enable row level security;

drop policy if exists "Anyone can create storefront visits" on public.storefront_visits;
drop policy if exists "Approved admins can read storefront visits" on public.storefront_visits;
drop policy if exists "Approved admins can delete storefront visits" on public.storefront_visits;

create policy "Anyone can create storefront visits"
on public.storefront_visits
for insert
to anon, authenticated
with check (
  page_path is not null
);

create policy "Approved admins can read storefront visits"
on public.storefront_visits
for select
to authenticated
using (
  auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
  or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
);

create policy "Approved admins can delete storefront visits"
on public.storefront_visits
for delete
to authenticated
using (
  auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
  or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
);

alter publication supabase_realtime add table public.storefront_visits;
