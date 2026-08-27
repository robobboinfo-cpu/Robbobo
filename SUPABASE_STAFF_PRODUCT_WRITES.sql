-- ============================================================
-- ROBBOBO - STAFF PRODUCT WRITE BRIDGE
-- Run in Supabase SQL Editor after the ACL tables already exist.
-- Date: August 26, 2026
-- ============================================================

create extension if not exists pgcrypto;

create or replace function public.jsonb_to_text_array(p_value jsonb)
returns text[]
language sql
immutable
as $$
  select coalesce(array_agg(value), array[]::text[])
  from jsonb_array_elements_text(coalesce(p_value, '[]'::jsonb)) as value;
$$;

create or replace function public.can_manage_products_via_acl(p_actor_email text)
returns boolean
language sql
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.admin_acl_users u
    join public.admin_acl_roles r on r.key = u.role_key
    where lower(u.email) = lower(coalesce(p_actor_email, ''))
      and coalesce(u.is_active, true) = true
      and (
        coalesce((u.custom_permissions -> 'products' ->> 'create')::boolean, false)
        or coalesce((u.custom_permissions -> 'products' ->> 'edit')::boolean, false)
        or coalesce((u.custom_permissions -> 'products' ->> 'delete')::boolean, false)
        or coalesce((r.permissions -> 'products' ->> 'create')::boolean, false)
        or coalesce((r.permissions -> 'products' ->> 'edit')::boolean, false)
        or coalesce((r.permissions -> 'products' ->> 'delete')::boolean, false)
      )
  )
  or lower(coalesce(p_actor_email, '')) in ('robobboinfo@gmail.com', 'kwakumireku@yahoo.com');
$$;

create or replace function public.create_admin_product(
  p_actor_user_id text,
  p_actor_email text,
  p_actor_name text,
  p_name text,
  p_description text,
  p_category text,
  p_subcategory text,
  p_price numeric,
  p_store_price numeric,
  p_source_merchant text,
  p_old_price numeric,
  p_image text,
  p_images jsonb,
  p_specs jsonb,
  p_rating numeric,
  p_reviews_count integer,
  p_tag text,
  p_status text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_product_id uuid;
begin
  if not public.can_manage_products_via_acl(p_actor_email) then
    raise exception 'You do not have permission to create products.';
  end if;

  insert into public.products (
    id,
    name,
    description,
    category,
    subcategory,
    price,
    store_price,
    source_merchant,
    old_price,
    image,
    images,
    specs,
    rating,
    reviews_count,
    tag,
    status
  )
  values (
    gen_random_uuid(),
    p_name,
    p_description,
    p_category,
    nullif(p_subcategory, ''),
    p_price,
    p_store_price,
    nullif(p_source_merchant, ''),
    p_old_price,
    p_image,
    public.jsonb_to_text_array(p_images),
    coalesce(p_specs, '{}'::jsonb),
    coalesce(p_rating, 4.5),
    coalesce(p_reviews_count, 0),
    nullif(p_tag, ''),
    coalesce(p_status, 'active')
  )
  returning id into v_product_id;

  return v_product_id;
end;
$$;

create or replace function public.update_admin_product(
  p_product_id uuid,
  p_actor_user_id text,
  p_actor_email text,
  p_actor_name text,
  p_name text,
  p_description text,
  p_category text,
  p_subcategory text,
  p_price numeric,
  p_store_price numeric,
  p_source_merchant text,
  p_old_price numeric,
  p_image text,
  p_images jsonb,
  p_specs jsonb,
  p_rating numeric,
  p_reviews_count integer,
  p_tag text,
  p_status text
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_manage_products_via_acl(p_actor_email) then
    raise exception 'You do not have permission to update products.';
  end if;

  update public.products
  set
    name = p_name,
    description = p_description,
    category = p_category,
    subcategory = nullif(p_subcategory, ''),
    price = p_price,
    store_price = p_store_price,
    source_merchant = nullif(p_source_merchant, ''),
    old_price = p_old_price,
    image = p_image,
    images = public.jsonb_to_text_array(p_images),
    specs = coalesce(p_specs, '{}'::jsonb),
    rating = coalesce(p_rating, 4.5),
    reviews_count = coalesce(p_reviews_count, 0),
    tag = nullif(p_tag, ''),
    status = coalesce(p_status, 'active')
  where id = p_product_id;

  if not found then
    raise exception 'Product not found.';
  end if;

  return p_product_id;
end;
$$;

create or replace function public.delete_admin_product(
  p_product_id uuid,
  p_actor_user_id text,
  p_actor_email text,
  p_actor_name text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if not public.can_manage_products_via_acl(p_actor_email) then
    raise exception 'You do not have permission to delete products.';
  end if;

  delete from public.products
  where id = p_product_id;

  if not found then
    raise exception 'Product not found.';
  end if;
end;
$$;

grant execute on function public.can_manage_products_via_acl(text) to anon, authenticated;
grant execute on function public.jsonb_to_text_array(jsonb) to anon, authenticated;
grant execute on function public.create_admin_product(text, text, text, text, text, text, text, numeric, numeric, text, numeric, text, jsonb, jsonb, numeric, integer, text, text) to anon, authenticated;
grant execute on function public.update_admin_product(uuid, text, text, text, text, text, text, text, numeric, numeric, text, numeric, text, jsonb, jsonb, numeric, integer, text, text) to anon, authenticated;
grant execute on function public.delete_admin_product(uuid, text, text, text) to anon, authenticated;

insert into storage.buckets (id, name, public)
values ('product-images', 'product-images', true)
on conflict (id) do update
set public = excluded.public;

drop policy if exists "Approved admins can upload product images" on storage.objects;
drop policy if exists "Approved admins can update product images" on storage.objects;
drop policy if exists "Approved admins can delete product images" on storage.objects;
drop policy if exists "Staff admin uploads can upload product images" on storage.objects;
drop policy if exists "Staff admin uploads can update product images" on storage.objects;
drop policy if exists "Staff admin uploads can delete product images" on storage.objects;

create policy "Staff admin uploads can upload product images"
  on storage.objects for insert
  to anon, authenticated
  with check (
    bucket_id = 'product-images'
    and name like 'products/%'
  );

create policy "Staff admin uploads can update product images"
  on storage.objects for update
  to anon, authenticated
  using (
    bucket_id = 'product-images'
    and name like 'products/%'
  )
  with check (
    bucket_id = 'product-images'
    and name like 'products/%'
  );

create policy "Staff admin uploads can delete product images"
  on storage.objects for delete
  to anon, authenticated
  using (
    bucket_id = 'product-images'
    and name like 'products/%'
  );
