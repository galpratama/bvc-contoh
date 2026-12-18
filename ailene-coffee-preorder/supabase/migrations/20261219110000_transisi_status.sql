-- Item 18: ubah status pesanan (PRD R-4).
--
-- Status hanya boleh maju satu langkah: baru -> disiapkan -> selesai.
-- Mundur, melompat, atau "update" ke status yang sama ditolak dengan
-- errcode P0001 dan pesan 'transisi_status_tidak_valid' (PostgREST: HTTP 400).
--
-- Dijaga trigger, bukan hanya policy, supaya berlaku untuk semua jalur
-- (klien admin lewat REST, Server Action, service_role, psql).
-- RLS item 5 tetap menentukan SIAPA yang boleh update (hanya admin, hanya
-- kolom status); trigger ini menentukan transisi APA yang sah.
--
-- Koreksi manual (misalnya Rina salah ketuk "Selesai") hanya lewat psql:
--   begin;
--   alter table public.orders disable trigger orders_cek_transisi_status;
--   update public.orders set status = 'disiapkan' where id = '<id>';
--   alter table public.orders enable trigger orders_cek_transisi_status;
--   commit;

create function public.cek_transisi_status()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  if not (
       (old.status = 'baru'      and new.status = 'disiapkan')
    or (old.status = 'disiapkan' and new.status = 'selesai')
  ) then
    raise exception 'transisi_status_tidak_valid'
      using errcode = 'P0001',
            detail  = format('%s -> %s', old.status, new.status),
            hint    = 'Status hanya boleh maju satu langkah: baru -> disiapkan -> selesai.';
  end if;
  return new;
end;
$$;

-- Fungsi trigger tidak perlu dipanggil langsung oleh klien.
revoke execute on function public.cek_transisi_status() from public, anon, authenticated;

-- `update of status`: hanya terpicu kalau kolom status ada di SET.
-- Trigger kuota slot (update of tanggal_ambil, jam_slot) tidak ikut terpicu.
create trigger orders_cek_transisi_status
  before update of status on public.orders
  for each row execute function public.cek_transisi_status();

comment on trigger orders_cek_transisi_status on public.orders is
  'Item 18: status hanya baru -> disiapkan -> selesai, satu langkah per update.';
