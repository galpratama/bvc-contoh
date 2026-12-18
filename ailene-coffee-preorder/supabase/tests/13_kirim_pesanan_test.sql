-- Test item 13: create_order menolak slot lewat (jam database) dan idempoten
-- terhadap p_kunci (ketukan ganda / retry hanya membuat 1 pesanan).
-- Jalankan: supabase test db
--   (di mesin ini: docker exec -i supabase_db_ailene-coffee-preorder psql -U postgres < supabase/tests/13_kirim_pesanan_test.sql)
-- Jam dipalsukan dengan create or replace public.sekarang_wib() di dalam
-- transaksi ini (di-rollback di akhir).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;
-- Sejak item 16 create_order hanya untuk service_role (Server Action), dan
-- satu nomor WA hanya boleh punya satu pesanan aktif per slot, jadi tiap
-- panggilan memakai nomor berbeda.

select plan(27);

-- Supaya tidak bergantung pada data hari ini (di-rollback).
delete from orders where tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date;
delete from nomor_pesanan_harian where tanggal = (now() at time zone 'Asia/Jakarta')::date;

create function pg_temp.atur_jam(p_jam text) returns void language plpgsql as $f$
begin
  execute format($sql$
    create or replace function public.sekarang_wib() returns timestamp
    language sql stable set search_path = '' as
    $b$ select date_trunc('day', now() at time zone 'Asia/Jakarta') + time %L $b$
  $sql$, p_jam);
end;
$f$;

create function pg_temp.dua_item() returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('menu_item_id', (select id from public.menu_items where nama = 'Kopi Susu'), 'jumlah', 2),
    jsonb_build_object('menu_item_id', (select id from public.menu_items where nama = 'Americano'), 'jumlah', 1))
$$;
grant execute on function pg_temp.dua_item() to anon, service_role;

create temp table hasil (label text primary key, r jsonb);
grant insert, select on hasil to anon, service_role;

select has_function('public', 'sekarang_wib', 'fungsi sekarang_wib ada');
select has_column('public', 'orders', 'kunci_kirim', 'kolom orders.kunci_kirim ada');

-- ---------------------------------------------------------------------------
-- Slot lewat (aturan sama dengan slotSudahLewat di lib/waktu.ts)
-- ---------------------------------------------------------------------------
select pg_temp.atur_jam('08:05');
set local role service_role;
select throws_ok($$select create_order('08:15', 'Lewat', '081200000001', pg_temp.dua_item())$$,
  'P0001', 'slot_lewat', 'pukul 08.05: slot 08.15 ditolak slot_lewat (<= sekarang + 15)');
select throws_ok($$select create_order('07:00', 'Lewat', '081200000002', pg_temp.dua_item())$$,
  'P0001', 'slot_lewat', 'pukul 08.05: slot 07.00 ditolak slot_lewat');
select lives_ok($$insert into hasil select 'slot_0830', create_order('08:30', 'Buka', '081200000003', pg_temp.dua_item())$$,
  'pukul 08.05: slot 08.30 diterima');
reset role;

select pg_temp.atur_jam('08:15:59');
set local role service_role;
select throws_ok($$select create_order('08:30', 'Batas', '081200000004', pg_temp.dua_item())$$,
  'P0001', 'slot_lewat', 'pukul 08.15:59: slot 08.30 ditolak (detik diabaikan, batas inklusif)');
reset role;

select pg_temp.atur_jam('08:14:59');
set local role service_role;
select lives_ok($$select create_order('08:30', 'Batas', '081200000005', pg_temp.dua_item())$$,
  'pukul 08.14:59: slot 08.30 masih diterima');
reset role;

select pg_temp.atur_jam('23:50');
set local role service_role;
select throws_ok($$select create_order('07:00', 'Malam', '081200000006', pg_temp.dua_item())$$,
  'P0001', 'slot_lewat', 'pukul 23.50: slot 07.00 ditolak (tidak wrap ke pagi)');
reset role;

select pg_temp.atur_jam('00:30');
set local role service_role;
select lives_ok($$select create_order('07:00', 'Pagi buta', '081200000007', pg_temp.dua_item())$$,
  'pukul 00.30: slot 07.00 diterima');
select throws_ok($$select create_order('11:00', 'Di luar', '081200000008', pg_temp.dua_item())$$,
  'P0001', 'slot_tidak_valid', 'slot 11.00 ditolak slot_tidak_valid');
select throws_ok($$select create_order('08:10', 'Di luar', '081200000009', pg_temp.dua_item())$$,
  'P0001', 'slot_tidak_valid', 'slot 08.10 (bukan kelipatan 15) ditolak slot_tidak_valid');
select throws_ok($$select create_order(null, 'Null', '081200000010', pg_temp.dua_item())$$,
  'P0001', 'slot_tidak_valid', 'slot null ditolak slot_tidak_valid');
reset role;

-- ---------------------------------------------------------------------------
-- Data pesanan dari create_order
-- ---------------------------------------------------------------------------
select is((select r ->> 'status' from hasil where label = 'slot_0830'), 'baru', 'status hasil = baru');
select is((select (r ->> 'total_harga')::int from hasil where label = 'slot_0830'),
  (select 2 * harga from menu_items where nama = 'Kopi Susu') + (select harga from menu_items where nama = 'Americano'),
  'total = 2 Kopi Susu + 1 Americano dari harga database');
select is((select jsonb_array_length(r -> 'items') from hasil where label = 'slot_0830'), 2, 'hasil berisi 2 item');
select ok((select (r -> 'items' -> 0) ? 'nama' from hasil where label = 'slot_0830'), 'item hasil membawa nama menu');
select ok((select not (r ? 'nama_pelanggan') and not (r ? 'nomor_whatsapp') and not (r ? 'kunci_kirim')
           from hasil where label = 'slot_0830'), 'hasil tanpa nama/WA/kunci');
select is((select o.tanggal_ambil from orders o join hasil h on h.label = 'slot_0830' and o.id = (h.r ->> 'id')::uuid),
  (now() at time zone 'Asia/Jakarta')::date, 'tanggal ambil = hari ini WIB');
select is((select count(*)::int from order_items oi join hasil h on h.label = 'slot_0830' and oi.order_id = (h.r ->> 'id')::uuid),
  2, '2 baris order_items tersimpan');

-- ---------------------------------------------------------------------------
-- Idempotensi p_kunci
-- ---------------------------------------------------------------------------
select pg_temp.atur_jam('06:00');
create temp table hitung as
select (select count(*) from orders) as orders_awal,
       (select terakhir from nomor_pesanan_harian where tanggal = (now() at time zone 'Asia/Jakarta')::date) as nomor_awal;

set local role service_role;
insert into hasil select 'kunci_1', create_order('09:00', 'Dobel', '081200000011', pg_temp.dua_item(),
  'a1111111-1111-4111-8111-111111111111');
insert into hasil select 'kunci_1_ulang', create_order('09:00', 'Dobel', '081200000012', pg_temp.dua_item(),
  'a1111111-1111-4111-8111-111111111111');
-- Retry dengan isi berbeda (misalnya slot lain) tetap mengembalikan pesanan pertama.
insert into hasil select 'kunci_1_beda', create_order('09:15', 'Dobel lain', '081200000013', '[]'::jsonb,
  'a1111111-1111-4111-8111-111111111111');
reset role;

select is((select r from hasil where label = 'kunci_1_ulang'), (select r from hasil where label = 'kunci_1'),
  'kunci sama: hasil identik (id dan nomor sama)');
select is((select r from hasil where label = 'kunci_1_beda'), (select r from hasil where label = 'kunci_1'),
  'kunci sama dengan isi berbeda: tetap pesanan pertama');
select is((select count(*) from orders), (select orders_awal + 1 from hitung), 'kunci sama 3x: hanya 1 baris orders baru');
select is((select terakhir from nomor_pesanan_harian where tanggal = (now() at time zone 'Asia/Jakarta')::date),
  (select nomor_awal + 1 from hitung), 'nomor pesanan hanya naik 1');
select is((select count(*)::int from orders where kunci_kirim = 'a1111111-1111-4111-8111-111111111111'), 1,
  'kunci tersimpan di 1 baris');

set local role service_role;
insert into hasil select 'kunci_2', create_order('09:00', 'Lain', '081200000014', pg_temp.dua_item(),
  'b2222222-2222-4222-8222-222222222222');
insert into hasil select 'tanpa_kunci', create_order('09:00', 'Tanpa kunci', '081200000015', pg_temp.dua_item());
reset role;

select isnt((select r ->> 'id' from hasil where label = 'kunci_2'), (select r ->> 'id' from hasil where label = 'kunci_1'),
  'kunci berbeda: pesanan baru');
select ok((select r ->> 'id' from hasil where label = 'tanpa_kunci') is not null, 'tanpa kunci tetap bisa memesan');

-- Kunci yang sudah dipakai tidak bisa dipakai untuk menembus kuota: slot
-- 09:00 sekarang berisi 3, tambah 2 -> penuh, pesanan berikutnya ditolak.
set local role service_role;
select create_order('09:00', 'Isi', '0812000099' || lpad(n::text, 2, '0'), pg_temp.dua_item()) from generate_series(1, 2) n;
select throws_ok($$select create_order('09:00', 'Ke-6', '081200000016', pg_temp.dua_item(), 'c3333333-3333-4333-8333-333333333333')$$,
  'P0001', 'slot_penuh', 'kunci baru di slot penuh tetap ditolak slot_penuh');
reset role;

select * from finish();
rollback;
