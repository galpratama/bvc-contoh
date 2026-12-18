-- Item 16: anti-spam dasar (PRD bagian 8).
--
-- 1. Maksimal 3 pesanan per sumber (hash IP pelanggan) per 10 menit. Kode
--    error terlalu_sering.
-- 2. Maksimal 1 pesanan aktif (status bukan 'selesai') per nomor WhatsApp
--    per slot per hari. Kode error nomor_sudah_pesan.
--
-- IP pelanggan tidak terlihat dari database (request ke PostgREST datang dari
-- Worker), jadi Server Action yang mengirim hash IP lewat p_sumber. Supaya
-- batas ini tidak bisa dilewati dengan memanggil RPC langsung memakai
-- publishable key (publik), create_order sekarang hanya untuk service_role.
-- Server Action memanggilnya dengan secret key (lib/supabase/admin.ts).
-- Ini mengubah keputusan item 5 (dulu anon boleh memanggil create_order).
--
-- Aturan WhatsApp tidak memakai unique index: data lama sudah berisi
-- duplikat. Pengecekan di dalam fungsi aman dari race karena dijalankan
-- setelah lock slot (kunci_dan_cek_slot), dan semua pesanan ke slot yang sama
-- lewat lock yang sama.

alter table public.orders add column sumber_kirim text;
alter table public.orders add constraint orders_sumber_kirim_panjang
  check (sumber_kirim is null or char_length(sumber_kirim) between 1 and 128);
comment on column public.orders.sumber_kirim is
  'Hash SHA-256 IP pengirim (dari Server Action), untuk batas pesanan per sumber. Bukan IP mentah.';

create index orders_sumber_kirim_dibuat_pada
  on public.orders (sumber_kirim, dibuat_pada)
  where sumber_kirim is not null;

-- Satu tempat untuk angka batas (test-list item 16).
create function public.batas_pesanan_per_sumber()
returns integer
language sql
immutable
set search_path = ''
as $$ select 3 $$;

create function public.jendela_batas_sumber()
returns interval
language sql
immutable
set search_path = ''
as $$ select interval '10 minutes' $$;

drop function public.create_order(time, text, text, jsonb, uuid);

-- Sama dengan versi item 13, ditambah p_sumber dan dua aturan anti-spam.
-- p_sumber null = tanpa batas sumber (hanya untuk pemanggil tepercaya seperti
-- psql/test; Server Action selalu mengisinya).
-- Urutan lock: kunci kirim -> sumber -> slot. Tidak ada jalur yang mengambil
-- lock dengan urutan lain, jadi tidak ada deadlock.
create function public.create_order(
  p_jam_slot       time,
  p_nama           text,
  p_nomor_whatsapp text,
  p_items          jsonb,
  p_kunci          uuid default null,
  p_sumber         text default null
)
returns jsonb
language plpgsql
security definer
set search_path = ''
as $$
declare
  v_sekarang timestamp := public.sekarang_wib();
  v_tanggal  date := v_sekarang::date;
  v_menit_sekarang integer :=
    extract(hour from v_sekarang)::integer * 60 + extract(minute from v_sekarang)::integer;
  v_items    jsonb;
  v_total    integer;
  v_urut     integer;
  v_tidak_valid integer;
  v_nomor    text;
  v_order_id uuid;
  v_jumlah_sumber integer;
begin
  -- Idempotensi: retry dengan kunci yang sama tidak kena batas anti-spam.
  if p_kunci is not null then
    perform pg_advisory_xact_lock(hashtextextended('ailene_kirim:' || p_kunci::text, 0));
    select o.id into v_order_id from public.orders o where o.kunci_kirim = p_kunci;
    if found then
      return public.hasil_create_order(v_order_id);
    end if;
  end if;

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

  -- Slot harus salah satu slot ambil (sama dengan orders_jam_slot_valid).
  if p_jam_slot is null
     or p_jam_slot < time '07:00' or p_jam_slot > time '10:45'
     or extract(second from p_jam_slot) <> 0
     or extract(minute from p_jam_slot)::integer % 15 <> 0
  then
    raise exception using
      errcode = 'P0001',
      message = 'slot_tidak_valid',
      detail  = 'Jam ambil harus slot 15 menit dari 07.00 sampai 10.45.';
  end if;

  -- Slot lewat: jam slot <= sekarang + 15 menit (lib/waktu.ts slotSudahLewat).
  if extract(hour from p_jam_slot)::integer * 60 + extract(minute from p_jam_slot)::integer
     <= v_menit_sekarang + 15
  then
    raise exception using
      errcode = 'P0001',
      message = 'slot_lewat',
      detail  = format('Slot %s sudah lewat atau kurang dari 15 menit lagi (sekarang %s WIB).',
                       to_char(p_jam_slot, 'HH24:MI'), to_char(v_sekarang, 'HH24:MI')),
      hint    = 'Pilih slot lain.';
  end if;

  -- Anti-spam 1: batas pesanan per sumber. Lock per sumber supaya request
  -- paralel dari sumber yang sama dihitung satu per satu. now() (jam asli),
  -- bukan sekarang_wib(), karena dibandingkan dengan dibuat_pada.
  if p_sumber is not null then
    if char_length(p_sumber) not between 1 and 128 then
      raise exception using
        errcode = 'P0001',
        message = 'sumber_tidak_valid',
        detail  = 'p_sumber harus 1-128 karakter.';
    end if;

    perform pg_advisory_xact_lock(hashtextextended('ailene_sumber:' || p_sumber, 0));

    select count(*) into v_jumlah_sumber
    from public.orders o
    where o.sumber_kirim = p_sumber
      and o.dibuat_pada > now() - public.jendela_batas_sumber();

    if v_jumlah_sumber >= public.batas_pesanan_per_sumber() then
      raise exception using
        errcode = 'P0001',
        message = 'terlalu_sering',
        detail  = format('Sumber ini sudah membuat %s pesanan dalam %s terakhir.',
                         v_jumlah_sumber, public.jendela_batas_sumber()),
        hint    = 'Coba lagi beberapa menit lagi.';
    end if;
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
      'jumlah', m.jumlah,
      'harga_saat_pesan', mi.harga
    )),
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

  -- Anti-spam 2: satu pesanan aktif per nomor WhatsApp per slot. Aman dari
  -- race karena lock slot di atas sudah dipegang. Nomor dibandingkan dalam
  -- format tersimpan (628..., trigger item 12).
  if exists (
    select 1
    from public.orders o
    where o.tanggal_ambil = v_tanggal
      and o.jam_slot = p_jam_slot
      and o.status <> 'selesai'
      and o.nomor_whatsapp = public.normalisasi_nomor_whatsapp(btrim(p_nomor_whatsapp))
  ) then
    raise exception using
      errcode = 'P0001',
      message = 'nomor_sudah_pesan',
      detail  = format('Nomor ini sudah punya pesanan aktif di slot %s.', to_char(p_jam_slot, 'HH24:MI')),
      hint    = 'Pilih slot lain.';
  end if;

  insert into public.nomor_pesanan_harian as n (tanggal, terakhir)
  values (v_tanggal, 1)
  on conflict (tanggal) do update set terakhir = n.terakhir + 1
  returning terakhir into v_urut;

  v_nomor := 'A-' || lpad(v_urut::text, 3, '0');

  insert into public.orders
    (nomor_pesanan, tanggal_ambil, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga,
     kunci_kirim, sumber_kirim)
  values
    (v_nomor, v_tanggal, p_jam_slot, btrim(p_nama), btrim(p_nomor_whatsapp), v_total,
     p_kunci, p_sumber)
  returning id into v_order_id;

  insert into public.order_items (order_id, menu_item_id, jumlah, harga_saat_pesan)
  select v_order_id,
         (i ->> 'menu_item_id')::bigint,
         (i ->> 'jumlah')::integer,
         (i ->> 'harga_saat_pesan')::integer
  from jsonb_array_elements(v_items) i;

  return public.hasil_create_order(v_order_id);
end;
$$;

-- Hanya Server Action (secret key = service_role). anon/authenticated tidak
-- bisa lagi memanggil langsung lewat REST.
revoke execute on function public.create_order(time, text, text, jsonb, uuid, text)
  from public, anon, authenticated;
grant execute on function public.create_order(time, text, text, jsonb, uuid, text) to service_role;
