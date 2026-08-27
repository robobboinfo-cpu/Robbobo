create extension if not exists pgcrypto;

create table if not exists public.admin_activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_user_id uuid references public.admin_acl_users(id) on delete set null,
  actor_email text,
  actor_name text,
  role_key text,
  action text not null,
  entity_type text not null default 'page',
  entity_id text,
  page_key text,
  description text,
  metadata jsonb not null default '{}'::jsonb,
  created_at timestamptz not null default now()
);

alter table public.admin_acl_users add column if not exists last_activity_at timestamptz;
alter table public.admin_acl_users add column if not exists last_activity_action text;
alter table public.admin_acl_users add column if not exists last_activity_description text;
alter table public.admin_acl_users add column if not exists last_page_key text;

create index if not exists idx_admin_activity_logs_actor_user_id on public.admin_activity_logs(actor_user_id);
create index if not exists idx_admin_activity_logs_actor_email on public.admin_activity_logs(actor_email);
create index if not exists idx_admin_activity_logs_created_at on public.admin_activity_logs(created_at desc);

alter table public.admin_activity_logs enable row level security;

create or replace function public.create_admin_activity_log(
  p_id uuid,
  p_actor_user_id uuid,
  p_actor_email text,
  p_actor_name text,
  p_role_key text,
  p_action text,
  p_entity_type text,
  p_entity_id text,
  p_page_key text,
  p_description text,
  p_metadata jsonb,
  p_created_at timestamptz
)
returns public.admin_activity_logs
language plpgsql
security definer
set search_path = public
as $$
declare
  inserted_row public.admin_activity_logs;
begin
  insert into public.admin_activity_logs (
    id,
    actor_user_id,
    actor_email,
    actor_name,
    role_key,
    action,
    entity_type,
    entity_id,
    page_key,
    description,
    metadata,
    created_at
  )
  values (
    coalesce(p_id, gen_random_uuid()),
    p_actor_user_id,
    lower(nullif(trim(p_actor_email), '')),
    nullif(trim(p_actor_name), ''),
    nullif(trim(p_role_key), ''),
    coalesce(nullif(trim(p_action), ''), 'viewed page'),
    coalesce(nullif(trim(p_entity_type), ''), 'page'),
    nullif(trim(p_entity_id), ''),
    nullif(trim(p_page_key), ''),
    nullif(trim(p_description), ''),
    coalesce(p_metadata, '{}'::jsonb),
    coalesce(p_created_at, now())
  )
  returning * into inserted_row;

  if p_actor_user_id is not null then
    update public.admin_acl_users
    set
      last_activity_at = inserted_row.created_at,
      last_activity_action = inserted_row.action,
      last_activity_description = inserted_row.description,
      last_page_key = inserted_row.page_key,
      updated_at = now()
    where id = p_actor_user_id;
  elsif nullif(trim(coalesce(p_actor_email, '')), '') is not null then
    update public.admin_acl_users
    set
      last_activity_at = inserted_row.created_at,
      last_activity_action = inserted_row.action,
      last_activity_description = inserted_row.description,
      last_page_key = inserted_row.page_key,
      updated_at = now()
    where lower(email) = lower(p_actor_email);
  end if;

  return inserted_row;
end;
$$;

revoke all on function public.create_admin_activity_log(uuid, uuid, text, text, text, text, text, text, text, text, jsonb, timestamptz) from public;
grant execute on function public.create_admin_activity_log(uuid, uuid, text, text, text, text, text, text, text, text, jsonb, timestamptz) to anon, authenticated;

drop policy if exists "Approved admins can manage admin activity logs" on public.admin_activity_logs;
create policy "Approved admins can manage admin activity logs"
on public.admin_activity_logs
for all
to authenticated
using (
  lower(auth.jwt() ->> 'email') in ('robobboinfo@gmail.com', 'kwakumireku@yahoo.com')
)
with check (
  lower(auth.jwt() ->> 'email') in ('robobboinfo@gmail.com', 'kwakumireku@yahoo.com')
);
