---
name: tambah-fitur-taskflow
description: Menambah atau mengubah fitur di TaskFlow (API /api/tasks, validasi, komponen tugas, skema database) dengan perubahan seminimal mungkin, tes Vitest, dan npm test. Pakai saat user bilang "tambah fitur", "bikin fitur baru", "tambahkan field/filter/kolom", atau minta mengubah perilaku aplikasi tugas.
---

# Tambah fitur TaskFlow

Ikuti langkah ini berurutan. Aturan di `CLAUDE.md` tetap berlaku (semua akses data lewat `/api/tasks`, tidak ada secret key di aplikasi, RLS tetap aktif, jawab dalam bahasa Indonesia).

## 1. Baca dulu kode yang ada

Sebelum menulis kode, baca bagian yang akan disentuh fitur ini:

- **API**: `src/app/api/tasks/route.ts` (GET daftar, POST), `src/app/api/tasks/[id]/route.ts`, `src/app/api/tasks/categories/route.ts`.
- **Helper API**: `src/lib/api/auth.ts` (`requireUser`), `src/lib/api/responses.ts` (`json`, `readJson`, `validationError`, `dbError`, `notFound`).
- **Validasi**: `src/lib/validation/task.ts`. Schema memakai `z.strictObject`, jadi field baru yang tidak didaftarkan akan **ditolak 400**.
- **Client**: `src/lib/api/tasks-client.ts` (satu-satunya pintu frontend ke API) dan komponen di `src/components/tasks/` (mulai dari `TaskBoard.tsx`).
- **Skema**: `supabase/migrations/` dan `src/types/database.ts` (ditulis manual).
- **Tes yang mirip**: `tests/unit/` dan `tests/rls/`.

Cari helper yang sudah ada sebelum membuat yang baru (`grep -rn` di `src/`).

## 2. Rencanakan perubahan terkecil

Tulis singkat ke user file mana saja yang akan diubah, lalu kerjakan. Prinsipnya:

- Ubah file yang sudah ada, jangan buat lapisan atau abstraksi baru.
- Jangan refactor, rename, atau merapikan kode yang tidak terkait fitur.
- Jangan tambah dependency kalau bisa dikerjakan dengan yang sudah ada (Zod, Supabase, Tailwind).
- Ikuti pola yang sudah ada: handler diawali `requireUser()`, balasan lewat helper `responses.ts`, filter per user diserahkan ke RLS (tanpa `.eq("user_id", ...)`), `user_id` tidak pernah diambil dari body.
- Teks UI, pesan error, dan komentar dalam bahasa Indonesia.

Kalau fitur butuh kolom baru, urutannya:

1. Migration baru `supabase/migrations/00N_<nama>.sql` (jangan ubah `001_tasks.sql`). Tambahkan CHECK constraint yang sama dengan batas Zod.
2. Update `src/types/database.ts` (`Row`, `Insert`, `Update`).
3. Update schema di `src/lib/validation/task.ts`.
4. Update handler, `tasks-client.ts`, lalu komponen.
5. Beri tahu user bahwa migration harus dijalankan manual di SQL Editor Supabase.

## 3. Tulis tes Vitest

Tes ada di `tests/**/*.test.ts`. Nama `describe`/`it` dalam bahasa Indonesia, ikuti gaya file yang sudah ada.

- **Logika murni** (validasi Zod, util di `src/lib/utils/`): tambah ke `tests/unit/`, misalnya perluas `tests/unit/validation.test.ts`. Uji kasus valid dan kasus yang harus ditolak.
- **Akses data / RLS** (kolom baru, query baru): tambah ke `tests/rls/` memakai helper `tests/helpers/supabase.ts` (`createAdminClient`, `createUserClient`, `createTestUser`, `signInAs`). Buat user dengan `runId` unik dan hapus di `afterAll`. Pastikan user lain tidak bisa melihat atau mengubah data baru.
- Route handler bergantung pada `cookies()` Next.js, jadi tidak dites langsung. Pindahkan logika yang perlu dites ke fungsi murni di `src/lib/`, lalu tes fungsi itu.

## 4. Jalankan tes dan laporkan

```bash
npx vitest run tests/unit/<file>.test.ts   # saat iterasi
npm run lint
npm test                                    # wajib sebelum bilang selesai
```

- Kalau ada yang gagal, perbaiki lalu jalankan ulang.
- Kalau tes RLS tidak bisa jalan (misalnya `SUPABASE_SECRET_KEY` belum ada di `.secrets.test.local`), katakan terus terang dan sebutkan tes mana yang sudah lulus. Jangan klaim selesai.
- Jangan pernah memindahkan secret key ke file `.env*` supaya tes jalan.

Laporan akhir ke user: file yang diubah, tes yang ditambahkan, hasil `npm test` dan `npm run lint`, serta langkah manual yang masih perlu (migration, dsb.).
