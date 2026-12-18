-- Item 13: kirim pesanan dari halaman pelanggan.
--
-- 1. Jam acuan database: public.sekarang_wib(). create_order memakai fungsi ini
--    untuk tanggal ambil dan untuk menolak slot yang sudah lewat. Test boleh
--    mengganti fungsi ini di dalam transaksi (create or replace lalu rollback)
--    untuk memalsukan jam. Jangan diganti di luar test.
-- 2. Slot lewat ditolak di database (kode slot_lewat), dengan aturan yang sama
--    dengan slotSudahLewat() di lib/waktu.ts: slot <= sekarang + 15 menit,
--    dihitung per menit (detik diabaikan), tanpa wrap lewat tengah malam.
-- 3. Idempotensi: parameter p_kunci (uuid acak dari klien, satu per
--    ringkasan). Kunci yang sama mengembalikan pesanan yang sama tanpa
--    membuat baris baru, jadi ketukan ganda atau retry jaringan aman.
--
-- Kode error baru (errcode P0001): slot_lewat, slot_tidak_valid.

create function public.sekarang_wib()
returns timestamp
language sql
stable
set search_path = ''
as $$ select now() at time zone 'Asia/Jakarta' $$;

revoke execute on function public.sekarang_wib() from public;
grant execute on function public.sekarang_wib() to anon, authenticated;

alter table public.orders add column kunci_kirim uuid;
alter table public.orders add constraint orders_kunci_kirim_unik unique (kunci_kirim);
comment on column public.orders.kunci_kirim is
  'Kunci idempotensi dari klien (create_order p_kunci). Null untuk pesanan tanpa kunci.';

-- Bentuk hasil create_order untuk satu pesanan. Dipakai jalur baru dan jalur
-- kunci yang sudah ada, supaya hasilnya identik. Tanpa nama/WA pelanggan.
create function public.hasil_create_order(p_order_id uuid)
returns jsonb
language sql
stable
set search_path = ''
as $$
  select jsonb_build_object(
    'id', o.id,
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

drop function public.create_order(time, text, text, jsonb);

-- p_items: [{"menu_item_id": 1, "jumlah": 2}, ...]. Field lain (misalnya
-- "harga") diabaikan: harga selalu diambil dari menu_items.
-- Belum termasuk: anti-spam (item 16).
create function public.create_order(
  p_jam_slot       time,
  p_nama           text,
  p_nomor_whatsapp text,
  p_items          jsonb,
  p_kunci          uuid default null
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
begin
  -- Idempotensi: kunci per p_kunci sampai akhir transaksi, lalu kembalikan
  -- pesanan lama kalau ada. Di READ COMMITTED, select setelah lock melihat
  -- pesanan yang di-commit pemegang lock sebelumnya.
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

  insert into public.nomor_pesanan_harian as n (tanggal, terakhir)
  values (v_tanggal, 1)
  on conflict (tanggal) do update set terakhir = n.terakhir + 1
  returning terakhir into v_urut;

  v_nomor := 'A-' || lpad(v_urut::text, 3, '0');

  insert into public.orders
    (nomor_pesanan, tanggal_ambil, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga, kunci_kirim)
  values
    (v_nomor, v_tanggal, p_jam_slot, btrim(p_nama), btrim(p_nomor_whatsapp), v_total, p_kunci)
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

revoke execute on function public.create_order(time, text, text, jsonb, uuid) from public;
grant execute on function public.create_order(time, text, text, jsonb, uuid) to anon, authenticated;
