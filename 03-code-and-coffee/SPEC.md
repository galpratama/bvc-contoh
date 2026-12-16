# Spec mini: blog Code & Coffee

## Tujuan
Blog pribadi Ayu, tech writer, berisi tulisan soal coding dan tools. Pembaca membaca artikel tanpa login. Hanya Ayu yang bisa menulis, mengubah, dan menghapus artikel.

## Data blog (fiktif)
- Nama blog: Code & Coffee
- Tagline: "Thoughts on code, tech, and everything in between"
- Penulis: Ayu (tech writer)
- Email admin contoh: ayu@example.com

## Fitur publik (pembaca)
1. Homepage: artikel unggulan + daftar artikel terbaru
2. Halaman artikel: judul, tanggal terbit, kategori, waktu baca, isi markdown
3. Kategori: daftar artikel per kategori
4. Pencarian: cari di judul dan ringkasan
5. About: profil singkat Ayu

## Fitur admin (Ayu)
1. Login dengan email dan password
2. Tulis artikel baru, simpan sebagai draft atau terbitkan
3. Ubah dan hapus artikel
4. Statistik sederhana: jumlah artikel, draft, dan view

## Aturan data (RLS)
- Tabel `articles` punya kolom `author_id`, terisi id user yang login saat menyimpan
- Siapa pun boleh membaca artikel yang `published = true`
- Draft hanya bisa dibaca penulisnya
- Tulis, ubah, hapus hanya boleh kalau `author_id = auth.uid()`
- Jumlah view naik lewat fungsi `increment_view`, pengunjung tidak diberi izin UPDATE
- Pendaftaran publik dimatikan. Akun admin dibuat manual di dashboard

## Key
- Frontend hanya memakai Project URL dan publishable key (`sb_publishable_...`)
- Secret key (`sb_secret_...`) tidak dipakai sama sekali di proyek ini
- `.env.local` tidak di-commit

## Stack
- Next.js (dibangun bersama Claude Code), siap Cloudflare Workers lewat OpenNext
- Supabase: Postgres + Auth
- Hosting: Cloudflare Workers

## Yang tidak dikerjakan
- Tidak ada komentar pembaca, newsletter, atau pembayaran
- Tidak ada upload gambar (cover cukup URL)
- Tidak ada akun selain admin
