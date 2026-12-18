-- Test item 19: publication Realtime untuk pesanan baru.
-- Jalankan: supabase test db
--   (di mesin ini: docker exec -i supabase_db_ailene-coffee-preorder psql -U postgres < supabase/tests/19_realtime_test.sql)
-- Uji event sungguhan (admin menerima, anon/non-admin tidak) ada di
-- scripts/uji-realtime.mjs, karena pemeriksaan RLS Realtime terjadi di server
-- Realtime, bukan di Postgres.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(8);

select ok(exists (select 1 from pg_publication where pubname = 'supabase_realtime'),
  'publication supabase_realtime ada');
select ok(exists (select 1 from pg_publication_tables
                  where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = 'orders'),
  'orders ada di publication supabase_realtime');
select is((select count(*)::int from pg_publication_tables
           where pubname = 'supabase_realtime' and schemaname = 'public'
             and tablename in ('order_items', 'admin_users', 'menu_items', 'nomor_pesanan_harian')),
  0, 'tabel lain (order_items, admin_users, menu_items, nomor_pesanan_harian) tidak ikut publication');

-- Realtime menyaring event INSERT/UPDATE dengan RLS subscriber. Pastikan
-- dasar penyaringan itu tetap ada.
select ok((select relrowsecurity from pg_class where oid = 'public.orders'::regclass),
  'RLS orders aktif');
select is((select count(*)::int from pg_policies
           where schemaname = 'public' and tablename = 'orders' and cmd in ('SELECT', 'ALL')
             and 'anon' = any (roles)),
  0, 'tidak ada policy select orders untuk anon');
select is((select qual from pg_policies
           where schemaname = 'public' and tablename = 'orders' and policyname = 'orders_select_admin'),
  '( SELECT is_admin() AS is_admin)', 'policy select orders untuk authenticated hanya admin');

-- Event DELETE tidak disaring RLS; dengan replica identity default payload
-- hanya primary key. Klien tidak punya hak delete.
select is((select relreplident from pg_class where oid = 'public.orders'::regclass),
  'd'::"char", 'replica identity orders = default (payload DELETE hanya id)');
select ok(not has_table_privilege('anon', 'public.orders', 'DELETE')
          and not has_table_privilege('authenticated', 'public.orders', 'DELETE'),
  'anon/authenticated tidak bisa delete orders');

select * from finish();
rollback;
