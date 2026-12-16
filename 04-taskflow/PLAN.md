# Rencana Implementasi TaskFlow

## Context
Repo `taskflow` masih kosong, isinya cuma `SPEC.md`. Tujuannya: todo app multi-user. Tiap user login dengan email + password dan hanya bisa melihat tugasnya sendiri. Stack: Next.js (App Router) + TypeScript + Tailwind, Supabase (Postgres + Auth) lewat `@supabase/ssr`, Node 24, deploy ke Cloudflare Workers lewat OpenNext.

Aturan wajib dari spec yang membentuk desain:
- RLS aktif di migration pertama, di statement yang sama saat tabel dibuat.
- **Semua** akses data tugas lewat `/api/tasks`. Komponen client tidak boleh query tabel langsung.
- Judul kosong → 400, tanpa sesi → 401.
- Tidak ada secret/service-role key di aplikasi. Hanya publishable key.
- Tidak ada signup publik. Akun QA (rara@ / bima@taskflow.test) dibuat manual.

## Keputusan desain
- **Kategori = kolom `text` bebas** di tabel `tasks`, bukan tabel terpisah. Spec tidak minta kelola kategori. Dropdown filter diisi dari daftar kategori unik milik user (endpoint `/api/tasks/categories`).
- **Prioritas = enum Postgres** `task_priority ('low','medium','high')`.
- **Auth (login/logout) lewat Server Actions** yang memakai server client `@supabase/ssr`, jadi cookie sesi di-set di server. Ini auth, bukan akses data tugas, jadi tidak melanggar aturan `/api/tasks`.
- **Verifikasi sesi di route handler** pakai `supabase.auth.getClaims()` (validasi JWT). Jangan percaya `getSession()` di server.
- **Validasi input pakai Zod**, dibagi bersama antara form client dan route handler.
- **Data fetching di client**: daftar tugas diambil dari `/api/tasks` dengan `fetch`, lalu disimpan di state lokal. Setelah mutasi, update optimistik lalu refetch. Tanpa library tambahan (SWR/React Query opsional, tidak wajib).
- **Pencarian**: `ilike '%q%'` pada `title`. Karakter `%`, `_`, `\` di-escape. Ada index trigram supaya tetap cepat.

## Struktur folder
```
taskflow/
├── SPEC.md
├── .env.example                  # NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
├── .nvmrc                        # 24
├── package.json                  # "engines": { "node": ">=24" }
├── next.config.ts
├── open-next.config.ts           # @opennextjs/cloudflare
├── wrangler.jsonc
├── middleware.ts                 # refresh sesi + redirect (lihat catatan Cloudflare)
├── supabase/
│   ├── config.toml               # dari `supabase init`, enable_signup = false
│   ├── migrations/
│   │   └── 001_tasks.sql         # migration berikutnya: 002_..., 003_... (CLI mengurutkan prefix angka)
│   └── seed.sql                  # (opsional, lokal) contoh tugas untuk QA
├── src/
│   ├── app/
│   │   ├── layout.tsx
│   │   ├── globals.css           # Tailwind
│   │   ├── page.tsx              # redirect → /tasks atau /login
│   │   ├── login/
│   │   │   ├── page.tsx
│   │   │   └── actions.ts        # login(), server action
│   │   ├── auth/
│   │   │   └── actions.ts        # logout(), server action
│   │   ├── tasks/
│   │   │   └── page.tsx          # server component: cek user, render <TaskBoard/>
│   │   └── api/
│   │       └── tasks/
│   │           ├── route.ts               # GET (list+search+filter), POST
│   │           ├── [id]/route.ts          # GET, PATCH, DELETE
│   │           └── categories/route.ts    # GET kategori unik
│   ├── components/
│   │   ├── auth/LoginForm.tsx
│   │   ├── auth/LogoutButton.tsx
│   │   ├── tasks/TaskBoard.tsx            # container client: state, fetch, handler
│   │   ├── tasks/TaskToolbar.tsx          # SearchInput + filter
│   │   ├── tasks/SearchInput.tsx          # debounce 300ms
│   │   ├── tasks/TaskFilters.tsx          # status / prioritas / kategori
│   │   ├── tasks/TaskList.tsx
│   │   ├── tasks/TaskItem.tsx             # checkbox selesai, badge, tombol edit/hapus
│   │   ├── tasks/TaskForm.tsx             # dipakai untuk create & edit
│   │   ├── tasks/TaskFormDialog.tsx       # modal yang membungkus TaskForm
│   │   ├── tasks/DeleteConfirmDialog.tsx
│   │   ├── tasks/PriorityBadge.tsx
│   │   ├── tasks/DueDateLabel.tsx         # tandai "lewat tempo" / "hari ini"
│   │   ├── ui/ (Button, Input, Select, Textarea, Dialog, EmptyState, Spinner)
│   │   └── toast/ToastProvider.tsx        # context + useToast() + viewport
│   ├── lib/
│   │   ├── supabase/
│   │   │   ├── server.ts         # createServerClient + cookies() dari next/headers
│   │   │   ├── middleware.ts     # updateSession(request)
│   │   │   └── client.ts         # createBrowserClient (hanya kalau perlu, misal onAuthStateChange)
│   │   ├── api/
│   │   │   ├── auth.ts           # requireUser(): { supabase, userId } | Response 401
│   │   │   ├── responses.ts      # json(), badRequest(), unauthorized(), notFound()
│   │   │   └── tasks-client.ts   # wrapper fetch bertipe untuk frontend
│   │   ├── validation/task.ts    # Zod: taskCreateSchema, taskUpdateSchema, listQuerySchema
│   │   └── utils/escape-like.ts
│   └── types/
│       ├── database.ts           # hasil `supabase gen types typescript`
│       └── task.ts               # Task, Priority, TaskFilters
└── tests/
    ├── unit/validation.test.ts   # Vitest
    ├── api/tasks.test.ts         # integration ke Supabase lokal (401/400/RLS)
    └── e2e/tasks.spec.ts         # Playwright: login → CRUD → search → logout
```

## Skema database (migration pertama)
`supabase/migrations/001_tasks.sql` (RLS + 4 policy `user_id = auth.uid()` dalam file yang sama dengan `create table`):
```sql
create extension if not exists pg_trgm with schema extensions;

create type public.task_priority as enum ('low', 'medium', 'high');

create table public.tasks (
  id          uuid primary key default gen_random_uuid(),
  user_id     uuid not null default auth.uid()
              references auth.users(id) on delete cascade,
  title       text not null
              check (char_length(btrim(title)) between 1 and 200),
  description text check (description is null or char_length(description) <= 5000),
  priority    public.task_priority not null default 'medium',
  due_date    date,
  category    text check (category is null or char_length(btrim(category)) between 1 and 50),
  is_done     boolean not null default false,
  completed_at timestamptz,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

-- RLS langsung aktif
alter table public.tasks enable row level security;

create policy "tasks_select_own" on public.tasks
  for select to authenticated using ((select auth.uid()) = user_id);
create policy "tasks_insert_own" on public.tasks
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "tasks_update_own" on public.tasks
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "tasks_delete_own" on public.tasks
  for delete to authenticated using ((select auth.uid()) = user_id);

revoke all on public.tasks from anon;

-- Index
create index tasks_user_created_idx on public.tasks (user_id, created_at desc);
create index tasks_user_due_idx     on public.tasks (user_id, due_date);
create index tasks_title_trgm_idx   on public.tasks using gin (title extensions.gin_trgm_ops);

-- updated_at + completed_at otomatis
create function public.tasks_set_timestamps() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  if new.is_done and (tg_op = 'INSERT' or not old.is_done) then
    new.completed_at := now();
  elsif not new.is_done then
    new.completed_at := null;
  end if;
  return new;
end $$;

create trigger tasks_set_timestamps
  before insert or update on public.tasks
  for each row execute function public.tasks_set_timestamps();
```
Catatan: `user_id` tidak pernah diterima dari body request. Nilainya diisi `auth.uid()` lewat default dan dijaga policy `with check`.

## Endpoint API
Setiap handler memanggil `requireUser()` (`src/lib/api/auth.ts`) terlebih dahulu. Fungsi ini membuat server client dari cookie lalu menjalankan `getClaims()`. Kalau tidak ada sesi → `401 { error: "Unauthorized" }`. Semua query memakai client yang membawa JWT user, jadi RLS ikut berlaku.

| Method | Path | Input | Sukses | Error |
|---|---|---|---|---|
| GET | `/api/tasks` | query: `q`, `status` (`all`\|`active`\|`done`), `priority`, `category`, `sort` (`created`\|`due`\|`priority`) | 200 `{ tasks: Task[] }` | 400 query tidak valid, 401 |
| POST | `/api/tasks` | body: `{ title, description?, priority?, due_date?, category? }` | 201 `{ task }` | 400 (judul kosong/whitespace, field tidak valid, JSON rusak), 401 |
| GET | `/api/tasks/[id]` | – | 200 `{ task }` | 400 id bukan uuid, 401, 404 |
| PATCH | `/api/tasks/[id]` | body parsial (field di atas + `is_done`). Toggle selesai = `PATCH { is_done }` | 200 `{ task }` | 400 (termasuk `title: ""`), 401, 404 |
| DELETE | `/api/tasks/[id]` | – | 204 | 400, 401, 404 |
| GET | `/api/tasks/categories` | – | 200 `{ categories: string[] }` | 401 |

Detail:
- Zod `title: z.string().trim().min(1).max(200)`, jadi string kosong dan whitespace saja → 400 dengan `{ error, issues }`. Constraint DB jadi lapisan kedua.
- Kalau body berisi field yang tidak dikenal (misal `user_id`, `id`), schema `.strict()` menolaknya dengan 400.
- 404: update/delete/select pakai `.eq('id', id).select().maybeSingle()`. Kalau hasilnya null, berarti baris tidak ada atau milik user lain (RLS menyembunyikannya), jadi responsnya 404. Dengan begitu keberadaan data user lain tidak bocor.
- Semua response diberi `Cache-Control: no-store`.
- Urutan default: belum selesai dulu, lalu `due_date asc nulls last`, lalu `created_at desc`.

## Auth & sesi
- `src/lib/supabase/server.ts`: `createServerClient(url, publishableKey, { cookies: { getAll, setAll } })` dengan `await cookies()`.
- `middleware.ts` → `updateSession()`: refresh token di setiap request. Kalau user belum login dan membuka `/tasks`, redirect ke `/login`. Kalau sudah login dan membuka `/login`, redirect ke `/tasks`. `/api/*` tidak di-redirect, cukup balas 401 dari handler.
- `login()` server action: `signInWithPassword`. Kalau gagal, tampilkan pesan generik "Email atau password salah". Kalau berhasil, `redirect('/tasks')`.
- `logout()` server action: `signOut()` → `redirect('/login')`.
- Halaman `/tasks` (server component) memeriksa user lagi (defense in depth) dan meneruskan email user ke header.
- Env hanya `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Tidak ada secret key di `.env` aplikasi. Signup dimatikan di Supabase Auth settings.

## Komponen frontend
- **`/login`**: `LoginForm` (email, password, pending state lewat `useActionState`, pesan error).
- **`/tasks`**: header (judul app, email user, `LogoutButton`) + `TaskBoard`.
- **`TaskBoard`** (client): state `tasks`, `filters`, `loading`, `error`. Mengambil data dari `tasks-client.ts` setiap kali filter berubah. Menyediakan handler `create/update/toggle/delete`. Toggle dan delete memakai update optimistik dengan rollback kalau gagal.
- **`TaskToolbar`**: `SearchInput` (debounce, sinkron ke URL `?q=` supaya bertahan saat reload), `TaskFilters` (status, prioritas, kategori), tombol "Tugas baru".
- **`TaskList` / `TaskItem`**: checkbox selesai (judul dicoret kalau selesai), `PriorityBadge` (warna low/medium/high), `DueDateLabel` (merah kalau lewat tempo), chip kategori, tombol edit/hapus.
- **`TaskFormDialog` + `TaskForm`**: field judul (wajib), deskripsi, prioritas (select), tanggal jatuh tempo (`<input type="date">`), kategori (input dengan `<datalist>` dari `/api/tasks/categories`). Memakai schema Zod yang sama untuk validasi client. Error 400 dari server ditampilkan per field.
- **`DeleteConfirmDialog`**, **`EmptyState`** (dua varian: belum ada tugas / tidak ada hasil pencarian).
- **Toast notifikasi** (`ToastProvider` di `app/layout.tsx`, hook `useToast()`): dibuat sendiri dengan React context + Tailwind, tanpa dependency tambahan. Varian `success` / `error` / `info`, hilang otomatis setelah 4 detik, bisa ditutup manual, wadahnya `role="status"` + `aria-live="polite"`. Toast muncul untuk:
  - sukses: tugas dibuat / diperbarui / dihapus / ditandai selesai atau belum;
  - error: 400 (pesan validasi dari server), 401 (sesi habis → toast lalu redirect `/login`), 404, gagal jaringan / 500, termasuk saat update optimistik di-rollback;
  - login gagal dan logout berhasil.
  `tasks-client.ts` melempar `ApiError { status, message, issues }` supaya `TaskBoard` bisa memilih pesan toast yang tepat.
- Aksesibilitas dasar: label di setiap input, fokus dijebak di dalam dialog, tombol bisa dioperasikan dengan keyboard.

## Langkah implementasi
**Fase 1: Database + backend (dikerjakan pertama)**
1. Scaffold: `npx create-next-app@latest` (TS, Tailwind, App Router, `src/`), `.nvmrc`=24, pasang `@supabase/supabase-js @supabase/ssr zod`, plus dev deps `vitest supabase`.
2. `supabase init` (set `enable_signup = false`), tulis `supabase/migrations/001_tasks.sql`, `supabase start`, `supabase db reset`, lalu `supabase gen types typescript --local > src/types/database.ts`.
3. Buat akun QA Rara & Bima secara manual lewat Studio lokal (Auth → Add user). Akun dibuat di luar aplikasi, jadi aplikasi tidak memerlukan secret key.
4. `.env.example` / `.env.local` hanya berisi `NEXT_PUBLIC_SUPABASE_URL` + `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`.
5. `lib/supabase/server.ts`, `lib/supabase/middleware.ts`, `middleware.ts`.
6. `lib/validation/task.ts`, `lib/api/auth.ts` (`requireUser` → 401), `lib/api/responses.ts`, `lib/utils/escape-like.ts`.
7. Route handler `/api/tasks`, `/api/tasks/[id]`, `/api/tasks/categories`. Urutannya: 401 dicek dulu, setelah itu validasi Zod (400).
8. Login/logout server actions (minimal) supaya ada cara mendapatkan cookie sesi untuk menguji API.
9. Unit test validasi + test API (skenario 401/400/RLS di bagian Verifikasi), lalu audit secret.

**Fase 2: Frontend**
10. `ToastProvider`, komponen `ui/`, halaman `/login` dan `/tasks` beserta semua komponen tugas.
11. E2E Playwright.

**Fase 3: Deploy**
12. Setup OpenNext Cloudflare (`@opennextjs/cloudflare`, `wrangler.jsonc`, `nodejs_compat`), env di Cloudflare (hanya URL + publishable key), `npm run preview` lalu deploy. Migration di-push ke project Supabase dengan `supabase db push`.

## Risiko yang perlu dicek saat scaffolding
- **Middleware di OpenNext Cloudflare**: di Next.js 16, `middleware.ts` diganti nama menjadi `proxy.ts` dan berjalan di runtime Node. Cek apakah versi `@opennextjs/cloudflare` yang terpasang sudah mendukung `proxy.ts`. Kalau belum, tetap pakai `middleware.ts` (runtime edge). `@supabase/ssr` jalan di keduanya.
- Pastikan `@supabase/ssr` dan `supabase-js` versi terbaru mendukung publishable key (`sb_publishable_…`) dan `getClaims()`.

## Verifikasi
1. **Unit (Vitest)**: schema Zod menolak `""`, `"   "`, prioritas di luar enum, tanggal tidak valid, field asing (`user_id`).
2. **API integration** (terhadap Supabase lokal + `next dev`):
   - Tanpa cookie, setiap endpoint → 401.
   - POST `{title:""}` dan `{title:"  "}` → 400.
   - Login sebagai Rara, buat tugas. Login sebagai Bima: GET list tidak memuat tugas Rara, lalu GET/PATCH/DELETE id tugas Rara → 404.
   - Pencarian `q=%` tidak mengembalikan semua baris (escape bekerja).
3. **RLS langsung di DB**: dengan publishable key + JWT Bima, `select * from tasks` hanya mengembalikan baris Bima. Dengan anon (tanpa login) → 0 baris / ditolak.
4. **E2E (Playwright)**: login Rara → tambah tugas lengkap → edit → toggle selesai → cari judul → reload (data tetap ada, `?q=` tetap terisi) → hapus → logout → buka `/tasks` lalu diarahkan ke `/login`.
5. **Audit secret**: `grep -rE "service_role|sb_secret|SUPABASE_SECRET|SERVICE_ROLE" src/ .next/ .env*` kosong. Cek bundle client hanya berisi publishable key. Test API dan RLS juga hanya memakai publishable key + login sebagai user QA, tanpa secret key.
6. **Toast**: buat/edit/hapus/toggle memunculkan toast sukses. Mematikan `supabase stop` di tengah sesi memunculkan toast error dan update optimistik di-rollback. Menghapus cookie lalu melakukan aksi memunculkan toast 401 dan redirect ke `/login`.
7. **Preview Cloudflare**: `npm run preview` (wrangler lokal), ulangi skenario E2E singkat.
