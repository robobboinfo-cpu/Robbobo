-- ============================================================
-- ROBBOBO - FULL STORE MENU MANAGEMENT
-- Run in: Supabase Dashboard -> SQL Editor
-- Safe migration for header + footer menu management.
-- This preserves existing menu rows and adds missing footer support.
-- ============================================================

create table if not exists public.store_menu_items (
  id text primary key default ('menu_' || replace(gen_random_uuid()::text, '-', '')),
  kind text not null,
  parent_id text references public.store_menu_items(id) on delete cascade,
  label text not null,
  path text,
  sort_order integer not null default 0,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);

do $$
begin
  if not exists (
    select 1
    from information_schema.columns
    where table_schema = 'public'
      and table_name = 'store_menu_items'
      and column_name = 'created_at'
  ) then
    alter table public.store_menu_items add column created_at timestamptz not null default now();
  end if;
end $$;

alter table public.store_menu_items drop constraint if exists store_menu_items_kind_check;

alter table public.store_menu_items
add constraint store_menu_items_kind_check check (
  kind in (
    'subnav',
    'utility',
    'department',
    'mega_section',
    'mega_link',
    'footer_shop',
    'footer_support',
    'footer_company',
    'footer_earn',
    'footer_connect'
  )
);

alter table public.store_menu_items enable row level security;

drop policy if exists "Public can read active store menu items" on public.store_menu_items;
drop policy if exists "Approved admins can manage store menu items" on public.store_menu_items;

create policy "Public can read active store menu items"
on public.store_menu_items
for select
to anon, authenticated
using (is_active = true);

create policy "Approved admins can manage store menu items"
on public.store_menu_items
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

insert into public.store_menu_items (id, kind, parent_id, label, path, sort_order, is_active)
values
  ('footer-shop-all-products', 'footer_shop', null, 'All Products', '/products', 1, true),
  ('footer-shop-electronics', 'footer_shop', null, 'Electronics', '/category/Electronics', 2, true),
  ('footer-shop-fashion', 'footer_shop', null, 'Fashion', '/category/Fashion', 3, true),
  ('footer-shop-home', 'footer_shop', null, 'Home & Living', '/category/Home%20%26%20Living', 4, true),
  ('footer-shop-beauty', 'footer_shop', null, 'Beauty', '/category/Beauty', 5, true),
  ('footer-support-track', 'footer_support', null, 'Track Order', '/track', 1, true),
  ('footer-support-shipping', 'footer_support', null, 'Shipping Info', '/shipping', 2, true),
  ('footer-support-returns', 'footer_support', null, 'Returns & Refunds', '/returns', 3, true),
  ('footer-support-faq', 'footer_support', null, 'FAQ', '/faq', 4, true),
  ('footer-support-contact', 'footer_support', null, 'Contact Us', '/contact', 5, true),
  ('footer-company-about', 'footer_company', null, 'About Robbobo', '/about', 1, true),
  ('footer-company-privacy', 'footer_company', null, 'Privacy Policy', '/privacy', 2, true),
  ('footer-company-terms', 'footer_company', null, 'Terms of Service', '/terms', 3, true),
  ('footer-company-accessibility', 'footer_company', null, 'Accessibility', '/accessibility', 4, true),
  ('footer-company-cookies', 'footer_company', null, 'Cookie Settings', '/cookies', 5, true),
  ('footer-earn-refer', 'footer_earn', null, 'Refer friends & earn', '', 1, true),
  ('footer-earn-affiliate', 'footer_earn', null, 'Affiliate program', '', 2, true),
  ('footer-earn-advertise', 'footer_earn', null, 'Advertise your products', '', 3, true),
  ('footer-earn-partner', 'footer_earn', null, 'Partner with us', '', 4, true),
  ('footer-connect-facebook', 'footer_connect', null, 'Facebook', '', 1, true),
  ('footer-connect-instagram', 'footer_connect', null, 'Instagram', '', 2, true),
  ('footer-connect-twitter', 'footer_connect', null, 'Twitter / X', '', 3, true),
  ('footer-connect-whatsapp', 'footer_connect', null, 'WhatsApp', '', 4, true)
on conflict (id) do update set
  kind = excluded.kind,
  parent_id = excluded.parent_id,
  label = excluded.label,
  path = excluded.path,
  sort_order = excluded.sort_order,
  is_active = excluded.is_active;
