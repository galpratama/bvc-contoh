-- Test item 16: anti-spam dasar (PRD bagian 8).
--   - Maksimal 3 pesanan per sumber (p_sumber = hash IP) per 10 menit.
--   - Satu pesanan aktif per nomor WhatsApp per slot.
--   - create_order hanya bisa dipanggil service_role (Server Action).
-- Jalankan: docker exec -i supabase_db_ailene-coffee-preorder psql -U postgres < supabase/tests/16_anti_spam_test.sql
-- Jam database dipatok ke 06.00 WIB hari ini, semua di-rollback di akhir.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

create or replace function public.sekarang_wib() returns timestamp
language sql stable set search_path = '' as
$$ select date_trunc('day', now() at time zone 'Asia/Jakarta') + interval '6 hours' $$;

select plan(29);

delete from orders where tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date;
delete from nomor_pesanan_harian where tanggal = (now() at time zone 'Asia/Jakarta')::date;

create function pg_temp.satu_kopi() returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object(
    'menu_item_id', (select id from public.menu_items where nama = 'Kopi Susu'), 'jumlah', 1))
$$;
grant execute on function pg_temp.satu_kopi() to anon, authenticated, service_role;

create temp table hasil (label text primary key, r jsonb);
grant insert, select on hasil to service_role;

-- ---------------------------------------------------------------------------
-- Skema dan hak akses
-- ---------------------------------------------------------------------------
select has_column('public', 'orders', 'sumber_kirim', 'kolom orders.sumber_kirim ada');
select has_function('public', 'create_order',
  array['time without time zone', 'text', 'text', 'jsonb', 'uuid', 'text'], 'create_order 6 argumen');
select hasnt_function('public', 'create_order',
  array['time without time zone', 'text', 'text', 'jsonb', 'uuid'], 'versi 5 argumen sudah dihapus');
select is(batas_pesanan_per_sumber(), 3, 'batas per sumber = 3');
select is(jendela_batas_sumber(), interval '10 minutes', 'jendela batas = 10 menit');
select ok(not has_function_privilege('anon', 'public.create_order(time,text,text,jsonb,uuid,text)', 'execute'),
  'anon tidak punya hak execute create_order');
select ok(not has_function_privilege('authenticated', 'public.create_order(time,text,text,jsonb,uuid,text)', 'execute'),
  'authenticated tidak punya hak execute create_order');
select ok(has_function_privilege('service_role', 'public.create_order(time,text,text,jsonb,uuid,text)', 'execute'),
  'service_role punya hak execute create_order');

set local role anon;
select throws_ok($$select public.create_order('09:00', 'Anon', '081234567890', pg_temp.satu_kopi(), null, 'x')$$,
  '42501', null, 'anon memanggil create_order langsung ditolak');
reset role;
set local role authenticated;
select throws_ok($$select public.create_order('09:00', 'Auth', '081234567890', pg_temp.satu_kopi(), null, 'x')$$,
  '42501', null, 'authenticated memanggil create_order langsung ditolak');
reset role;

-- ---------------------------------------------------------------------------
-- Batas per sumber: 3 lolos, ke-4 terlalu_sering, sumber lain tetap lolos
-- ---------------------------------------------------------------------------
set local role service_role;
insert into hasil
select 'a' || n,
       create_order('08:00', 'Sumber A ' || n, '08123400000' || n, pg_temp.satu_kopi(),
                    ('aaaaaaaa-0000-4000-8000-00000000000' || n)::uuid, 'sumber-a')
from generate_series(1, 3) n;
reset role;
select is((select count(*)::int from orders where sumber_kirim = 'sumber-a'), 3, 'sumber A: 3 pesanan tersimpan');

set local role service_role;
select throws_ok($$select create_order('08:15', 'Sumber A 4', '081234000004', pg_temp.satu_kopi(),
                    'aaaaaaaa-0000-4000-8000-000000000004', 'sumber-a')$$,
  'P0001', 'terlalu_sering', 'sumber A: pesanan ke-4 dalam 10 menit ditolak terlalu_sering');
-- Retry pesanan yang sudah ada (kunci sama) tidak kena batas.
select is((select create_order('08:00', 'Sumber A 1', '081234000001', pg_temp.satu_kopi(),
             'aaaaaaaa-0000-4000-8000-000000000001', 'sumber-a')),
  (select r from hasil where label = 'a1'), 'sumber A: retry kunci lama tetap mengembalikan pesanan yang sama');
select lives_ok($$insert into hasil select 'b1', create_order('08:15', 'Sumber B', '081234000005', pg_temp.satu_kopi(),
                    null, 'sumber-b')$$,
  'sumber B (IP lain) tetap berhasil');
select lives_ok($$insert into hasil select 'tanpa_sumber', create_order('08:15', 'Tanpa sumber', '081234000006',
                    pg_temp.satu_kopi())$$,
  'p_sumber null (pemanggil tepercaya) tidak kena batas');
select throws_ok($$select create_order('08:15', 'Panjang', '081234000007', pg_temp.satu_kopi(), null, repeat('x', 129))$$,
  'P0001', 'sumber_tidak_valid', 'p_sumber lebih dari 128 karakter ditolak');
reset role;

select is((select count(*)::int from orders where sumber_kirim = 'sumber-a'), 3, 'sumber A tetap 3 baris');

-- Setelah 10 menit berlalu (dibuat_pada dimundurkan), sumber A boleh lagi.
update orders set dibuat_pada = now() - interval '9 minutes 59 seconds' where nama_pelanggan = 'Sumber A 1';
set local role service_role;
select throws_ok($$select create_order('08:15', 'Sumber A 4', '081234000004', pg_temp.satu_kopi(), null, 'sumber-a')$$,
  'P0001', 'terlalu_sering', 'sumber A: masih ditolak saat pesanan tertua baru 9:59 menit');
reset role;
update orders set dibuat_pada = now() - interval '10 minutes 1 second' where nama_pelanggan = 'Sumber A 1';
set local role service_role;
select lives_ok($$select create_order('08:15', 'Sumber A 4', '081234000004', pg_temp.satu_kopi(), null, 'sumber-a')$$,
  'sumber A: boleh lagi setelah pesanan tertua lewat 10 menit');
select throws_ok($$select create_order('08:30', 'Sumber A 5', '081234000008', pg_temp.satu_kopi(), null, 'sumber-a')$$,
  'P0001', 'terlalu_sering', 'sumber A: kembali penuh (3 dalam 10 menit terakhir)');
reset role;

-- ---------------------------------------------------------------------------
-- Satu pesanan aktif per nomor WhatsApp per slot
-- ---------------------------------------------------------------------------
set local role service_role;
insert into hasil select 'wa1', create_order('09:00', 'WA Satu', '081277770000', pg_temp.satu_kopi(), null, 'sumber-c');
select throws_ok($$select create_order('09:00', 'WA Dua', '081277770000', pg_temp.satu_kopi(), null, 'sumber-d')$$,
  'P0001', 'nomor_sudah_pesan', 'nomor sama di slot sama (sumber lain) ditolak nomor_sudah_pesan');
select throws_ok($$select create_order('09:00', 'WA +62', '+62 812-7777-0000', pg_temp.satu_kopi(), null, 'sumber-d')$$,
  'P0001', 'nomor_sudah_pesan', 'format +62 dengan spasi dianggap nomor yang sama');
select lives_ok($$select create_order('09:15', 'WA Slot lain', '081277770000', pg_temp.satu_kopi(), null, 'sumber-d')$$,
  'nomor sama di slot lain berhasil');
select lives_ok($$select create_order('09:00', 'WA Beda', '081277771111', pg_temp.satu_kopi(), null, 'sumber-d')$$,
  'nomor lain di slot sama berhasil');
reset role;

-- Pesanan berstatus disiapkan masih aktif; selesai tidak lagi menghalangi.
update orders set status = 'disiapkan' where nama_pelanggan = 'WA Satu';
set local role service_role;
select throws_ok($$select create_order('09:00', 'WA Lagi', '081277770000', pg_temp.satu_kopi(), null, 'sumber-e')$$,
  'P0001', 'nomor_sudah_pesan', 'pesanan berstatus disiapkan masih menghalangi');
reset role;
update orders set status = 'selesai' where nama_pelanggan = 'WA Satu';
set local role service_role;
select lives_ok($$select create_order('09:00', 'WA Lagi', '081277770000', pg_temp.satu_kopi(), null, 'sumber-e')$$,
  'setelah pesanan pertama selesai, nomor sama boleh pesan lagi di slot itu');
reset role;

-- Pesanan yang ditolak anti-spam tidak menaikkan nomor harian dan tidak
-- membuat baris: jumlah pesanan hari ini sesuai yang lolos saja.
select is((select count(*)::int from orders where tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date),
  10, 'hanya pesanan yang lolos yang tersimpan (10 baris)');
select is((select terakhir from nomor_pesanan_harian where tanggal = (now() at time zone 'Asia/Jakarta')::date),
  10, 'nomor harian = jumlah pesanan yang lolos');

-- Urutan cek: slot penuh tetap dilaporkan slot_penuh, bukan nomor_sudah_pesan.
set local role service_role;
select create_order('10:00', 'Penuh ' || n, '0812555500' || lpad(n::text, 2, '0'), pg_temp.satu_kopi())
from generate_series(1, 5) n;
select throws_ok($$select create_order('10:00', 'Penuh 1 lagi', '081255550001', pg_temp.satu_kopi(), null, 'sumber-f')$$,
  'P0001', 'slot_penuh', 'slot penuh dilaporkan slot_penuh');
reset role;

select * from finish();
rollback;
