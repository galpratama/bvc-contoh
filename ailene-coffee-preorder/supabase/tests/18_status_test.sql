-- Test item 18: transisi status pesanan baru -> disiapkan -> selesai.
-- Jalankan: supabase test db
--   (di mesin ini: docker exec -i supabase_db_ailene-coffee-preorder psql -U postgres < supabase/tests/18_status_test.sql)
-- Uji lewat HTTP (Server Action + REST) ada di scripts/uji-status.mjs.
begin;
create extension if not exists pgtap with schema extensions;
set search_path = public, extensions;

select plan(24);

-- ---------------------------------------------------------------------------
-- Data uji (di-rollback di akhir). Slot dan nomor WA berbeda supaya kuota
-- slot tidak ikut berperan.
-- ---------------------------------------------------------------------------
delete from orders where tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date;

insert into auth.users (id, instance_id, aud, role, email)
values
  ('00000000-0000-0000-0000-0000000018aa', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'admin-status@example.test'),
  ('00000000-0000-0000-0000-0000000018bb', '00000000-0000-0000-0000-000000000000',
   'authenticated', 'authenticated', 'bukan-admin-status@example.test');
insert into admin_users (user_id) values ('00000000-0000-0000-0000-0000000018aa');

insert into orders (id, nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga, status, diperbarui_pada)
values
  ('00000000-0000-0000-0000-000000000181', 'S-001', '07:00', 'Status Satu', '6281200000181', 10000, 'baru',      '2000-01-01'),
  ('00000000-0000-0000-0000-000000000182', 'S-002', '07:15', 'Status Dua',  '6281200000182', 10000, 'baru',      '2000-01-01'),
  ('00000000-0000-0000-0000-000000000183', 'S-003', '07:30', 'Status Tiga', '6281200000183', 10000, 'disiapkan', '2000-01-01'),
  ('00000000-0000-0000-0000-000000000184', 'S-004', '07:45', 'Status Empat','6281200000184', 10000, 'selesai',   '2000-01-01'),
  ('00000000-0000-0000-0000-000000000185', 'S-005', '08:00', 'Status Lima', '6281200000185', 10000, 'baru',      '2000-01-01');

-- ---------------------------------------------------------------------------
-- Struktur
-- ---------------------------------------------------------------------------
select has_trigger('public', 'orders', 'orders_cek_transisi_status', 'trigger transisi status ada');
select is((select count(*)::int from information_schema.role_routine_grants
           where routine_schema = 'public' and routine_name = 'cek_transisi_status'
             and grantee in ('anon', 'authenticated', 'PUBLIC')),
  0, 'fungsi trigger tidak bisa dipanggil anon/authenticated');

-- ---------------------------------------------------------------------------
-- Sebagai postgres (berlaku untuk semua role, termasuk service_role)
-- ---------------------------------------------------------------------------
select lives_ok($$update orders set status = 'disiapkan' where id = '00000000-0000-0000-0000-000000000181'$$,
  'baru -> disiapkan lolos');
select ok((select diperbarui_pada > '2000-01-01' from orders where id = '00000000-0000-0000-0000-000000000181'),
  'diperbarui_pada berubah setelah baru -> disiapkan');
update orders set diperbarui_pada = '2000-01-01' where id = '00000000-0000-0000-0000-000000000181';
select lives_ok($$update orders set status = 'selesai' where id = '00000000-0000-0000-0000-000000000181'$$,
  'disiapkan -> selesai lolos');
select ok((select diperbarui_pada > '2000-01-01' from orders where id = '00000000-0000-0000-0000-000000000181'),
  'diperbarui_pada berubah setelah disiapkan -> selesai');

select throws_ok($$update orders set status = 'selesai' where id = '00000000-0000-0000-0000-000000000182'$$,
  'P0001', 'transisi_status_tidak_valid', 'baru -> selesai (lompat) ditolak');
select throws_ok($$update orders set status = 'baru' where id = '00000000-0000-0000-0000-000000000182'$$,
  'P0001', 'transisi_status_tidak_valid', 'baru -> baru (no-op) ditolak');
select throws_ok($$update orders set status = 'baru' where id = '00000000-0000-0000-0000-000000000183'$$,
  'P0001', 'transisi_status_tidak_valid', 'disiapkan -> baru (mundur) ditolak');
select throws_ok($$update orders set status = 'disiapkan' where id = '00000000-0000-0000-0000-000000000183'$$,
  'P0001', 'transisi_status_tidak_valid', 'disiapkan -> disiapkan (no-op) ditolak');
select throws_ok($$update orders set status = 'baru' where id = '00000000-0000-0000-0000-000000000184'$$,
  'P0001', 'transisi_status_tidak_valid', 'selesai -> baru (mundur) ditolak');
select throws_ok($$update orders set status = 'disiapkan' where id = '00000000-0000-0000-0000-000000000184'$$,
  'P0001', 'transisi_status_tidak_valid', 'selesai -> disiapkan (mundur) ditolak');
select throws_ok($$update orders set status = 'selesai' where id = '00000000-0000-0000-0000-000000000184'$$,
  'P0001', 'transisi_status_tidak_valid', 'selesai -> selesai (no-op) ditolak');
-- Update massal: satu baris tidak sah membatalkan seluruh statement.
select throws_ok($$update orders set status = 'disiapkan'
                   where id in ('00000000-0000-0000-0000-000000000182', '00000000-0000-0000-0000-000000000183')$$,
  'P0001', 'transisi_status_tidak_valid', 'update massal dengan satu transisi tidak sah ditolak');
select results_eq($$select status::text, diperbarui_pada = '2000-01-01' from orders
                    where id in ('00000000-0000-0000-0000-000000000182', '00000000-0000-0000-0000-000000000183',
                                 '00000000-0000-0000-0000-000000000184') order by id$$,
  $$values ('baru', true), ('disiapkan', true), ('selesai', true)$$,
  'transisi yang ditolak tidak mengubah status maupun diperbarui_pada');
select lives_ok($$update orders set nama_pelanggan = 'Status Dua Baru' where id = '00000000-0000-0000-0000-000000000182'$$,
  'update kolom lain (tanpa status) tidak terkena trigger transisi');

-- ---------------------------------------------------------------------------
-- Admin (Rina) lewat role authenticated
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000018aa", "role": "authenticated"}';
select throws_ok($$update orders set status = 'selesai' where id = '00000000-0000-0000-0000-000000000185'$$,
  'P0001', 'transisi_status_tidak_valid', 'admin: baru -> selesai ditolak');
select throws_ok($$update orders set status = 'baru' where id = '00000000-0000-0000-0000-000000000184'$$,
  'P0001', 'transisi_status_tidak_valid', 'admin: selesai -> baru ditolak');
select results_eq($$update orders set status = 'disiapkan' where id = '00000000-0000-0000-0000-000000000185' returning status::text$$,
  array['disiapkan'], 'admin: baru -> disiapkan lolos');
-- Pola Server Action: filter status lama. Ketukan kedua dengan form basi
-- (dari = baru) tidak mengenai baris, jadi tidak melompat ke selesai.
select is_empty($$update orders set status = 'disiapkan'
                  where id = '00000000-0000-0000-0000-000000000185' and status = 'baru' returning id$$,
  'admin: form basi (dari = baru) tidak mengenai baris');
select results_eq($$update orders set status = 'selesai'
                    where id = '00000000-0000-0000-0000-000000000185' and status = 'disiapkan' returning status::text$$,
  array['selesai'], 'admin: disiapkan -> selesai lolos');
reset role;

-- ---------------------------------------------------------------------------
-- Non-admin dan anon
-- ---------------------------------------------------------------------------
set local role authenticated;
set local request.jwt.claims = '{"sub": "00000000-0000-0000-0000-0000000018bb", "role": "authenticated"}';
select is_empty($$update orders set status = 'disiapkan' where id = '00000000-0000-0000-0000-000000000182' returning id$$,
  'non-admin: update status tidak mengenai baris');
reset role;

set local role anon;
select throws_ok($$update orders set status = 'disiapkan' where id = '00000000-0000-0000-0000-000000000182'$$,
  '42501', null, 'anon: update status ditolak');
reset role;

select is((select status::text from orders where id = '00000000-0000-0000-0000-000000000182'), 'baru',
  'pesanan tetap baru setelah percobaan non-admin dan anon');

select * from finish();
rollback;
