-- LatihIn: migration pertama.
-- Tabel: sessions, answers, pemakaian, payments.
-- Prinsip: browser (role authenticated) hanya boleh SELECT baris miliknya sendiri.
-- Semua penulisan dilakukan server memakai secret key (role service_role, bypass RLS).
-- Jalankan sekali di Supabase SQL Editor.

begin;

-- =========================================================================
-- sessions: satu sesi latihan interview (5 pertanyaan)
-- =========================================================================
create table public.sessions (
  id               uuid primary key default gen_random_uuid(),
  user_id          uuid not null references auth.users (id) on delete cascade,
  posisi           text not null check (char_length(posisi) between 1 and 100),
  status           text not null default 'berjalan' check (status in ('berjalan', 'selesai')),
  nomor_aktif      int  not null default 1 check (nomor_aktif between 1 and 5),
  pertanyaan_aktif text,
  ringkasan        text,
  created_at       timestamptz not null default now()
);

create index sessions_user_id_idx on public.sessions (user_id, created_at desc);

-- =========================================================================
-- answers: jawaban user per pertanyaan + feedback AI
-- =========================================================================
create table public.answers (
  id         uuid primary key default gen_random_uuid(),
  session_id uuid not null references public.sessions (id) on delete cascade,
  user_id    uuid not null references auth.users (id) on delete cascade,
  nomor      int  not null check (nomor between 1 and 5),
  pertanyaan text not null,
  jawaban    text not null check (char_length(jawaban) between 1 and 1500),
  feedback   text,
  created_at timestamptz not null default now(),
  unique (session_id, nomor)
);

create index answers_user_id_idx on public.answers (user_id);

-- =========================================================================
-- pemakaian: satu baris per sesi yang memakai kuota (gratis atau paket)
-- =========================================================================
create table public.pemakaian (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references auth.users (id) on delete cascade,
  session_id uuid not null unique references public.sessions (id) on delete cascade,
  jenis      text not null check (jenis in ('gratis', 'paket')),
  tanggal    date not null default ((now() at time zone 'Asia/Jakarta')::date),
  created_at timestamptz not null default now()
);

create index pemakaian_user_jenis_tanggal_idx on public.pemakaian (user_id, jenis, tanggal);

-- =========================================================================
-- payments: pembelian paket 20 sesi lewat Mayar
-- Sisa paket = 20 x payments lunas - pemakaian jenis 'paket'
-- =========================================================================
create table public.payments (
  id                   uuid primary key default gen_random_uuid(),
  user_id              uuid not null references auth.users (id) on delete cascade,
  harga                int  not null check (harga > 0),
  mayar_invoice_id     text not null unique,
  mayar_transaction_id text not null unique,
  link                 text not null,
  status               text not null default 'menunggu'
                         check (status in ('menunggu', 'lunas', 'kedaluwarsa')),
  lunas_at             timestamptz,
  created_at           timestamptz not null default now(),
  check ((status = 'lunas') = (lunas_at is not null))
);

create index payments_user_status_idx on public.payments (user_id, status);

-- =========================================================================
-- Row Level Security: aktif di keempat tabel
-- =========================================================================
alter table public.sessions  enable row level security;
alter table public.answers   enable row level security;
alter table public.pemakaian enable row level security;
alter table public.payments  enable row level security;

-- Hanya policy SELECT untuk user. Tidak ada policy INSERT/UPDATE/DELETE
-- untuk authenticated di tabel mana pun, jadi semua tulis ditolak RLS
-- kecuali dari service_role (secret key) di server.
create policy "sessions: baca milik sendiri"
  on public.sessions for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "answers: baca milik sendiri"
  on public.answers for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "pemakaian: baca milik sendiri"
  on public.pemakaian for select to authenticated
  using ((select auth.uid()) = user_id);

create policy "payments: baca milik sendiri"
  on public.payments for select to authenticated
  using ((select auth.uid()) = user_id);

-- =========================================================================
-- GRANT eksplisit (project baru tidak memberi izin otomatis ke tabel baru)
-- =========================================================================
revoke all on public.sessions, public.answers, public.pemakaian, public.payments
  from anon, authenticated;

grant select on public.sessions, public.answers, public.pemakaian, public.payments
  to authenticated;

grant select, insert, update, delete
  on public.sessions, public.answers, public.pemakaian, public.payments
  to service_role;

commit;
