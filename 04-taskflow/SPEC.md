# Spec mini: TaskFlow

## Tujuan
Pengelola tugas harian untuk banyak orang dalam satu database. Tiap orang login dan hanya melihat tugasnya sendiri.

## Pengguna (akun QA fiktif)
- Rara: rara@taskflow.test
- Bima: bima@taskflow.test

## Fitur
1. Login dan logout dengan email + password
2. Tambah, ubah, hapus tugas
3. Tandai selesai atau belum
4. Tiap tugas punya judul, deskripsi, prioritas (low, medium, high), tanggal jatuh tempo, kategori
5. Pencarian judul
6. Data tersimpan di database, tidak hilang saat halaman dimuat ulang

## Aturan wajib
- Tiap user hanya lihat tugasnya sendiri
- RLS aktif sejak tabel dibuat, di migration pertama
- Semua akses data lewat route handler `/api/tasks` dengan sesi user
- Judul kosong ditolak (400), tanpa login ditolak (401)
- Secret key tidak dipakai di aplikasi. Browser hanya memegang publishable key

## Stack
- Next.js + TypeScript + Tailwind
- Supabase: Postgres + Auth
- Node.js 24 atau 26
- Deploy: Cloudflare Workers lewat OpenNext

## Yang tidak dikerjakan
- Tidak ada pendaftaran publik dari aplikasi (akun QA dibuat manual)
- Tidak ada berbagi tugas antar user
- Tidak ada notifikasi email
