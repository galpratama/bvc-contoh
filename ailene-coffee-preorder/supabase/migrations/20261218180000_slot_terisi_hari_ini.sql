-- Item 11: jumlah pesanan per slot untuk halaman pelanggan.
--
-- RLS (item 5) membuat anon membaca 0 baris orders, jadi halaman `/` tidak
-- bisa menghitung isi slot sendiri. Fungsi ini security definer dan hanya
-- mengembalikan angka (tanpa nama/WhatsApp/total), untuk hari ini (WIB)
-- saja. Tanpa parameter tanggal supaya tidak bisa dipakai mengintip hari lain.
--
-- Hasil:
--   {"tanggal": "2026-12-18", "kuota": 5, "terisi": {"08:15": 5, "09:00": 2}}
-- Kunci "HH24:MI" sama dengan daftarSlot() di lib/waktu.ts. Slot tanpa
-- pesanan tidak muncul di "terisi" (dianggap 0). Semua status dihitung,
-- sama dengan kunci_dan_cek_slot (item 4).
create function public.slot_terisi_hari_ini()
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  with hari as (
    select (now() at time zone 'Asia/Jakarta')::date as tanggal
  )
  select jsonb_build_object(
    'tanggal', h.tanggal,
    'kuota', public.kuota_per_slot(),
    'terisi', coalesce((
      select jsonb_object_agg(s.jam, s.terisi)
      from (
        select to_char(o.jam_slot, 'HH24:MI') as jam, count(*)::integer as terisi
        from public.orders o
        where o.tanggal_ambil = h.tanggal
        group by o.jam_slot
      ) s
    ), '{}'::jsonb)
  )
  from hari h
$$;

revoke execute on function public.slot_terisi_hari_ini() from public;
grant execute on function public.slot_terisi_hari_ini() to anon, authenticated;
