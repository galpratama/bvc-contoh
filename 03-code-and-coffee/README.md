# Code & Coffee

Blog pribadi Ayu (tech writer). Spesifikasi lengkap ada di [SPEC.md](SPEC.md).

- **Next.js 16** (App Router, TypeScript, Tailwind) yang di-deploy ke **Cloudflare Workers** lewat **OpenNext**
- **Supabase** untuk Postgres dan Auth. Hanya Project URL dan publishable key yang dipakai; secret key tidak dipakai sama sekali.
- Pembaca: `/`, `/article/[slug]`, `/category/[slug]`, `/search`, `/about`
- Admin (login email + password): `/admin`, `/admin/articles`, `/admin/articles/new`, `/admin/articles/edit/[id]`

## 1. Menjalankan secara lokal

Butuh Node.js 22 atau lebih baru (proyek ini dites dengan Node 24).

```bash
npm install
cp .env.example .env.local   # lalu isi nilainya, lihat bagian 2
npm run dev                  # http://localhost:3000
```

Persiapan Supabase, cukup sekali per project:

1. Jalankan `supabase/schema.sql` lalu `supabase/seed.sql` di SQL Editor.
2. **Authentication > Sign In / Providers**: matikan *Allow new users to sign up*.
3. **Authentication > Users > Add user**: buat akun admin (mis. `ayu@example.com`).
4. Jadikan admin pemilik artikel contoh. Artikel seed belum punya `author_id`, jadi tanpa langkah ini artikel tersebut tidak muncul di admin dan tidak bisa diedit:

   ```sql
   update articles
   set author_id = (select id from auth.users where email = 'ayu@example.com')
   where author_id is null;
   ```

## 2. Isi `.env.local`

```bash
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co        # Project Settings > API
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...  # BUKAN sb_secret_...
```

- Hanya dua variabel ini yang dipakai. Keduanya boleh terlihat publik; keamanan data dijaga RLS di `supabase/schema.sql`.
- Untuk Supabase lokal (`supabase start`), URL-nya `http://127.0.0.1:54321`.
- `.env.local` tidak di-commit (sudah ada di `.gitignore`).

> **Penting:** variabel `NEXT_PUBLIC_` **ditanam ke kode saat build**, bukan dibaca saat Worker berjalan. Nilainya harus sudah ada ketika `npm run preview` atau `npm run deploy` dijalankan. Build akan berhenti dengan pesan jelas kalau salah satunya kosong atau berisi secret key.

## 3. Preview di runtime Workers (lokal)

```bash
npm run preview   # build OpenNext lalu jalan di workerd, http://localhost:8787
```

Ini menjalankan kode yang sama persis dengan yang akan di-deploy. Pakai sebelum deploy untuk memastikan semuanya jalan di Workers, bukan hanya di `npm run dev`.

## 4. Deploy ke Cloudflare Workers

Sekali saja: buat akun Cloudflare, lalu login dari terminal.

```bash
npx wrangler login
```

Deploy, dengan nilai **Supabase produksi** (project online, bukan `127.0.0.1`):

```bash
NEXT_PUBLIC_SUPABASE_URL=https://xxxx.supabase.co \
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_xxxx \
npm run deploy
```

- Environment variable di shell mengalahkan isi `.env.local`, jadi `.env.local` tetap bisa menunjuk ke Supabase lokal untuk development. Cara lain: isi `.env.local` dengan nilai produksi sebelum deploy.
- Sebelum build, `npm run deploy` otomatis menjalankan `predeploy` (`scripts/cek-env-deploy.ts`). Deploy dibatalkan kalau URL masih lokal, bukan https, atau key-nya bukan publishable key.
- Worker bernama `blog-code-coffee` dan akan tersedia di `https://blog-code-coffee.<subdomain-akun>.workers.dev`.
- Kalau nanti deploy lewat Git (Cloudflare Workers Builds), isi kedua variabel di **Settings > Build > Variables**. Itu *build* variables, bukan runtime variables.

## 5. Checklist tes sesudah deploy

Buka URL `workers.dev` hasil deploy:

**Pembaca**
- [ ] Homepage tampil: hero, artikel unggulan, grid artikel terbaru, 4 kategori
- [ ] Halaman artikel tampil lengkap: markdown, artikel terkait, tombol share
- [ ] Halaman kategori dan `/about` tampil
- [ ] Ikon search di header: mengetik "react" memunculkan hasil tanpa menekan Enter
- [ ] URL ngawur (mis. `/tidak-ada`) menampilkan halaman 404
- [ ] Buka satu artikel, lalu di admin angka **Total Views** bertambah

**Admin**
- [ ] `/admin` tanpa login dialihkan ke `/admin/login`
- [ ] Password salah menampilkan pesan error
- [ ] Login dengan akun admin berhasil, email tampil di header
- [ ] Simpan artikel baru sebagai **draft**: muncul di admin, tapi URL-nya di blog menampilkan 404 dan tidak muncul di pencarian
- [ ] **Publish** draft tadi: muncul di homepage
- [ ] Edit lalu Delete artikel tes (dengan dialog konfirmasi)
- [ ] Logout kembali ke `/admin/login`, dan `/admin` terkunci lagi

**Keamanan (orang lain tidak bisa daftar atau mengubah data)**
- [ ] Tidak ada tombol atau halaman daftar di mana pun
- [ ] Jalankan `npm run cek-rls` dengan `.env.local` berisi nilai **produksi**. Kelima cek harus **LULUS**:
      insert, update, dan delete ditolak; draft tidak terbaca; **signUp ditolak** (`signup_disabled`)
- [ ] Cek draft hanya bermakna kalau ada minimal satu draft: simpan satu draft dulu sebelum menjalankan
- [ ] Di Supabase **Authentication > Users** tidak ada akun selain admin

## Perintah npm

| Perintah | Fungsi |
| --- | --- |
| `npm run dev` | Server development Next.js |
| `npm run build` | Build Next.js biasa |
| `npm run lint` | ESLint |
| `npm run preview` | Build OpenNext dan jalan di runtime Workers lokal |
| `npm run deploy` | Cek env, build, lalu deploy ke Cloudflare |
| `npm run cek-rls` | Buktikan RLS & signup-off dari sudut pandang pengunjung anonim |

## Catatan

- `cacheComponents` sengaja dimatikan di `next.config.ts` karena belum didukung OpenNext di Workers (request hang).
- Halaman yang membaca data dirender per request, jadi artikel baru langsung tampil tanpa build ulang. Cache R2 OpenNext tidak dipakai.
- Log produksi: dashboard Cloudflare > Workers > `blog-code-coffee` > Logs (`observability` aktif di `wrangler.jsonc`).
