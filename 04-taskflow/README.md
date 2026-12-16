# TaskFlow

Pengelola tugas harian multi-user. Next.js (App Router) + TypeScript + Tailwind, Supabase (Postgres + Auth) lewat `@supabase/ssr`, dideploy ke Cloudflare Workers dengan [OpenNext](https://opennext.js.org/cloudflare).

Spesifikasi: [SPEC.md](SPEC.md) · Rencana: [PLAN.md](PLAN.md)

## Persiapan lokal

Butuh Node.js 24 (lihat `.nvmrc`).

```bash
npm install
cp .env.example .env.local   # isi URL dan publishable key Supabase
```

| Variabel | Dipakai di | Keterangan |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | aplikasi (build + runtime) | URL project Supabase |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | aplikasi (build + runtime) | Publishable key (`sb_publishable_…`) |
| `SUPABASE_SECRET_KEY` | **hanya tes** | Simpan di `.secrets.test.local`, lihat di bawah |

Migration database ada di `supabase/migrations/001_tasks.sql` (tabel `tasks` + RLS). Jalankan di SQL Editor Supabase. Akun pengguna dibuat manual di dashboard Supabase, karena tidak ada pendaftaran publik.

## Perintah

| Perintah | Fungsi |
|---|---|
| `npm run dev` | Server dev Next.js |
| `npm test` | Unit test + tes isolasi RLS (Vitest) |
| `npm run lint` | ESLint |
| `npm run preview` | Build OpenNext lalu jalankan di runtime Workers lokal (`http://localhost:8787`) |
| `npm run deploy` | Build OpenNext lalu deploy ke Cloudflare Workers |

### Tes dan secret key

Tes RLS memakai client admin untuk membuat dan menghapus user tes, jadi butuh secret key. Simpan di **`.secrets.test.local`**, bukan di file `.env*`:

```bash
echo 'SUPABASE_SECRET_KEY=sb_secret_...' > .secrets.test.local
```

> **Penting:** OpenNext menanam isi **semua** file `.env*` (termasuk `.env.test.local`) ke bundle Worker. Kalau secret key ada di file `.env*`, nilainya ikut ter-upload saat deploy. `.secrets.test.local` hanya dibaca oleh `vitest.config.ts`. Sebagai pengaman, `npm run preview` dan `npm run deploy` menjalankan `scripts/check-worker-bundle.mjs`, yang membatalkan proses kalau secret key terdeteksi di `.open-next/`.

Tes RLS membuat dan menghapus user sungguhan di database yang dituju `.env.local`. Jangan jalankan terhadap database production.

## Deploy ke Cloudflare Workers

Nama Worker: **`taskflow`** (lihat `wrangler.jsonc`). Setelah deploy, alamatnya `https://taskflow.<subdomain-akun>.workers.dev`.

### Variabel `NEXT_PUBLIC_*` wajib ada saat build

`NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` dibaca **saat build**: Next.js menanam nilainya ke kode browser dan server. Mengisinya hanya sebagai variabel runtime Worker tidak cukup. Kalau saat build kosong, aplikasi gagal dengan pesan "wajib diisi di .env.local".

#### Opsi A: Workers Builds (deploy otomatis dari Git)

1. Cloudflare dashboard → **Workers & Pages** → **Create** → **Import a repository**, pilih repo ini.
2. Isi pengaturan build:
   - Build command: `npm run build:worker`
   - Deploy command: `npx opennextjs-cloudflare deploy`
3. Buka **Settings → Build → Build variables and secrets**, lalu tambahkan:
   - `NEXT_PUBLIC_SUPABASE_URL`
   - `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`
   - `NODE_VERSION` = `24` (opsional, kalau versi default berbeda)

   Ini variabel **build**, bukan variabel runtime di *Settings → Variables and Secrets*. Keduanya bukan nilai rahasia (publishable key memang boleh dipegang browser), jadi boleh bertipe *Text*.
4. Jangan tambahkan `SUPABASE_SECRET_KEY` di mana pun di Cloudflare. Aplikasi tidak memakainya.

#### Opsi B: deploy dari laptop

```bash
npx wrangler login      # sekali saja
npm run deploy          # membaca NEXT_PUBLIC_* dari .env.local saat build
```

Kalau variabel juga diisi di dashboard (*Settings → Variables and Secrets*), tambahkan **`--keep-vars`**. Tanpa itu, `wrangler deploy` menghapus variabel yang diisi lewat dashboard karena tidak ada di `wrangler.jsonc`:

```bash
npm run deploy -- --keep-vars
```

Argumen setelah `--` diteruskan ke `opennextjs-cloudflare deploy`, lalu ke `wrangler deploy`.

### Setelah deploy pertama: daftarkan URL di Supabase Auth

Tambahkan alamat Worker di Supabase dashboard → **Authentication → URL Configuration**:

- **Site URL**: `https://taskflow.<subdomain-akun>.workers.dev`, atau domain custom kalau ada.
- **Redirect URLs**: tambahkan `https://taskflow.<subdomain-akun>.workers.dev/**`.

Login email + password tetap bisa dipakai tanpa pengaturan ini. Tetapi semua link yang dikirim Supabase Auth (reset password, konfirmasi email, magic link) memakai Site URL dan hanya boleh mengarah ke URL yang terdaftar. Tanpa pengaturan ini, link tersebut mengarah ke `localhost`.

### Catatan runtime Cloudflare

- `src/proxy.ts` (refresh sesi dan redirect login) berjalan sebagai *Node.js middleware*. OpenNext menandai dukungan ini **experimental** di Cloudflare. Sudah dites dengan `npm run preview` (login, redirect, CRUD, logout). Tes ulang setiap kali `@opennextjs/cloudflare` di-upgrade.
- `cacheComponents` sengaja tidak diaktifkan di `next.config.ts`. Fitur itu belum didukung penuh OpenNext, dan halaman tugas jadi tidak dirender server di Workers.
- Tidak ada binding R2/KV. Halaman statis dilayani dari Workers static assets (`open-next.config.ts`).
