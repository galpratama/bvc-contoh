-- Test item 15: token halaman konfirmasi dan RPC lihat_pesanan.
-- Jalankan (di mesin ini):
--   docker exec -i supabase_db_ailene-coffee-preorder psql -U postgres < supabase/tests/15_konfirmasi_test.sql
-- Jam dipatok 06.00 WIB di dalam transaksi ini (di-rollback di akhir).
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(24);

delete from orders where tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date;
delete from nomor_pesanan_harian where tanggal = (now() at time zone 'Asia/Jakarta')::date;

create or replace function public.sekarang_wib() returns timestamp
  language sql stable set search_path = '' as
  $b$ select date_trunc('day', now() at time zone 'Asia/Jakarta') + interval '6 hours' $b$;

create function pg_temp.dua_item() returns jsonb language sql as $$
  select jsonb_build_array(
    jsonb_build_object('menu_item_id', (select id from public.menu_items where nama = 'Kopi Susu'), 'jumlah', 2),
    jsonb_build_object('menu_item_id', (select id from public.menu_items where nama = 'Americano'), 'jumlah', 1))
$$;
grant execute on function pg_temp.dua_item() to anon, service_role;

create temp table hasil (label text primary key, r jsonb);
grant insert, select on hasil to anon, service_role;

-- Skema
select has_column('public', 'orders', 'token_lihat', 'kolom orders.token_lihat ada');
select col_not_null('public', 'orders', 'token_lihat', 'token_lihat wajib ada');
select col_type_is('public', 'orders', 'token_lihat', 'uuid', 'token_lihat bertipe uuid');
select col_is_unique('public', 'orders', 'token_lihat', 'token_lihat unik');
select is((select count(*)::int from orders where token_lihat is null), 0, 'semua pesanan lama punya token');

-- create_order mengembalikan token, kunci sama -> token sama. Dipanggil
-- sebagai service_role (Server Action, item 16).
set local role service_role;
insert into hasil select 'a', create_order('08:00', 'Uji Konfirmasi A', '081234567890', pg_temp.dua_item(),
  'aaaaaaaa-0000-4000-8000-000000000001');
insert into hasil select 'a_ulang', create_order('08:00', 'Uji Konfirmasi A', '081234567890', pg_temp.dua_item(),
  'aaaaaaaa-0000-4000-8000-000000000001');
insert into hasil select 'b', create_order('08:15', 'Uji Konfirmasi B', '081298765432', pg_temp.dua_item());
reset role;

select ok((select (r ->> 'token') ~ '^[0-9a-f-]{36}$' from hasil where label = 'a'), 'create_order mengembalikan token uuid');
select is((select r ->> 'token' from hasil where label = 'a_ulang'), (select r ->> 'token' from hasil where label = 'a'),
  'kunci sama (retry) mengembalikan token yang sama');
select isnt((select r ->> 'token' from hasil where label = 'b'), (select r ->> 'token' from hasil where label = 'a'),
  'pesanan berbeda punya token berbeda');
select is((select token_lihat::text from orders where id = (select (r ->> 'id')::uuid from hasil where label = 'a')),
  (select r ->> 'token' from hasil where label = 'a'), 'token di hasil = orders.token_lihat');
select isnt((select r ->> 'token' from hasil where label = 'a'), 'aaaaaaaa-0000-4000-8000-000000000001',
  'token bukan kunci_kirim dari klien');

-- lihat_pesanan sebagai anon
set local role anon;
insert into hasil select 'lihat_a', lihat_pesanan((select (r ->> 'token')::uuid from hasil where label = 'a'));
insert into hasil select 'lihat_acak', lihat_pesanan(gen_random_uuid());
insert into hasil select 'lihat_null', lihat_pesanan(null);
reset role;

select is((select r ->> 'nomor_pesanan' from hasil where label = 'lihat_a'),
  (select nomor_pesanan from orders where nama_pelanggan = 'Uji Konfirmasi A'), 'nomor pesanan cocok');
select is((select r ->> 'jam_slot' from hasil where label = 'lihat_a'), '08:00', 'jam ambil cocok');
select is((select (r ->> 'tanggal_ambil')::date from hasil where label = 'lihat_a'),
  (now() at time zone 'Asia/Jakarta')::date, 'tanggal ambil hari ini');
select is((select (r ->> 'total_harga')::int from hasil where label = 'lihat_a'),
  (select total_harga from orders where nama_pelanggan = 'Uji Konfirmasi A'), 'total cocok dengan orders');
select is((select (r ->> 'total_harga')::int from hasil where label = 'lihat_a'),
  (select sum(oi.jumlah * oi.harga_saat_pesan)::int from order_items oi join orders o on o.id = oi.order_id
   where o.nama_pelanggan = 'Uji Konfirmasi A'), 'total = jumlah item x harga saat pesan');
select is((select jsonb_array_length(r -> 'items') from hasil where label = 'lihat_a'), 2, '2 baris item');
select is((select string_agg((i ->> 'jumlah') || 'x' || (i ->> 'nama'), ', ' order by i ->> 'nama')
           from hasil, jsonb_array_elements(r -> 'items') i where label = 'lihat_a'),
  '1xAmericano, 2xKopi Susu', 'rincian item dan jumlah cocok');
select ok((select not (r ?| array['nama_pelanggan', 'nomor_whatsapp', 'id', 'token', 'kunci_kirim'])
           from hasil where label = 'lihat_a'), 'hasil tanpa nama, WA, id, token, kunci');
select ok((select r::text !~ 'Uji Konfirmasi|6281234567890' from hasil where label = 'lihat_a'),
  'nama dan nomor WA tidak muncul di mana pun dalam hasil');
select ok((select r is null from hasil where label = 'lihat_acak'), 'token acak -> null');
select ok((select r is null from hasil where label = 'lihat_null'), 'token null -> null');

-- Anon tetap tidak bisa membaca orders langsung, dan tidak bisa memanggil
-- hasil_create_order (yang mencari berdasarkan id).
set local role anon;
select is((select count(*)::int from orders), 0, 'anon: select orders tetap 0 baris');
select throws_ok(format('select hasil_create_order(%L::uuid)', (select r ->> 'id' from hasil where label = 'a')),
  '42501', null, 'anon tidak bisa eksekusi hasil_create_order');
reset role;
select is((select has_function_privilege('anon', 'public.lihat_pesanan(uuid)', 'execute')), true,
  'anon boleh eksekusi lihat_pesanan');

select * from finish();
rollback;
