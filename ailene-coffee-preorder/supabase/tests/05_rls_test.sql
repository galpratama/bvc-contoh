-- Test item 5: Row Level Security dan grant tabel.
-- Jalankan: supabase test db
--   (di mesin ini: docker exec -i supabase_db_ailene-coffee-preorder psql -U postgres < supabase/tests/05_rls_test.sql)
-- Uji lewat REST (publishable key + login) ada di scripts/uji-rls.mjs.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- Jam database dipatok ke 06.00 WIB hari ini (item 13: create_order menolak
-- slot lewat), supaya test bisa dijalankan kapan saja. Di-rollback di akhir.
create or replace function public.sekarang_wib() returns timestamp
language sql stable set search_path = '' as
$$ select date_trunc('day', now() at time zone 'Asia/Jakarta') + interval '6 hours' $$;

select plan(36);

-- ---------------------------------------------------------------------------
-- Data uji (di-rollback di akhir)
-- ---------------------------------------------------------------------------
delete from orders where tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date;
delete from nomor_pesanan_harian where tanggal = (now() at time zone 'Asia/Jakarta')::date;

insert into menu_items (nama, harga, tersedia, urutan_tampil)
values ('Menu Habis Uji', 10000, false, 999);

-- Dua user: admin (Rina) dan authenticated biasa.
insert into auth.users (id, instance_id, aud, role, email)
values
  ('00000000-0000-0000-0000-00000000aaaa', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'admin-uji@example.test'),
  ('00000000-0000-0000-0000-00000000bbbb', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'bukan-admin@example.test');
insert into admin_users (user_id) values ('00000000-0000-0000-0000-00000000aaaa');

create temp table uji as
select (public.create_order('08:00', 'Pelanggan Uji', '081234567890',
          jsonb_build_array(jsonb_build_object(
            'menu_item_id', (select id from menu_items where nama = 'Kopi Susu'),
            'jumlah', 2)))->>'id')::uuid as order_id;
grant select on uji to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Struktur
-- ---------------------------------------------------------------------------
select ok((select bool_and(c.relrowsecurity) from pg_class c
           where c.oid in ('public.menu_items'::regclass, 'public.orders'::regclass,
                           'public.order_items'::regclass, 'public.nomor_pesanan_harian'::regclass,
                           'public.admin_users'::regclass)),
  'RLS aktif di semua tabel public');
select policies_are('public', 'orders', array['orders_select_admin', 'orders_update_admin'],
  'policy orders hanya select dan update admin');
select policies_are('public', 'order_items', array['order_items_select_admin'],
  'policy order_items hanya select admin');
select policies_are('public', 'menu_items', array['menu_items_select'],
  'policy menu_items hanya select');

-- ---------------------------------------------------------------------------
-- anon (publishable key tanpa login)
-- ---------------------------------------------------------------------------
set local role anon;
set local request.jwt.claims = '{"role": "anon"}';

select is((select count(*)::int from orders), 0, 'anon: select orders = 0 baris');
select is((select count(*)::int from order_items), 0, 'anon: select order_items = 0 baris');
select is((select count(*)::int from menu_items where not tersedia), 0,
  'anon: menu tidak tersedia tidak terlihat');
select is((select count(*)::int from menu_items), 7, 'anon: 7 menu tersedia terlihat');
select throws_ok($$update orders set status = 'selesai'$$, '42501', null,
  'anon: update orders ditolak');
select throws_ok($$delete from orders$$, '42501', null, 'anon: delete orders ditolak');
select throws_ok($$
  insert into orders (nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
  values ('X-001', '09:00', 'Anon', '081234567890', 0)
$$, '42501', null, 'anon: insert langsung ke orders ditolak');
select throws_ok($$delete from order_items$$, '42501', null, 'anon: delete order_items ditolak');
select throws_ok($$update menu_items set harga = 1$$, '42501', null, 'anon: update menu_items ditolak');
select throws_ok($$select * from nomor_pesanan_harian$$, '42501', null,
  'anon: nomor_pesanan_harian ditolak');
select throws_ok($$select * from admin_users$$, '42501', null, 'anon: admin_users ditolak');
select throws_ok($$insert into admin_users (user_id) values ('00000000-0000-0000-0000-00000000bbbb')$$,
  '42501', null, 'anon: tidak bisa mendaftarkan diri jadi admin');
select is(public.is_admin(), false, 'anon: is_admin() = false');
-- Item 16: create_order hanya untuk service_role (Server Action dengan
-- secret key), supaya batas anti-spam tidak bisa dilewati lewat REST.
select throws_ok($$select public.create_order('09:00', 'Anon', '081234567890',
  jsonb_build_array(jsonb_build_object('menu_item_id',
    (select id from menu_items where nama = 'Americano'), 'jumlah', 1)))$$,
  '42501', null, 'anon: create_order ditolak (hanya service_role sejak item 16)');
select is((select count(*)::int from orders), 0, 'anon: pesanan sendiri pun tidak terbaca');
reset role;

-- ---------------------------------------------------------------------------
-- authenticated bukan admin
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000bbbb", "role": "authenticated"}';

select is(public.is_admin(), false, 'non-admin: is_admin() = false');
select is((select count(*)::int from orders), 0, 'non-admin: select orders = 0 baris');
select is((select count(*)::int from order_items), 0, 'non-admin: select order_items = 0 baris');
select is((select count(*)::int from menu_items where not tersedia), 0,
  'non-admin: menu tidak tersedia tidak terlihat');
select is_empty($$update orders set status = 'disiapkan' returning id$$,
  'non-admin: update status tidak mengenai baris');
select throws_ok($$select * from admin_users$$, '42501', null, 'non-admin: admin_users ditolak');
reset role;

-- ---------------------------------------------------------------------------
-- admin (Rina)
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-00000000aaaa", "role": "authenticated"}';

select is(public.is_admin(), true, 'admin: is_admin() = true');
-- Hanya pesanan hari ini (data hari lain bisa ada di database lokal). Sejak
-- item 16 anon tidak membuat pesanan, jadi hanya pesanan `uji` (1 item).
select is((select count(*)::int from orders where tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date),
  1, 'admin: select orders mengembalikan data');
select is((select count(*)::int from order_items oi join orders o on o.id = oi.order_id
           where o.tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date),
  1, 'admin: select order_items mengembalikan data');
select is((select count(*)::int from menu_items where not tersedia), 1,
  'admin: menu tidak tersedia ikut terlihat');
select results_eq($$update orders set status = 'disiapkan' where id = (select order_id from uji) returning status::text$$,
  array['disiapkan'], 'admin: update status berhasil');
select throws_ok($$update orders set total_harga = 1 where id = (select order_id from uji)$$,
  '42501', null, 'admin: update kolom selain status ditolak');
select throws_ok($$update orders set jam_slot = '09:00' where id = (select order_id from uji)$$,
  '42501', null, 'admin: pindah slot dari klien ditolak');
select throws_ok($$delete from orders where id = (select order_id from uji)$$,
  '42501', null, 'admin: delete orders ditolak');
select throws_ok($$update order_items set jumlah = 9$$, '42501', null,
  'admin: update order_items ditolak');
select throws_ok($$update menu_items set harga = 1$$, '42501', null,
  'admin: update menu_items ditolak');
reset role;

select is((select status::text from orders where id = (select order_id from uji)), 'disiapkan',
  'status tersimpan setelah update admin');

select * from finish();
rollback;
