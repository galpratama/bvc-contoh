-- Item 3: skema menu dan pesanan (PRD bagian 9).
-- Harga dan total disimpan sebagai integer Rupiah.

-- Status pesanan: baru -> disiapkan -> selesai (PRD 6.2).
-- Status "dibatalkan" belum ada (PRD 11 no. 4 masih terbuka);
-- kalau diputuskan, tambahkan dengan `alter type ... add value`.
create type public.status_pesanan as enum ('baru', 'disiapkan', 'selesai');

-- ---------------------------------------------------------------------------
-- Menu
-- ---------------------------------------------------------------------------
create table public.menu_items (
  id            bigint generated always as identity primary key,
  nama          text not null unique
                check (char_length(btrim(nama)) between 1 and 100),
  harga         integer not null check (harga > 0),
  tersedia      boolean not null default true,
  urutan_tampil integer not null default 0,
  dibuat_pada   timestamptz not null default now()
);

create index menu_items_urutan_tampil_idx on public.menu_items (urutan_tampil);

-- ---------------------------------------------------------------------------
-- Pesanan
-- ---------------------------------------------------------------------------
create table public.orders (
  -- uuid acak: aman dipakai sebagai token halaman konfirmasi (item 15).
  id              uuid primary key default gen_random_uuid(),
  -- Format nomor pesanan dibuat oleh RPC create_order (item 4).
  nomor_pesanan   text not null
                  check (char_length(nomor_pesanan) between 1 and 20),
  -- Tanggal ambil dihitung eksplisit dalam WIB (server berjalan di UTC).
  tanggal_ambil   date not null
                  default ((now() at time zone 'Asia/Jakarta')::date),
  -- Asumsi (test-list item 6): slot 15 menit dari 07.00 sampai 10.45.
  jam_slot        time not null
                  constraint orders_jam_slot_valid check (
                    jam_slot between time '07:00' and time '10:45'
                    and extract(second from jam_slot) = 0
                    and extract(minute from jam_slot)::int % 15 = 0
                  ),
  nama_pelanggan  text not null
                  check (char_length(btrim(nama_pelanggan)) between 1 and 100),
  -- Nomor Indonesia (PRD P-6). Normalisasi ke 628... dilakukan aplikasi
  -- (item 12); constraint ini sengaja menerima 08..., 628..., dan +628...
  nomor_whatsapp  text not null
                  constraint orders_nomor_whatsapp_valid
                  check (nomor_whatsapp ~ '^(\+62|62|0)8[0-9]{8,11}$'),
  total_harga     integer not null check (total_harga >= 0),
  status          public.status_pesanan not null default 'baru',
  dibuat_pada     timestamptz not null default now(),
  diperbarui_pada timestamptz not null default now(),
  unique (tanggal_ambil, nomor_pesanan)
);

-- Daftar admin (R-2: urut jam ambil lalu waktu dibuat) dan hitung kuota slot.
create index orders_tanggal_slot_dibuat_idx
  on public.orders (tanggal_ambil, jam_slot, dibuat_pada);

-- ---------------------------------------------------------------------------
-- Item pesanan
-- ---------------------------------------------------------------------------
create table public.order_items (
  id               bigint generated always as identity primary key,
  order_id         uuid not null
                   references public.orders (id) on delete cascade,
  menu_item_id     bigint not null
                   references public.menu_items (id) on delete restrict,
  jumlah           integer not null check (jumlah >= 1),
  -- Disalin dari menu_items saat pesan supaya perubahan harga
  -- tidak mengubah pesanan lama.
  harga_saat_pesan integer not null check (harga_saat_pesan >= 0),
  unique (order_id, menu_item_id)
);

create index order_items_menu_item_id_idx on public.order_items (menu_item_id);

-- ---------------------------------------------------------------------------
-- diperbarui_pada otomatis
-- ---------------------------------------------------------------------------
create function public.set_diperbarui_pada()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.diperbarui_pada := now();
  return new;
end;
$$;

create trigger orders_set_diperbarui_pada
  before update on public.orders
  for each row execute function public.set_diperbarui_pada();

-- ---------------------------------------------------------------------------
-- RLS: aktif sejak awal tanpa policy (tolak semua untuk anon/authenticated).
-- Policy ditambahkan di item 5. Tanpa ini, tabel public langsung terbuka
-- lewat REST API.
-- ---------------------------------------------------------------------------
alter table public.menu_items  enable row level security;
alter table public.orders      enable row level security;
alter table public.order_items enable row level security;
