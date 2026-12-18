-- Item 12: nomor WhatsApp disimpan dalam satu format, 628... (PRD P-6).
--
-- Aplikasi sudah menormalisasi di Server Action (lib/pelanggan.ts), tapi
-- create_order bisa dipanggil langsung dengan anon key lewat REST. Trigger
-- ini membuat semua jalur insert/update menyimpan format yang sama, lalu
-- constraint hanya menerima 628 + 8..11 digit (setara 08 + 8..11 digit).
-- Aturannya harus sama dengan normalisasiNomorWa di lib/pelanggan.ts.

-- Spasi, tanda hubung, titik, dan kurung dibuang; 08 / 628 / +628 -> 628.
-- Input yang tidak cocok dikembalikan apa adanya supaya constraint menolak
-- (23514) alih-alih diam-diam diubah.
create function public.normalisasi_nomor_whatsapp(p_nomor text)
returns text
language sql
immutable
set search_path = ''
as $$
  select case
    when p_nomor is null then null
    when char_length(p_nomor) > 30 then p_nomor
    else coalesce(
      regexp_replace(
        nullif(substring(regexp_replace(p_nomor, '[[:space:]().-]', '', 'g')
                         from '^(?:\+62|62|0)(8[0-9]{8,11})$'), ''),
        '^', '62'),
      p_nomor)
  end
$$;

revoke execute on function public.normalisasi_nomor_whatsapp(text) from public;
grant execute on function public.normalisasi_nomor_whatsapp(text) to anon, authenticated;

create function public.orders_normalisasi_nomor_whatsapp()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.nomor_whatsapp := public.normalisasi_nomor_whatsapp(new.nomor_whatsapp);
  return new;
end;
$$;

create trigger orders_normalisasi_nomor_whatsapp
  before insert or update of nomor_whatsapp on public.orders
  for each row execute function public.orders_normalisasi_nomor_whatsapp();

-- Data lama (08... / +628...) ikut dinormalisasi lewat trigger di atas.
update public.orders
set nomor_whatsapp = nomor_whatsapp
where nomor_whatsapp !~ '^628[0-9]{8,11}$';

alter table public.orders drop constraint orders_nomor_whatsapp_valid;
alter table public.orders add constraint orders_nomor_whatsapp_valid
  check (nomor_whatsapp ~ '^628[0-9]{8,11}$');

comment on column public.orders.nomor_whatsapp is
  'Nomor WhatsApp Indonesia, selalu 628... (dinormalisasi trigger orders_normalisasi_nomor_whatsapp).';
