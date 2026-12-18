-- Seed menu awal (PRD bagian 10: menu diisi langsung ke database).
-- Kopi Susu dan Americano mengikuti contoh di test-list item 10.
-- Item lain masih CONTOH: nama dan harga final perlu dikonfirmasi Rina.
-- Aman dijalankan ulang (upsert berdasarkan nama).
-- Project cloud: `supabase db push --include-seed`.

insert into public.menu_items (nama, harga, tersedia, urutan_tampil) values
  ('Kopi Susu',    25000, true, 10),
  ('Americano',    20000, true, 20),
  ('Espresso',     18000, true, 30),
  ('Cafe Latte',   28000, true, 40),
  ('Cappuccino',   28000, true, 50),
  ('Es Kopi Aren', 27000, true, 60),
  ('Teh Manis',    12000, true, 70)
on conflict (nama) do update
  set harga         = excluded.harga,
      tersedia      = excluded.tersedia,
      urutan_tampil = excluded.urutan_tampil;
