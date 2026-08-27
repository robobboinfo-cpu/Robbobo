-- Allow storefront order inserts from the public client.
-- Run this in the Supabase SQL Editor for the same project used by both apps.

alter table public.orders enable row level security;

drop policy if exists "customer insert own orders" on public.orders;
drop policy if exists "public create orders" on public.orders;

create policy "public create orders"
on public.orders
for insert
to anon, authenticated
with check (
  order_number is not null
  and customer_name is not null
  and customer_email is not null
  and total >= 0
);

drop policy if exists "customer read own orders" on public.orders;
create policy "customer read own orders"
on public.orders
for select
to authenticated
using (
  lower(coalesce(customer_email, user_email, '')) = lower(auth.jwt() ->> 'email')
  or auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
  or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
);

drop policy if exists "admin update orders" on public.orders;
create policy "admin update orders"
on public.orders
for update
to authenticated
using (
  auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
  or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
)
with check (
  auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
  or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
);

drop policy if exists "admin delete orders" on public.orders;
create policy "admin delete orders"
on public.orders
for delete
to authenticated
using (
  auth.jwt() ->> 'email' = 'robobboinfo@gmail.com'
  or auth.jwt() ->> 'email' = 'kwakumireku@yahoo.com'
);
