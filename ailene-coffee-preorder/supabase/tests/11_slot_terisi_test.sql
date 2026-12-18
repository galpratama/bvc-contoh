-- Test item 11: slot_terisi_hari_ini() untuk halaman pelanggan.
-- Jalankan: supabase test db
--   (di mesin ini: docker exec -i supabase_db_ailene-coffee-preorder psql -U postgres < supabase/tests/11_slot_terisi_test.sql)
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- Jam database dipatok ke 06.00 WIB hari ini (item 13: create_order menolak
-- slot lewat), supaya test bisa dijalankan kapan saja. Di-rollback di akhir.
create or replace function public.sekarang_wib() returns timestamp
language sql stable set search_path = '' as
$$ select date_trunc('day', now() at time zone 'Asia/Jakarta') + interval '6 hours' $$;

select plan(13);

create temp table hari as
select (now() at time zone 'Asia/Jakarta')::date as ini;
grant select on hari to anon, authenticated;

-- Kosongkan pesanan hari ini dan kemarin (di-rollback di akhir).
delete from orders where tanggal_ambil in (select ini from hari union select ini - 1 from hari);

select has_function('public', 'slot_terisi_hari_ini', array[]::text[], 'fungsi slot_terisi_hari_ini ada');
select ok(not has_function_privilege('public', 'public.slot_terisi_hari_ini()', 'execute'),
  'PUBLIC tidak punya execute (hanya anon/authenticated)');

-- Kosong: terisi = {}.
set local role anon;
select is(slot_terisi_hari_ini() -> 'terisi', '{}'::jsonb, 'tanpa pesanan: terisi kosong');
select is((slot_terisi_hari_ini() ->> 'kuota')::int, 5, 'kuota = 5 (kuota_per_slot)');
select is((slot_terisi_hari_ini() ->> 'tanggal')::date, (select ini from hari), 'tanggal = hari ini WIB');
reset role;

-- 5 pesanan di 08:15 dan 2 di 09:00 hari ini, 4 di 08:15 kemarin.
insert into orders (nomor_pesanan, tanggal_ambil, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
select 'T-' || n, (select ini from hari), '08:15', 'Rahasia ' || n, '081234567890', 25000
from generate_series(1, 5) n;
insert into orders (nomor_pesanan, tanggal_ambil, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
select 'T-' || n, (select ini from hari), '09:00', 'Rahasia ' || n, '081234567890', 25000
from generate_series(6, 7) n;
insert into orders (nomor_pesanan, tanggal_ambil, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
select 'K-' || n, (select ini - 1 from hari), '08:15', 'Kemarin ' || n, '081234567890', 25000
from generate_series(1, 4) n;

set local role anon;
select is(count(*)::int, 0, 'anon tetap tidak bisa membaca orders (RLS)') from orders;
select is((slot_terisi_hari_ini() -> 'terisi' ->> '08:15')::int, 5, 'anon: slot 08:15 terisi 5 (penuh)');
select is((slot_terisi_hari_ini() -> 'terisi' ->> '09:00')::int, 2, 'anon: slot 09:00 terisi 2');
select is(slot_terisi_hari_ini() -> 'terisi', '{"08:15": 5, "09:00": 2}'::jsonb,
  'hanya pesanan hari ini yang dihitung (4 pesanan kemarin tidak ikut)');
select is((select array_agg(k order by k) from jsonb_object_keys(slot_terisi_hari_ini()) k),
  array['kuota', 'tanggal', 'terisi'], 'hasil hanya tanggal, kuota, terisi');
select ok(slot_terisi_hari_ini()::text !~ '(Rahasia|0812)', 'hasil tidak memuat nama atau nomor WhatsApp');
reset role;

set local role authenticated;
select is((slot_terisi_hari_ini() -> 'terisi' ->> '08:15')::int, 5, 'authenticated juga bisa memanggil');
reset role;

-- Slot yang diisi lewat create_order juga terhitung.
select create_order('10:00', 'Pelanggan', '081234567890',
  jsonb_build_array(jsonb_build_object('menu_item_id', (select id from menu_items where tersedia limit 1), 'jumlah', 1)));
select is((slot_terisi_hari_ini() -> 'terisi' ->> '10:00')::int, 1, 'pesanan dari create_order ikut terhitung');

select * from finish();
rollback;
