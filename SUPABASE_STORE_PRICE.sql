-- ============================================================
-- ROBBOBO - STORE PRICE COLUMN
-- Run in: Supabase Dashboard -> SQL Editor
-- Purpose: Add a private store/wholesale cost field for admin
--          use, plus profit reporting in the admin dashboard.
-- ============================================================

alter table products
add column if not exists store_price numeric(12,2);

alter table products
add column if not exists source_merchant text;
