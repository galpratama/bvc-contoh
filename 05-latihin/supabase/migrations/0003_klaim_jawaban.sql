-- Jalankan sekali di Supabase SQL Editor, sesudah 0002_pakai_jatah.sql.

alter table public.answers
  add column status text not null default 'selesai'
    check (status in ('diproses', 'selesai', 'gagal')),
  add column percobaan int not null default 1 check (percobaan between 1 and 3),
  add column diproses_at timestamptz not null default now();

create or replace function public.klaim_jawaban(
  p_user uuid, p_session uuid, p_nomor int, p_jawaban text
)
returns text
language plpgsql
set search_path = ''
as $$
declare
  sesi public.sessions;
  lama public.answers;
begin
  select * into sesi from public.sessions
    where id = p_session and user_id = p_user
    for update;
  if not found
     or not exists (select 1 from public.pemakaian where session_id = p_session) then
    return 'tidak_ada';
  end if;

  if sesi.status <> 'berjalan' or sesi.pertanyaan_aktif is null
     or p_nomor is distinct from sesi.nomor_aktif then
    return 'sudah_dijawab';
  end if;

  select * into lama from public.answers
    where session_id = p_session and nomor = p_nomor;

  if not found then
    insert into public.answers (session_id, user_id, nomor, pertanyaan, jawaban, status)
      values (p_session, p_user, p_nomor, sesi.pertanyaan_aktif, p_jawaban, 'diproses');
    return 'boleh';
  end if;

  if lama.status = 'selesai'
     or (lama.status = 'diproses' and lama.diproses_at > now() - interval '3 minutes') then
    return 'sudah_dijawab';
  end if;

  if lama.percobaan >= 3 then
    return 'percobaan_habis';
  end if;

  update public.answers
    set jawaban = p_jawaban, status = 'diproses',
        percobaan = lama.percobaan + 1, diproses_at = now()
    where id = lama.id;
  return 'boleh';
end;
$$;

revoke execute on function public.klaim_jawaban(uuid, uuid, int, text) from public, anon, authenticated;
grant execute on function public.klaim_jawaban(uuid, uuid, int, text) to service_role;
