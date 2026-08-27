create extension if not exists pgcrypto;

create table if not exists public.admin_acl_roles (
  id uuid primary key default gen_random_uuid(),
  key text not null unique,
  name text not null,
  description text default '',
  permissions jsonb not null default '{}'::jsonb,
  is_system boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.admin_acl_users (
  id uuid primary key default gen_random_uuid(),
  first_name text not null,
  last_name text not null,
  email text not null unique,
  username text not null,
  password_hash text not null,
  role_key text not null references public.admin_acl_roles(key) on update cascade,
  custom_permissions jsonb,
  is_active boolean not null default true,
  last_activity_at timestamptz,
  last_activity_action text,
  last_activity_description text,
  last_page_key text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

alter table public.admin_acl_users add column if not exists last_activity_at timestamptz;
alter table public.admin_acl_users add column if not exists last_activity_action text;
alter table public.admin_acl_users add column if not exists last_activity_description text;
alter table public.admin_acl_users add column if not exists last_page_key text;

create or replace function public.set_admin_acl_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists trg_admin_acl_roles_updated_at on public.admin_acl_roles;
create trigger trg_admin_acl_roles_updated_at
before update on public.admin_acl_roles
for each row
execute function public.set_admin_acl_updated_at();

drop trigger if exists trg_admin_acl_users_updated_at on public.admin_acl_users;
create trigger trg_admin_acl_users_updated_at
before update on public.admin_acl_users
for each row
execute function public.set_admin_acl_updated_at();

alter table public.admin_acl_roles enable row level security;
alter table public.admin_acl_users enable row level security;

drop policy if exists "Approved admins can manage acl roles" on public.admin_acl_roles;
create policy "Approved admins can manage acl roles"
on public.admin_acl_roles
for all
to authenticated
using (
  lower(auth.jwt() ->> 'email') in ('robobboinfo@gmail.com', 'kwakumireku@yahoo.com')
)
with check (
  lower(auth.jwt() ->> 'email') in ('robobboinfo@gmail.com', 'kwakumireku@yahoo.com')
);

drop policy if exists "Approved admins can manage acl users" on public.admin_acl_users;
create policy "Approved admins can manage acl users"
on public.admin_acl_users
for all
to authenticated
using (
  lower(auth.jwt() ->> 'email') in ('robobboinfo@gmail.com', 'kwakumireku@yahoo.com')
)
with check (
  lower(auth.jwt() ->> 'email') in ('robobboinfo@gmail.com', 'kwakumireku@yahoo.com')
);

create or replace function public.authenticate_admin_acl_user(
  p_email text,
  p_password_hash text
)
returns table (
  id uuid,
  email text,
  username text,
  first_name text,
  last_name text,
  role_key text,
  custom_permissions jsonb,
  permissions jsonb
)
language sql
security definer
set search_path = public
as $$
  select
    u.id,
    u.email,
    u.username,
    u.first_name,
    u.last_name,
    u.role_key,
    u.custom_permissions,
    coalesce(u.custom_permissions, r.permissions) as permissions
  from public.admin_acl_users u
  join public.admin_acl_roles r on r.key = u.role_key
  where lower(u.email) = lower(p_email)
    and u.password_hash = p_password_hash
    and u.is_active = true
  limit 1;
$$;

revoke all on function public.authenticate_admin_acl_user(text, text) from public;
grant execute on function public.authenticate_admin_acl_user(text, text) to anon, authenticated;

insert into public.admin_acl_roles (key, name, description, permissions, is_system)
values
  (
    'super_admin',
    'Super Admin',
    'Full system access with user, role, content, and operational control.',
    '{
      "dashboard": {"view": true},
      "products": {"view": true, "create": true, "edit": true, "delete": true, "export": true},
      "menu": {"view": true, "create": true, "edit": true, "delete": true},
      "siteContent": {"view": true, "edit": true},
      "banners": {"view": true, "create": true, "edit": true, "delete": true},
      "inventory": {"view": true, "edit": true, "export": true},
      "orders": {"view": true, "edit": true, "export": true},
      "contacts": {"view": true, "edit": true, "export": true},
      "customers": {"view": true, "export": true},
      "customerAnalytics": {"view": true, "export": true},
      "reports": {"view": true, "export": true},
      "settings": {"view": true, "edit": true},
      "acl": {"view": true, "create": true, "edit": true, "delete": true}
    }'::jsonb,
    true
  ),
  (
    'mobile-web-app-application',
    'Mobile and Web App Application',
    'Technical product and platform role with broad admin access.',
    '{
      "dashboard": {"view": true},
      "products": {"view": true, "create": true, "edit": true, "delete": true, "export": true},
      "menu": {"view": true, "create": true, "edit": true, "delete": true},
      "siteContent": {"view": true, "edit": true},
      "banners": {"view": true, "create": true, "edit": true, "delete": true},
      "inventory": {"view": true, "edit": true, "export": true},
      "orders": {"view": true, "edit": true, "export": true},
      "contacts": {"view": true, "edit": true, "export": true},
      "customers": {"view": true, "export": true},
      "customerAnalytics": {"view": true, "export": true},
      "reports": {"view": true, "export": true},
      "settings": {"view": true, "edit": true},
      "acl": {"view": false, "create": false, "edit": false, "delete": false}
    }'::jsonb,
    true
  ),
  (
    'graphic-designer',
    'Graphic Designer',
    'Manages banners, visuals, and storefront presentation content.',
    '{
      "dashboard": {"view": true},
      "products": {"view": true, "create": false, "edit": true, "delete": false, "export": false},
      "menu": {"view": true, "create": false, "edit": true, "delete": false},
      "siteContent": {"view": true, "edit": true},
      "banners": {"view": true, "create": true, "edit": true, "delete": true},
      "inventory": {"view": false, "edit": false, "export": false},
      "orders": {"view": false, "edit": false, "export": false},
      "contacts": {"view": false, "edit": false, "export": false},
      "customers": {"view": false, "export": false},
      "customerAnalytics": {"view": false, "export": false},
      "reports": {"view": false, "export": false},
      "settings": {"view": false, "edit": false},
      "acl": {"view": false, "create": false, "edit": false, "delete": false}
    }'::jsonb,
    true
  ),
  (
    'sales-personnel',
    'Sales Personnel',
    'Handles product visibility, leads, customer follow-up, and order awareness.',
    '{
      "dashboard": {"view": true},
      "products": {"view": true, "create": false, "edit": false, "delete": false, "export": true},
      "menu": {"view": false, "create": false, "edit": false, "delete": false},
      "siteContent": {"view": false, "edit": false},
      "banners": {"view": false, "create": false, "edit": false, "delete": false},
      "inventory": {"view": true, "edit": false, "export": true},
      "orders": {"view": true, "edit": true, "export": true},
      "contacts": {"view": true, "edit": true, "export": true},
      "customers": {"view": true, "export": true},
      "customerAnalytics": {"view": false, "export": false},
      "reports": {"view": true, "export": true},
      "settings": {"view": false, "edit": false},
      "acl": {"view": false, "create": false, "edit": false, "delete": false}
    }'::jsonb,
    true
  ),
  (
    'ecommerce-operations',
    'E commerce Operation',
    'Runs the day-to-day online store, content, stock, and order workflows.',
    '{
      "dashboard": {"view": true},
      "products": {"view": true, "create": true, "edit": true, "delete": true, "export": true},
      "menu": {"view": true, "create": true, "edit": true, "delete": true},
      "siteContent": {"view": true, "edit": true},
      "banners": {"view": true, "create": true, "edit": true, "delete": true},
      "inventory": {"view": true, "edit": true, "export": true},
      "orders": {"view": true, "edit": true, "export": true},
      "contacts": {"view": true, "edit": true, "export": true},
      "customers": {"view": true, "export": true},
      "customerAnalytics": {"view": true, "export": true},
      "reports": {"view": true, "export": true},
      "settings": {"view": true, "edit": false},
      "acl": {"view": false, "create": false, "edit": false, "delete": false}
    }'::jsonb,
    true
  ),
  (
    'customer-support',
    'Customer Support',
    'Supports orders, customer issues, and incoming contact messages.',
    '{
      "dashboard": {"view": true},
      "products": {"view": false, "create": false, "edit": false, "delete": false, "export": false},
      "menu": {"view": false, "create": false, "edit": false, "delete": false},
      "siteContent": {"view": false, "edit": false},
      "banners": {"view": false, "create": false, "edit": false, "delete": false},
      "inventory": {"view": false, "edit": false, "export": false},
      "orders": {"view": true, "edit": true, "export": true},
      "contacts": {"view": true, "edit": true, "export": true},
      "customers": {"view": true, "export": true},
      "customerAnalytics": {"view": false, "export": false},
      "reports": {"view": false, "export": false},
      "settings": {"view": false, "edit": false},
      "acl": {"view": false, "create": false, "edit": false, "delete": false}
    }'::jsonb,
    true
  )
on conflict (key) do update
set
  name = excluded.name,
  description = excluded.description,
  permissions = excluded.permissions,
  is_system = excluded.is_system,
  updated_at = now();
