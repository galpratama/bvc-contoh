# Panduan Setup: Next.js + Supabase Auth (+ Cloudflare Workers)

Panduan ini untuk proyek Pre-order Ailene Coffee (lihat [PRD](../PRD.md)). Isinya diambil dari dokumentasi resmi per **16 Desember 2026**. Setiap bagian mencantumkan link sumbernya. Kalau ada yang berbeda dengan dokumentasi saat kamu membacanya, ikuti dokumentasinya.

## Versi saat panduan ini ditulis

Dicek dengan `npm view <paket> version` pada 16 Desember 2026:

| Paket | Versi terbaru |
|---|---|
| `next` | 16.5.2 |
| `@supabase/supabase-js` | 2.120.1 |
| `@supabase/ssr` | 0.12.7 |
| `@opennextjs/cloudflare` | 1.21.1 |
| `wrangler` | 4.174.0 |

Prasyarat:

- **Node.js 20.9 atau lebih baru.** Node 18 tidak lagi didukung sejak Next.js 16. ([Installation](https://nextjs.org/docs/app/getting-started/installation), [Next.js 16](https://nextjs.org/blog/next-16))
- TypeScript minimal 5.1. ([Next.js 16](https://nextjs.org/blog/next-16))
- Akun Supabase dan akun Cloudflare.

---

## 1. Hal penting di Next.js 16 yang memengaruhi proyek ini

Sumber: [Next.js 16](https://nextjs.org/blog/next-16), [Next.js 16.5](https://nextjs.org/blog/next-16-5)

- **`middleware.ts` diganti `proxy.ts`.** Fungsi yang diekspor juga berganti nama dari `middleware` ke `proxy`. Logikanya tetap sama. `proxy.ts` berjalan di runtime Node.js, dan opsi `runtime` tidak boleh diset di file ini (akan error). `middleware.ts` masih jalan untuk runtime Edge tapi sudah deprecated. ([Proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy))
- **Request API wajib async.** Pakai `await cookies()`, `await headers()`, `await params`, `await searchParams`. Akses sinkron sudah dihapus.
- **Turbopack jadi bundler default** untuk `next dev` dan `next build`. Kalau perlu webpack: `next build --webpack`.
- **Cache Components bersifat opt-in** lewat `cacheComponents: true` di `next.config.ts`.
- **`revalidateTag()` sekarang butuh argumen kedua**, misalnya `revalidateTag('orders', 'max')`. Ada juga `updateTag()` dan `refresh()` khusus Server Actions.
- **`next lint` dihapus**, dan `next build` tidak lagi menjalankan lint. Jalankan `eslint` langsung.

---

## 2. Membuat proyek

Ada dua jalur. Karena target deploy kita Cloudflare Workers, **jalur B lebih praktis** karena konfigurasi Cloudflare langsung disiapkan.

### A. Next.js biasa

Sumber: [Installation](https://nextjs.org/docs/app/getting-started/installation)

```bash
npx create-next-app@latest ailene-coffee --yes
cd ailene-coffee
npm run dev
```

`--yes` memakai default: TypeScript, Tailwind CSS, ESLint, App Router, Turbopack, alias import `@/*`, dan file `AGENTS.md`. Kalau ingin memilih sendiri (misalnya mematikan Cache Components atau memakai folder `src/`), jalankan tanpa `--yes`.

### B. Langsung siap Cloudflare Workers (OpenNext)

Sumber: [OpenNext Cloudflare: Get Started](https://opennext.js.org/cloudflare/get-started)

```bash
npm create cloudflare@latest -- ailene-coffee --framework=next --platform=workers
```

Untuk proyek yang sudah dibuat dengan jalur A, adapter bisa ditambahkan belakangan (lihat [bagian 7](#7-deploy-ke-cloudflare-workers)).

---

## 3. Menyiapkan proyek Supabase

1. Buat proyek di [dashboard Supabase](https://supabase.com/dashboard).
2. Ambil **Project URL** dan **publishable key** (`sb_publishable_...`) dari pengaturan API keys proyek.
3. Buat user untuk Rina di Authentication > Users (email + kata sandi). Sesuai PRD, hanya Rina yang login, jadi pendaftaran publik sebaiknya dimatikan di pengaturan Auth.

### Jenis API key

Sumber: [Understanding API keys](https://supabase.com/docs/guides/api/api-keys)

| Key | Prefix | Dipakai di | Catatan |
|---|---|---|---|
| Publishable | `sb_publishable_...` | Browser dan server | Hak akses rendah, tunduk pada RLS. Tanpa login dipetakan ke role `anon`, setelah login ke `authenticated`. |
| Secret | `sb_secret_...` | Server saja | **Melewati RLS.** Jangan pernah dikirim ke browser atau di-commit. Request dari browser akan ditolak (401). |
| `anon` (legacy) | `eyJ...` | | Versi JWT lama dari publishable key. |
| `service_role` (legacy) | `eyJ...` | | Versi JWT lama dari secret key. |

Supabase berencana menghentikan key legacy `anon` dan `service_role` pada awal 2027, jadi proyek baru sebaiknya langsung memakai publishable dan secret key.

---

## 4. Instal paket dan environment variable

Sumber: [Creating a Supabase client for SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs)

```bash
npm install @supabase/supabase-js @supabase/ssr
```

Paket `@supabase/auth-helpers` sudah deprecated. Pakai `@supabase/ssr`.

Buat `.env.local`:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Kalau nanti butuh secret key di server (misalnya untuk tugas admin), simpan sebagai `SUPABASE_SECRET_KEY` **tanpa** prefix `NEXT_PUBLIC_`. Variabel berprefix `NEXT_PUBLIC_` ikut terkirim ke browser. ([API keys](https://supabase.com/docs/guides/api/api-keys))

---

## 5. Client Supabase untuk SSR

Sumber: [Creating a Supabase client for SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs), [Server-Side Rendering](https://supabase.com/docs/guides/auth/server-side)

Supabase Auth di Next.js menyimpan sesi di cookie supaya bisa dibaca di server. Dibutuhkan empat file. Struktur di bawah mengikuti dokumentasi Supabase. **Sebelum menyalin, cocokkan dengan kode di halaman sumber**, karena `@supabase/ssr` masih beta dan API-nya bisa berubah.

### `lib/supabase/client.ts`: dipakai di Client Component

```ts
import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  )
}
```

### `lib/supabase/server.ts`: dipakai di Server Component, Server Action, Route Handler

```ts
import { createServerClient } from '@supabase/ssr'
import { cookies } from 'next/headers'

export async function createClient() {
  const cookieStore = await cookies()

  return createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return cookieStore.getAll()
        },
        setAll(cookiesToSet) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Dipanggil dari Server Component, yang tidak bisa menulis cookie.
            // Aman diabaikan karena proxy.ts yang menyegarkan sesi.
          }
        },
      },
    }
  )
}
```

Buat client baru di setiap request. Jangan simpan client server di variabel global.

### `lib/supabase/proxy.ts`: menyegarkan sesi di setiap request

```ts
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({ request })

  const supabase = createServerClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll()
        },
        setAll(cookiesToSet, headers) {
          cookiesToSet.forEach(({ name, value }) =>
            request.cookies.set(name, value)
          )
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
          // Header anti-cache supaya respons yang membawa cookie sesi
          // tidak di-cache CDN dan terkirim ke orang lain.
          Object.entries(headers ?? {}).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value)
          )
        },
      },
    }
  )

  // JANGAN taruh kode apa pun di antara createServerClient dan getClaims().
  const { data } = await supabase.auth.getClaims()
  const user = data?.claims

  // Khusus proyek ini: hanya halaman admin yang wajib login.
  // Halaman pemesanan pelanggan tetap publik.
  if (!user && request.nextUrl.pathname.startsWith('/admin')) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  // Kembalikan supabaseResponse apa adanya. Kalau membuat respons baru,
  // salin dulu cookie dan header cache-control/expires/pragma darinya.
  return supabaseResponse
}
```

> Contoh resmi Supabase mengarahkan **semua** halaman (selain `/login` dan `/auth`) ke `/login`. Di proyek ini pelanggan tidak login (PRD bagian 4), jadi pengecekan dibatasi ke `/admin`. Nama path `/admin` hanya usulan.

### `proxy.ts` (di root proyek, sejajar folder `app/`)

```ts
import { type NextRequest } from 'next/server'
import { updateSession } from '@/lib/supabase/proxy'

export async function proxy(request: NextRequest) {
  return await updateSession(request)
}

export const config = {
  matcher: [
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)',
  ],
}
```

Catatan:

- File ini harus berada di root proyek (atau di `src/` kalau memakai folder `src`), sejajar `app/`. Di lokasi lain, file tidak akan dijalankan dan tidak ada pesan error. ([Proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy))
- Di Next.js 15 ke bawah, namanya harus `middleware.ts` dengan fungsi `middleware`. File `proxy.ts` tidak dipanggil di versi lama, sehingga sesi tidak pernah disegarkan dan user ter-logout. ([Supabase SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs))
- Tanpa `matcher`, proxy juga jalan untuk file statis dan gambar. ([Proxy](https://nextjs.org/docs/app/api-reference/file-conventions/proxy))

---

## 6. Login Rina dan halaman terlindungi

### Memeriksa user di server

Sumber: [Creating a Supabase client for SSR](https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs)

| Method | Kapan dipakai |
|---|---|
| `getClaims()` | **Default untuk melindungi halaman dan data.** Memverifikasi tanda tangan JWT. Di proyek baru (asymmetric signing key) verifikasi dilakukan lokal dengan public key yang di-cache, jadi cepat. |
| `getUser()` | Kalau butuh data user terbaru dari server Auth (ada panggilan jaringan). |
| `getSession()` | **Jangan dipercaya di kode server**, termasuk di proxy. Isinya dibaca dari cookie tanpa divalidasi ulang. |

Contoh halaman admin (`app/admin/page.tsx`):

```tsx
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export default async function AdminPage() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) redirect('/login')

  // ...ambil pesanan hari ini (RLS tetap jadi lapisan pengaman utama)
}
```

Proxy saja tidak cukup sebagai pengaman. Periksa juga di halaman dan Server Action, lalu kunci data dengan RLS (PRD bagian 8).

### Login email + kata sandi

Sumber: [Password-based Auth](https://supabase.com/docs/guides/auth/passwords)

Dokumentasi menunjukkan `supabase.auth.signInWithPassword({ email, password })`. Untuk aplikasi SSR, panggil dari Server Action memakai client server supaya cookie sesi tertulis. Contoh `app/login/actions.ts`:

```ts
'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export async function login(formData: FormData) {
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get('email')),
    password: String(formData.get('password')),
  })
  if (error) redirect('/login?error=1')
  redirect('/admin')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
```

> Pola Server Action di atas adalah penerapan dari dokumentasi, bukan salinan contoh resmi. Untuk acuan lengkap, bandingkan dengan template resmi: `npx create-next-app -e with-supabase` ([troubleshooting](https://supabase.com/docs/guides/troubleshooting/how-do-you-troubleshoot-nextjs---supabase-auth-issues-riMCZV)).

Karena akun Rina dibuat manual di dashboard dan pendaftaran publik dimatikan, alur konfirmasi email (`/auth/confirm` dengan `verifyOtp`) tidak wajib untuk MVP.

---

## 7. Deploy ke Cloudflare Workers

Sumber: [OpenNext Cloudflare](https://opennext.js.org/cloudflare), [Get Started](https://opennext.js.org/cloudflare/get-started), [Cloudflare: Next.js](https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/)

### Pilih jalur dulu

Per Desember 2026, Cloudflare punya dua jalur:

| Jalur | Status | Catatan |
|---|---|---|
| **OpenNext** (`@opennextjs/cloudflare`) | Stabil, mendukung semua versi Next.js 16 | `proxy.ts` (Node middleware) baru **eksperimental** sejak versi 1.20.3. Runtime Edge tidak didukung. |
| **vinext** | **Beta**, tapi kini direkomendasikan Cloudflare sebagai default | Mendukung `middleware.ts` dan `proxy.ts`. |

**Rekomendasi untuk proyek ini: OpenNext.** Alasannya, vinext masih beta. Konsekuensinya, `proxy.ts` yang dipakai Supabase untuk menyegarkan sesi masih eksperimental di OpenNext, jadi **login, refresh sesi, dan logout harus diuji di `npm run preview`** sebelum rilis, bukan hanya di `npm run dev`. Pengecekan `getClaims()` di halaman admin (bagian 6) tetap menjaga halaman kalau proxy bermasalah.

### Menambahkan OpenNext ke proyek yang sudah ada

Cara otomatis:

```bash
npx @opennextjs/cloudflare migrate
```

Cara manual:

```bash
npm install @opennextjs/cloudflare@latest
npm install --save-dev wrangler@latest
```

`wrangler.jsonc` (ringkasan field penting dari dokumentasi):

```jsonc
{
  "$schema": "node_modules/wrangler/config-schema.json",
  "main": ".open-next/worker.js",
  "name": "ailene-coffee",
  "compatibility_date": "2024-12-30",
  "compatibility_flags": ["nodejs_compat", "global_fetch_strictly_public"],
  "assets": {
    "directory": ".open-next/assets",
    "binding": "ASSETS"
  },
  "services": [
    { "binding": "WORKER_SELF_REFERENCE", "service": "ailene-coffee" }
  ],
  "images": { "binding": "IMAGES" }
}
```

- `nodejs_compat` wajib. `compatibility_date` minimal `2024-09-23`.
- `name` harus sama dengan `service` di `services`.
- Dokumentasi juga menyertakan binding R2 (`NEXT_INC_CACHE_R2_BUCKET`) untuk incremental cache. Proyek ini kebanyakan halaman dinamis, jadi R2 bisa ditunda dulu.

Script `package.json`:

```json
{
  "scripts": {
    "dev": "next dev",
    "build": "next build",
    "preview": "opennextjs-cloudflare build && opennextjs-cloudflare preview",
    "deploy": "opennextjs-cloudflare build && opennextjs-cloudflare deploy",
    "upload": "opennextjs-cloudflare build && opennextjs-cloudflare upload",
    "cf-typegen": "wrangler types --env-interface CloudflareEnv cloudflare-env.d.ts"
  }
}
```

Langkah lain dari dokumentasi:

- Tambahkan `.open-next` ke `.gitignore`.
- Buat `public/_headers`:
  ```
  /_next/static/*
    Cache-Control: public,max-age=31536000,immutable
  ```
- Hapus semua `export const runtime = "edge"`.
- Buat `.dev.vars` berisi `NEXTJS_ENV=development` untuk preview lokal. `NEXTJS_ENV` menentukan file `.env` Next.js mana yang dimuat (default `production`).

### Environment variable di Cloudflare

`NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` dibaca saat build, jadi harus tersedia di lingkungan build (lokal saat `npm run deploy`, atau di pengaturan build Cloudflare kalau deploy dari GitHub). Secret yang hanya dipakai server (misalnya `SUPABASE_SECRET_KEY`) disimpan sebagai secret Worker: `npx wrangler secret put SUPABASE_SECRET_KEY`.

### Deploy

```bash
npm run preview   # uji di runtime Workers secara lokal
npm run deploy
```

Atau sambungkan repo GitHub ke Cloudflare supaya deploy otomatis.

---

## 8. Checklist dan troubleshooting

Sumber: [How do you troubleshoot Next.js - Supabase Auth issues?](https://supabase.com/docs/guides/troubleshooting/how-do-you-troubleshoot-nextjs---supabase-auth-issues-riMCZV)

- [ ] Node.js ≥ 20.9.
- [ ] `@supabase/ssr` versi terbaru. Paket masih beta, jadi baca changelog sebelum upgrade.
- [ ] Keempat file (`lib/supabase/client.ts`, `lib/supabase/server.ts`, `lib/supabase/proxy.ts`, `proxy.ts`) ada dan `proxy.ts` sejajar folder `app/`.
- [ ] Tidak ada kode di antara `createServerClient` dan `getClaims()` di proxy. Kalau ada, user bisa ter-logout acak dan sulit di-debug.
- [ ] Proxy mengembalikan `supabaseResponse` (atau menyalin cookie dan header cache-nya ke respons baru).
- [ ] Halaman dan Server Action admin memeriksa `getClaims()`, bukan `getSession()`.
- [ ] Secret key tidak berprefix `NEXT_PUBLIC_` dan tidak di-commit.
- [ ] RLS aktif di semua tabel (`menu_items`, `orders`, `order_items`).
- [ ] Login, refresh sesi, dan logout sudah dicoba di `npm run preview` (runtime Workers).

**Gejala umum:** user ter-logout acak. Penyebab yang sering: `proxy.ts` salah tempat atau salah nama (misalnya `proxy.ts` di Next.js 15), `getClaims()` dihapus dari proxy, atau token disegarkan di dua tempat sekaligus (proxy dan kode server). Refresh token umumnya hanya bisa dipakai sekali.

---

## Daftar sumber

**Next.js**
- Next.js 16 (rilis mayor, perubahan breaking): https://nextjs.org/blog/next-16
- Next.js 16.5 (rilis terbaru): https://nextjs.org/blog/next-16-5
- Installation: https://nextjs.org/docs/app/getting-started/installation
- File convention `proxy.ts`: https://nextjs.org/docs/app/api-reference/file-conventions/proxy

**Supabase**
- Creating a Supabase client for SSR (Next.js): https://supabase.com/docs/guides/auth/server-side/creating-a-client?framework=nextjs
- Server-Side Rendering (ringkasan): https://supabase.com/docs/guides/auth/server-side
- Password-based Auth: https://supabase.com/docs/guides/auth/passwords
- Understanding API keys: https://supabase.com/docs/guides/api/api-keys
- Troubleshooting Next.js + Supabase Auth: https://supabase.com/docs/guides/troubleshooting/how-do-you-troubleshoot-nextjs---supabase-auth-issues-riMCZV

**Cloudflare**
- OpenNext untuk Cloudflare: https://opennext.js.org/cloudflare
- OpenNext Get Started: https://opennext.js.org/cloudflare/get-started
- Cloudflare Workers, panduan Next.js: https://developers.cloudflare.com/workers/framework-guides/web-apps/nextjs/
