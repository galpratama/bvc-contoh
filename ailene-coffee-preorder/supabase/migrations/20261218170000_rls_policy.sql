-- Item 5: Row Level Security (PRD bagian 8: data pelanggan hanya untuk Rina).
--
-- Dua lapis:
--   1. Grant tabel dipersempit dari default Supabase (anon/authenticated
--      punya semua hak di tabel public). Operasi yang tidak dibutuhkan
--      langsung ditolak 42501, walaupun nanti ada policy yang keliru.
--   2. RLS menyaring baris. "Rina" = user yang terdaftar di admin_users,
--      bukan sekadar authenticated, supaya user yang berhasil mendaftar
--      (misalnya kalau signup publik lupa dimatikan di cloud) tetap tidak
--      bisa membaca data pelanggan.
--
-- Hasil akhir:
--   anon          : select menu_items yang tersedia, rpc create_order.
--                   select orders/order_items = 0 baris; insert/update/delete ditolak.
--   authenticated : seperti anon, kecuali admin.
--   admin (Rina)  : select semua menu_items, orders, order_items;
--                   update kolom orders.status saja. Tidak ada delete.
--   Insert pesanan hanya lewat create_order (security definer).
--
-- Mendaftarkan Rina sebagai admin (sekali, setelah akun dibuat; item 8):
--   insert into public.admin_users (user_id)
--   select id from auth.users where email = '<email Rina>';

-- ---------------------------------------------------------------------------
-- Allowlist admin
-- ---------------------------------------------------------------------------
create table public.admin_users (
  user_id     uuid primary key references auth.users (id) on delete cascade,
  dibuat_pada timestamptz not null default now()
);

alter table public.admin_users enable row level security;
revoke all on table public.admin_users from anon, authenticated;

-- security definer supaya bisa membaca admin_users tanpa grant ke klien.
create function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.admin_users a where a.user_id = (select auth.uid())
  )
$$;

revoke execute on function public.is_admin() from public;
grant execute on function public.is_admin() to anon, authenticated;

-- ---------------------------------------------------------------------------
-- Grant: cabut default, beri yang dibutuhkan saja
-- ---------------------------------------------------------------------------
revoke all on table public.menu_items, public.orders, public.order_items,
                    public.nomor_pesanan_harian
  from anon, authenticated;
revoke all on sequence public.menu_items_id_seq, public.order_items_id_seq
  from anon, authenticated;

grant select on table public.menu_items  to anon, authenticated;
-- select ke orders/order_items tetap di-grant ke anon supaya hasilnya
-- 0 baris (disaring RLS), bukan error. Data tetap tidak terbaca.
grant select on table public.orders      to anon, authenticated;
grant select on table public.order_items to anon, authenticated;
-- Rina hanya mengubah status. Kolom lain (harga, slot, nama) tidak bisa
-- diubah dari klien. diperbarui_pada diisi trigger.
grant update (status) on table public.orders to authenticated;

-- ---------------------------------------------------------------------------
-- Policy
-- ---------------------------------------------------------------------------
create policy menu_items_select on public.menu_items
  for select to anon, authenticated
  using (tersedia or (select public.is_admin()));

create policy orders_select_admin on public.orders
  for select to authenticated
  using ((select public.is_admin()));

-- Aturan transisi status (baru -> disiapkan -> selesai) menyusul di item 18.
create policy orders_update_admin on public.orders
  for update to authenticated
  using ((select public.is_admin()))
  with check ((select public.is_admin()));

create policy order_items_select_admin on public.order_items
  for select to authenticated
  using ((select public.is_admin()));
