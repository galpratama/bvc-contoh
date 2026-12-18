-- Catatan "feedback ini membantu?" dari halaman latihan.

create table public.feedback_log (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null references public.sessions (id) on delete cascade,
  membantu   boolean not null,
  komentar   text check (char_length(komentar) <= 500),
  label      text,
  created_at timestamptz not null default now()
);

grant select, insert on public.feedback_log to authenticated;
grant select, insert, update, delete on public.feedback_log to service_role;
