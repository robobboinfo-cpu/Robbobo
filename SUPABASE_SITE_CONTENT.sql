create table if not exists public.site_content (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

alter table public.site_content enable row level security;

drop policy if exists "Public can read site content" on public.site_content;
drop policy if exists "Approved admins can manage site content" on public.site_content;

create policy "Public can read site content"
on public.site_content
for select
to anon, authenticated
using (true);

create policy "Approved admins can manage site content"
on public.site_content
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

insert into public.site_content (key, value)
values ('public_site_content', '{}'::jsonb)
on conflict (key) do nothing;
