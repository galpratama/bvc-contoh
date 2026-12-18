-- Item 15: halaman konfirmasi pesanan (PRD P-8, alur 6.1 langkah 6).
--
-- Halaman /pesanan/<token> membaca pesanan lewat token acak buatan database
-- (orders.token_lihat), bukan id, nomor pesanan (A-001, berurutan), atau
-- kunci_kirim (buatan klien). Anon tetap tidak bisa select orders (RLS):
-- pembacaan hanya lewat lihat_pesanan(), yang mencari tepat satu token dan
-- tidak mengembalikan nama/nomor WhatsApp.

alter table public.orders
  add column token_lihat uuid not null default gen_random_uuid();
alter table public.orders
  add constraint orders_token_lihat_unik unique (token_lihat);
comment on column public.orders.token_lihat is
  'Token acak untuk halaman konfirmasi pelanggan (/pesanan/<token>). Dibuat database, bukan klien.';

-- Sama dengan versi item 13, ditambah 'token'. Jalur kunci yang sudah ada
-- (retry) otomatis mengembalikan token yang sama.
create or replace function public.hasil_create_order(p_order_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', o.id,
    'token', o.token_lihat,
    'nomor_pesanan', o.nomor_pesanan,
    'tanggal_ambil', o.tanggal_ambil,
    'jam_slot', to_char(o.jam_slot, 'HH24:MI'),
    'total_harga', o.total_harga,
    'status', o.status,
    'items', coalesce((
      select jsonb_agg(jsonb_build_object(
        'menu_item_id', oi.menu_item_id,
        'nama', mi.nama,
        'jumlah', oi.jumlah,
        'harga_saat_pesan', oi.harga_saat_pesan
      ) order by mi.urutan_tampil, mi.id)
      from public.order_items oi
      join public.menu_items mi on mi.id = oi.menu_item_id
      where oi.order_id = o.id
    ), '[]'::jsonb)
  )
  from public.orders o
  where o.id = p_order_id
$$;

revoke execute on function public.hasil_create_order(uuid) from public, anon, authenticated;

-- Data halaman konfirmasi untuk satu token. null kalau tidak ada.
create function public.lihat_pesanan(p_token uuid)
returns jsonb
language sql
stable
security definer
set search_path = ''
as $$
  select public.hasil_create_order(o.id) - 'id' - 'token'
  from public.orders o
  where o.token_lihat = p_token
$$;

revoke execute on function public.lihat_pesanan(uuid) from public;
grant execute on function public.lihat_pesanan(uuid) to anon, authenticated;
