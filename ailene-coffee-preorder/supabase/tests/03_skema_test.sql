-- Test item 3: skema menu dan pesanan.
-- Jalankan: supabase test db
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(17);

-- Struktur
select has_table('public', 'menu_items', 'tabel menu_items ada');
select has_table('public', 'orders', 'tabel orders ada');
select has_table('public', 'order_items', 'tabel order_items ada');
select enum_has_labels('public', 'status_pesanan',
  array['baru', 'disiapkan', 'selesai'], 'enum status_pesanan benar');
select col_default_is('public', 'orders', 'status', 'baru'::public.status_pesanan,
  'status default baru');

-- RLS aktif di ketiga tabel
select ok((select bool_and(relrowsecurity) from pg_class
           where oid in ('public.menu_items'::regclass, 'public.orders'::regclass,
                         'public.order_items'::regclass)),
  'RLS aktif di ketiga tabel');

-- Seed
select ok((select count(*) >= 2 from menu_items), 'seed menu terisi');
select is((select harga from menu_items where nama = 'Kopi Susu'), 25000,
  'harga Kopi Susu Rp25.000');

-- Data uji
insert into orders (id, nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
values ('00000000-0000-0000-0000-000000000001', 'T-001', '07:15', 'Uji', '081234567890', 25000);

select lives_ok($$
  insert into order_items (order_id, menu_item_id, jumlah, harga_saat_pesan)
  select '00000000-0000-0000-0000-000000000001', id, 1, harga
  from menu_items where nama = 'Kopi Susu'
$$, 'order_items jumlah 1 diterima');

-- Cek wajib item 3
select throws_ok($$
  insert into order_items (order_id, menu_item_id, jumlah, harga_saat_pesan)
  select '00000000-0000-0000-0000-000000000001', id, 0, harga
  from menu_items where nama = 'Americano'
$$, '23514', null, 'order_items jumlah = 0 ditolak');

select throws_ok($$
  insert into orders (nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga, status)
  values ('T-002', '07:30', 'Uji', '081234567890', 0, 'batal')
$$, '22P02', null, 'status di luar enum ditolak');

-- Constraint tambahan
select throws_ok($$
  insert into orders (nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
  values ('T-003', '07:10', 'Uji', '081234567890', 0)
$$, '23514', null, 'jam_slot bukan kelipatan 15 menit ditolak');

select throws_ok($$
  insert into orders (nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
  values ('T-004', '11:00', 'Uji', '081234567890', 0)
$$, '23514', null, 'jam_slot 11.00 ditolak (asumsi slot terakhir 10.45)');

select throws_ok($$
  insert into orders (nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
  values ('T-005', '07:30', 'Uji', '0712345678', 0)
$$, '23514', null, 'nomor WhatsApp bukan 08/628/+628 ditolak');

select throws_ok($$
  insert into menu_items (nama, harga) values ('Harga Minus', -1)
$$, '23514', null, 'harga menu negatif ditolak');

select is((select tanggal_ambil from orders where nomor_pesanan = 'T-001'),
  (now() at time zone 'Asia/Jakarta')::date, 'tanggal_ambil default = hari ini WIB');

-- diperbarui_pada ikut berubah saat update
update orders set diperbarui_pada = '2000-01-01', status = 'disiapkan'
where nomor_pesanan = 'T-001';
select ok((select diperbarui_pada > '2000-01-01' from orders where nomor_pesanan = 'T-001'),
  'diperbarui_pada diperbarui trigger');

select * from finish();
rollback;
