-- Test item 12: nomor WhatsApp selalu disimpan sebagai 628... di semua jalur.
-- Jalankan: supabase test db
--   (di mesin ini: docker exec -i supabase_db_ailene-coffee-preorder psql -U postgres < supabase/tests/12_nomor_whatsapp_test.sql)
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

-- Jam database dipatok ke 06.00 WIB hari ini (item 13: create_order menolak
-- slot lewat), supaya test bisa dijalankan kapan saja. Di-rollback di akhir.
create or replace function public.sekarang_wib() returns timestamp
language sql stable set search_path = '' as
$$ select date_trunc('day', now() at time zone 'Asia/Jakarta') + interval '6 hours' $$;

select plan(16);

-- Supaya tidak bergantung pada slot yang sudah terisi hari ini (di-rollback).
delete from orders where tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date;

create function pg_temp.satu_kopi() returns jsonb language sql as $$
  select jsonb_build_array(jsonb_build_object('menu_item_id',
    (select id from public.menu_items where nama = 'Kopi Susu'), 'jumlah', 1))
$$;
grant execute on function pg_temp.satu_kopi() to anon;

-- Fungsi normalisasi (aturan sama dengan lib/pelanggan.ts).
select is(normalisasi_nomor_whatsapp('081234567890'), '6281234567890', '08... -> 628...');
select is(normalisasi_nomor_whatsapp('6281234567890'), '6281234567890', '628... tetap');
select is(normalisasi_nomor_whatsapp('+6281234567890'), '6281234567890', '+628... -> 628...');
select is(normalisasi_nomor_whatsapp('+62 812-3456-7890'), '6281234567890', 'spasi dan tanda hubung dibuang');
select is(normalisasi_nomor_whatsapp('0712345678'), '0712345678', '07... tidak diubah (nanti ditolak constraint)');
select is(normalisasi_nomor_whatsapp('08123456789012'), '08123456789012', '14 digit tidak diubah');

-- create_order sebagai service_role (jalur Server Action sejak item 16;
-- anon tidak bisa lagi memanggil create_order).
set local role anon;
select is((select o.nomor_whatsapp from public.orders o where false), null, 'anon tetap tidak membaca orders');
create temp table hasil (r jsonb);
reset role;
grant insert, select on hasil to service_role;
set local role service_role;
-- Slot berbeda: satu pesanan aktif per nomor per slot (item 16).
insert into hasil select public.create_order('08:00', 'Anon 08', '081234567890', pg_temp.satu_kopi());
insert into hasil select public.create_order('08:30', 'Anon +628', '+6281234567890', pg_temp.satu_kopi());
insert into hasil select public.create_order('08:45', 'Anon spasi', '0812-3456-7890', pg_temp.satu_kopi());
select throws_ok($$select public.create_order('08:15', 'Anon 07', '0712345678', pg_temp.satu_kopi())$$,
  '23514', null, 'create_order dengan 0712345678 ditolak');
select throws_ok($$select public.create_order('08:15', 'Anon pendek', '12345', pg_temp.satu_kopi())$$,
  '23514', null, 'create_order dengan 12345 ditolak');
reset role;

select is((select count(*)::int from orders o join hasil h on o.id = (h.r ->> 'id')::uuid
           where o.nomor_whatsapp = '6281234567890'), 3,
  'tiga format dari create_order tersimpan sama: 6281234567890');

-- Insert dan update langsung (jalur admin/postgres) juga dinormalisasi.
insert into orders (nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
values ('T-12', '09:00', 'Langsung', '+62 812 3456 7890', 0);
select is((select nomor_whatsapp from orders where nomor_pesanan = 'T-12'
           and tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date), '6281234567890',
  'insert langsung dinormalisasi');
update orders set nomor_whatsapp = '0811111111' where nomor_pesanan = 'T-12';
select is((select nomor_whatsapp from orders where nomor_pesanan = 'T-12'
           and tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date), '62811111111',
  'update langsung dinormalisasi');
select throws_ok($$update orders set nomor_whatsapp = '0712345678' where nomor_pesanan = 'T-12'$$,
  '23514', null, 'update ke nomor tidak valid ditolak');
select throws_ok($$insert into orders (nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
  values ('T-13', '09:00', 'Kosong', '', 0)$$, '23514', null, 'nomor kosong ditolak');

-- Tidak ada lagi data dalam format lama.
select is((select count(*)::int from orders where nomor_whatsapp !~ '^628[0-9]{8,11}$'), 0,
  'semua nomor tersimpan berformat 628...');
select ok(not has_function_privilege('public', 'public.normalisasi_nomor_whatsapp(text)', 'execute'),
  'PUBLIC tidak punya execute pada normalisasi_nomor_whatsapp');

select * from finish();
rollback;
