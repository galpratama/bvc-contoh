-- Test item 4: kuota 5 pesanan per slot dan RPC create_order.
-- Jalankan: supabase test db
--   (di mesin ini: docker exec -i supabase_db_ailene-coffee-preorder psql -U postgres < supabase/tests/04_create_order_test.sql)
-- Uji konkuren lewat HTTP ada di scripts/uji-konkuren-slot.mjs.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- Jam database dipatok ke 06.00 WIB hari ini (item 13: create_order menolak
-- slot lewat), supaya test bisa dijalankan kapan saja. Di-rollback di akhir.
create or replace function public.sekarang_wib() returns timestamp
language sql stable set search_path = '' as
$$ select date_trunc('day', now() at time zone 'Asia/Jakarta') + interval '6 hours' $$;

select plan(27);

-- Bersihkan pesanan hari ini supaya slot uji kosong (di-rollback di akhir).
delete from orders where tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date;
delete from nomor_pesanan_harian where tanggal = (now() at time zone 'Asia/Jakarta')::date;

create temp table menu_uji as
select
  (select id from menu_items where nama = 'Kopi Susu') as kopi_susu,
  (select id from menu_items where nama = 'Americano') as americano;
grant select on menu_uji to anon;

-- Helper: item 1 Kopi Susu dalam bentuk jsonb.
create function pg_temp.satu_kopi() returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('menu_item_id', kopi_susu, 'jumlah', 1))
  from menu_uji
$$;

select has_function('public', 'create_order', array['time without time zone', 'text', 'text', 'jsonb', 'uuid', 'text'],
  'fungsi create_order ada');
select is(public.kuota_per_slot(), 5, 'kuota per slot = 5');

-- ---------------------------------------------------------------------------
-- Kuota: 5 lolos, ke-6 ditolak slot_penuh. Nomor WA berbeda per pesanan
-- (item 16: satu pesanan aktif per nomor per slot).
-- ---------------------------------------------------------------------------
select lives_ok(format($$select create_order('08:00', 'Pelanggan %s', '08123456780%s', pg_temp.satu_kopi())$$, n, n),
  format('pesanan ke-%s di slot 08.00 diterima', n))
from generate_series(1, 5) n;

select throws_ok($$select create_order('08:00', 'Pelanggan 6', '081234567806', pg_temp.satu_kopi())$$,
  'P0001', 'slot_penuh', 'pesanan ke-6 di slot 08.00 ditolak slot_penuh');

select is((select count(*)::int from orders
           where jam_slot = '08:00' and tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date),
  5, 'slot 08.00 berisi tepat 5 pesanan');

select throws_ok($$
  insert into orders (nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
  values ('X-001', '08:00', 'Langsung', '081234567890', 0)
$$, 'P0001', 'slot_penuh', 'insert langsung (tanpa RPC) ke slot penuh juga ditolak');

create temp table pesanan_pindah as
select (create_order('08:15', 'Slot lain', '081234567890', pg_temp.satu_kopi()) ->> 'id')::uuid as id;
select ok((select id is not null from pesanan_pindah), 'slot lain tetap bisa dipesan');

select throws_ok($$
  update orders set jam_slot = '08:00' where id = (select id from pesanan_pindah)
$$, 'P0001', 'slot_penuh', 'memindahkan pesanan ke slot penuh ditolak');

-- ---------------------------------------------------------------------------
-- Harga dari database, bukan dari klien
-- ---------------------------------------------------------------------------
create temp table hasil_harga as
select create_order('09:00', '  Budi  ', '+6281234567890',
  jsonb_build_array(
    jsonb_build_object('menu_item_id', kopi_susu, 'jumlah', 2, 'harga', 1, 'harga_saat_pesan', 1),
    jsonb_build_object('menu_item_id', americano, 'jumlah', 1, 'harga', 1)
  )) as r
from menu_uji;

select is((select (r ->> 'total_harga')::int from hasil_harga), 70000,
  'total dari RPC = 2 x 25.000 + 20.000, harga palsu diabaikan');
select is((select total_harga from orders where id = (select (r ->> 'id')::uuid from hasil_harga)), 70000,
  'total_harga di tabel orders = 70.000');
select set_eq(
  $$select oi.menu_item_id, oi.jumlah, oi.harga_saat_pesan from order_items oi
    where oi.order_id = (select (r ->> 'id')::uuid from hasil_harga)$$,
  $$select id, case nama when 'Kopi Susu' then 2 else 1 end, harga from menu_items
    where nama in ('Kopi Susu', 'Americano')$$,
  'harga_saat_pesan = harga menu_items');
select is((select nama_pelanggan from orders where id = (select (r ->> 'id')::uuid from hasil_harga)), 'Budi',
  'nama di-trim');
select is((select tanggal_ambil from orders where id = (select (r ->> 'id')::uuid from hasil_harga)),
  (now() at time zone 'Asia/Jakarta')::date, 'tanggal_ambil = hari ini WIB');

-- Item duplikat digabung
select is((select (create_order('09:15', 'Dobel', '081234567890',
             jsonb_build_array(
               jsonb_build_object('menu_item_id', kopi_susu, 'jumlah', 1),
               jsonb_build_object('menu_item_id', kopi_susu, 'jumlah', 2)))
           -> 'items' -> 0 ->> 'jumlah')::int from menu_uji),
  3, 'item duplikat digabung jumlahnya');

-- Nomor pesanan berurutan per hari
select is((select array_agg(nomor_pesanan order by nomor_pesanan) from orders
           where jam_slot = '08:00' and tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date),
  array['A-001', 'A-002', 'A-003', 'A-004', 'A-005'], 'nomor pesanan A-001..A-005 berurutan');

-- ---------------------------------------------------------------------------
-- Input tidak valid: seluruh pesanan batal, tidak ada orders yatim
-- ---------------------------------------------------------------------------
create temp table jumlah_awal as select count(*)::int as n from orders;

select throws_ok($$
  select create_order('09:30', 'Palsu', '081234567890',
    jsonb_build_array(
      jsonb_build_object('menu_item_id', (select kopi_susu from menu_uji), 'jumlah', 1),
      jsonb_build_object('menu_item_id', 999999, 'jumlah', 1)))
$$, 'P0001', 'menu_tidak_valid', 'menu_item_id tidak ada ditolak menu_tidak_valid');

update menu_items set tersedia = false where nama = 'Americano';
select throws_ok($$
  select create_order('09:30', 'Habis', '081234567890',
    jsonb_build_array(jsonb_build_object('menu_item_id', (select americano from menu_uji), 'jumlah', 1)))
$$, 'P0001', 'menu_tidak_valid', 'menu tersedia = false ditolak');
update menu_items set tersedia = true where nama = 'Americano';

select throws_ok($$select create_order('09:30', 'Kosong', '081234567890', '[]'::jsonb)$$,
  'P0001', 'item_tidak_valid', 'items kosong ditolak');
select throws_ok($$
  select create_order('09:30', 'Nol', '081234567890',
    jsonb_build_array(jsonb_build_object('menu_item_id', (select kopi_susu from menu_uji), 'jumlah', 0)))
$$, 'P0001', 'item_tidak_valid', 'jumlah 0 ditolak');

select is((select count(*)::int from orders), (select n from jumlah_awal),
  'tidak ada baris orders yatim setelah pesanan gagal');
select is((select count(*)::int from orders o
           where not exists (select 1 from order_items oi where oi.order_id = o.id)
             and o.tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date),
  0, 'setiap pesanan hari ini punya order_items');

-- ---------------------------------------------------------------------------
-- Hak akses anon. Sejak item 16 create_order hanya untuk service_role
-- (Server Action), supaya batas anti-spam tidak bisa dilewati lewat REST.
-- ---------------------------------------------------------------------------
set local role anon;
select throws_ok($$select public.create_order('10:00', 'Anon', '081234567890', pg_temp.satu_kopi())$$,
  '42501', null, 'anon tidak bisa memanggil create_order');
select throws_ok($$
  insert into public.orders (nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
  values ('X-002', '10:15', 'Anon', '081234567890', 0)
$$, '42501', null, 'anon tidak bisa insert langsung ke orders');
reset role;

select * from finish();
rollback;
