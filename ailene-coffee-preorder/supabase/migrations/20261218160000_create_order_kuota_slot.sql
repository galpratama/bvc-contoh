-- Item 4: batas 5 pesanan per slot dan RPC create_order.
--
-- Kuota dijaga di database (PRD bagian 8): trigger di `orders` mengunci slot
-- dengan advisory lock per (tanggal, jam) lalu menghitung pesanan. Karena
-- trigger, batas berlaku untuk semua jalur insert, bukan hanya create_order.
--
-- Kode error (errcode P0001, dikembalikan PostgREST sebagai `message`):
--   slot_penuh       slot sudah berisi 5 pesanan
--   item_tidak_valid p_items bukan array {menu_item_id, jumlah} yang valid
--   menu_tidak_valid menu_item_id tidak ada atau tersedia = false

-- ---------------------------------------------------------------------------
-- Kuota slot
-- ---------------------------------------------------------------------------

-- Satu tempat untuk angka kuota (PRD 5: maksimal 5 pesanan per slot).
-- Semua status dihitung karena status "dibatalkan" belum ada (PRD 11 no. 4).
create function public.kuota_per_slot()
returns integer
language sql
immutable
set search_path = ''
as $$ select 5 $$;

-- Kunci slot sampai akhir transaksi, lalu tolak kalau sudah penuh.
-- Di READ COMMITTED, count setelah lock memakai snapshot baru sehingga
-- pesanan yang di-commit pemegang lock sebelumnya ikut terhitung.
-- p_kecuali: id pesanan yang tidak ikut dihitung (saat update slot).
create function public.kunci_dan_cek_slot(
  p_tanggal date,
  p_jam time,
  p_kecuali uuid default null
)
returns void
language plpgsql
set search_path = ''
as $$
declare
  v_terisi integer;
begin
  perform pg_advisory_xact_lock(
    hashtextextended('ailene_slot:' || p_tanggal::text || ' ' || p_jam::text, 0)
  );

  select count(*) into v_terisi
  from public.orders o
  where o.tanggal_ambil = p_tanggal
    and o.jam_slot = p_jam
    and (p_kecuali is null or o.id <> p_kecuali);

  if v_terisi >= public.kuota_per_slot() then
    raise exception using
      errcode = 'P0001',
      message = 'slot_penuh',
      detail  = format('Slot %s pada %s sudah berisi %s pesanan.',
                       to_char(p_jam, 'HH24:MI'), p_tanggal, v_terisi),
      hint    = 'Pilih slot lain.';
  end if;
end;
$$;

revoke execute on function public.kunci_dan_cek_slot(date, time, uuid) from public, anon, authenticated;

create function public.orders_cek_kuota_slot()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if tg_op = 'INSERT' then
    perform public.kunci_dan_cek_slot(new.tanggal_ambil, new.jam_slot);
  elsif (new.tanggal_ambil, new.jam_slot) is distinct from (old.tanggal_ambil, old.jam_slot) then
    perform public.kunci_dan_cek_slot(new.tanggal_ambil, new.jam_slot, new.id);
  end if;
  return new;
end;
$$;

create trigger orders_cek_kuota_slot
  before insert or update of tanggal_ambil, jam_slot on public.orders
  for each row execute function public.orders_cek_kuota_slot();

-- ---------------------------------------------------------------------------
-- Nomor pesanan harian: A-001, A-002, ... (reset per tanggal ambil)
-- ---------------------------------------------------------------------------
create table public.nomor_pesanan_harian (
  tanggal  date primary key,
  terakhir integer not null check (terakhir >= 1)
);

-- Hanya dipakai lewat create_order (security definer). Tanpa policy.
alter table public.nomor_pesanan_harian enable row level security;

-- ---------------------------------------------------------------------------
-- RPC create_order
-- ---------------------------------------------------------------------------
-- p_items: [{"menu_item_id": 1, "jumlah": 2}, ...]. Field lain (misalnya
-- "harga") diabaikan: harga selalu diambil dari menu_items.
-- Tanggal ambil = hari ini WIB, dihitung di database (Workers berjalan di UTC).
-- Belum termasuk: tolak slot yang sudah lewat (item 6/13), normalisasi nomor
-- WhatsApp (item 12), anti-spam (item 16).
create function public.create_order(
  p_jam_slot       time,
  p_nama           text,
  p_nomor_whatsapp text,
  p_items          jsonb
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_tanggal  date := (now() at time zone 'Asia/Jakarta')::date;
  v_items    jsonb;
  v_total    integer;
  v_urut     integer;
  v_tidak_valid integer;
  v_nomor    text;
  v_order_id uuid;
  v_hasil    jsonb;
begin
  -- Validasi bentuk p_items.
  if p_items is null
     or jsonb_typeof(p_items) <> 'array'
     or jsonb_array_length(p_items) = 0
     or jsonb_array_length(p_items) > 50
     or exists (
       select 1
       from jsonb_array_elements(p_items) e
       where jsonb_typeof(e) <> 'object'
          or jsonb_typeof(e -> 'menu_item_id') is distinct from 'number'
          or jsonb_typeof(e -> 'jumlah') is distinct from 'number'
          or (e ->> 'menu_item_id') !~ '^[0-9]{1,18}$'
          or (e ->> 'jumlah') !~ '^[0-9]{1,4}$'
          or (e ->> 'jumlah')::integer < 1
     )
  then
    raise exception using
      errcode = 'P0001',
      message = 'item_tidak_valid',
      detail  = 'p_items harus array berisi {menu_item_id, jumlah} dengan jumlah bilangan bulat 1-9999.';
  end if;

  -- Gabungkan item duplikat, lalu cocokkan dengan menu yang tersedia.
  with masuk as (
    select (e ->> 'menu_item_id')::bigint as menu_item_id,
           sum((e ->> 'jumlah')::integer)::integer as jumlah
    from jsonb_array_elements(p_items) e
    group by 1
  )
  select
    jsonb_agg(jsonb_build_object(
      'menu_item_id', m.menu_item_id,
      'nama', mi.nama,
      'jumlah', m.jumlah,
      'harga_saat_pesan', mi.harga
    ) order by mi.urutan_tampil, mi.id),
    sum(m.jumlah * mi.harga),
    count(*) filter (where mi.id is null or not mi.tersedia)
  into v_items, v_total, v_tidak_valid
  from masuk m
  left join public.menu_items mi on mi.id = m.menu_item_id;

  if v_tidak_valid > 0 then
    raise exception using
      errcode = 'P0001',
      message = 'menu_tidak_valid',
      detail  = 'Ada menu yang tidak ditemukan atau sedang tidak tersedia.';
  end if;

  -- Kunci slot dan cek kuota sebelum mengambil nomor. Trigger di orders
  -- mengecek lagi (lock yang sama, aman diambil dua kali).
  perform public.kunci_dan_cek_slot(v_tanggal, p_jam_slot);

  insert into public.nomor_pesanan_harian as n (tanggal, terakhir)
  values (v_tanggal, 1)
  on conflict (tanggal) do update set terakhir = n.terakhir + 1
  returning terakhir into v_urut;

  v_nomor := 'A-' || lpad(v_urut::text, 3, '0');

  insert into public.orders
    (nomor_pesanan, tanggal_ambil, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
  values
    (v_nomor, v_tanggal, p_jam_slot, btrim(p_nama), btrim(p_nomor_whatsapp), v_total)
  returning id into v_order_id;

  insert into public.order_items (order_id, menu_item_id, jumlah, harga_saat_pesan)
  select v_order_id,
         (i ->> 'menu_item_id')::bigint,
         (i ->> 'jumlah')::integer,
         (i ->> 'harga_saat_pesan')::integer
  from jsonb_array_elements(v_items) i;

  select jsonb_build_object(
    'id', o.id,
    'nomor_pesanan', o.nomor_pesanan,
    'tanggal_ambil', o.tanggal_ambil,
    'jam_slot', to_char(o.jam_slot, 'HH24:MI'),
    'total_harga', o.total_harga,
    'status', o.status,
    'items', v_items
  )
  into v_hasil
  from public.orders o
  where o.id = v_order_id;

  return v_hasil;
end;
$$;

revoke execute on function public.create_order(time, text, text, jsonb) from public;
grant execute on function public.create_order(time, text, text, jsonb) to anon, authenticated;
