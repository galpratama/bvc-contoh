-- 001_tasks.sql
-- Tabel tugas milik masing-masing user. RLS aktif sejak tabel dibuat.

create extension if not exists pg_trgm with schema extensions;

create type public.task_priority as enum ('low', 'medium', 'high');

create table public.tasks (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null default auth.uid()
               references auth.users (id) on delete cascade,
  title        text not null
               check (char_length(btrim(title)) between 1 and 200),
  description  text
               check (description is null or char_length(description) <= 5000),
  priority     public.task_priority not null default 'medium',
  due_date     date,
  category     text
               check (category is null or char_length(btrim(category)) between 1 and 50),
  is_done      boolean not null default false,
  completed_at timestamptz,
  created_at   timestamptz not null default now(),
  updated_at   timestamptz not null default now()
);

-- Row Level Security: wajib aktif di migration pertama
alter table public.tasks enable row level security;

create policy "tasks_select_own" on public.tasks
  for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "tasks_insert_own" on public.tasks
  for insert to authenticated
  with check ((select auth.uid()) = user_id);

create policy "tasks_update_own" on public.tasks
  for update to authenticated
  using ((select auth.uid()) = user_id)
  with check ((select auth.uid()) = user_id);

create policy "tasks_delete_own" on public.tasks
  for delete to authenticated
  using ((select auth.uid()) = user_id);

-- User yang belum login tidak punya akses sama sekali
revoke all on public.tasks from anon;

-- Project Supabase cloud tidak lagi memberi izin otomatis ke tabel baru (sejak 30 Okt 2026).
-- GRANT membuka tabel untuk user yang login; RLS di atas tetap menyaring barisnya.
grant select, insert, update, delete on public.tasks to authenticated;

-- Index
create index tasks_user_created_idx on public.tasks (user_id, created_at desc);
create index tasks_user_due_idx     on public.tasks (user_id, due_date);
create index tasks_title_trgm_idx   on public.tasks using gin (title extensions.gin_trgm_ops);

-- updated_at dan completed_at diisi otomatis
create function public.tasks_set_timestamps()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  if new.is_done and (tg_op = 'INSERT' or not old.is_done) then
    new.completed_at := now();
  elsif not new.is_done then
    new.completed_at := null;
  end if;
  return new;
end;
$$;

create trigger tasks_set_timestamps
  before insert or update on public.tasks
  for each row execute function public.tasks_set_timestamps();
