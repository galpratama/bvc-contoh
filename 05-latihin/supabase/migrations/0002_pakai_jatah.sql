-- Jalankan sekali di Supabase SQL Editor, sesudah 0001_init.sql.

create or replace function public.pakai_jatah(p_user uuid, p_session uuid)
returns text
language plpgsql
set search_path = ''
as $$
declare
  hari_ini date := (now() at time zone 'Asia/Jakarta')::date;
  gratis   int;
  sisa     int;
  pilihan  text;
begin
  perform pg_advisory_xact_lock(hashtextextended(p_user::text, 0));

  select count(*) into gratis from public.pemakaian
    where user_id = p_user and jenis = 'gratis' and tanggal = hari_ini;

  if gratis < 5 then
    pilihan := 'gratis';
  else
    select 20 * (select count(*) from public.payments
                  where user_id = p_user and status = 'lunas')
         - (select count(*) from public.pemakaian
                  where user_id = p_user and jenis = 'paket')
      into sisa;
    if sisa <= 0 then
      return 'habis';
    end if;
    pilihan := 'paket';
  end if;

  insert into public.pemakaian (user_id, session_id, jenis, tanggal)
    values (p_user, p_session, pilihan, hari_ini);
  return pilihan;
end;
$$;

revoke execute on function public.pakai_jatah(uuid, uuid) from public, anon, authenticated;
grant execute on function public.pakai_jatah(uuid, uuid) to service_role;
