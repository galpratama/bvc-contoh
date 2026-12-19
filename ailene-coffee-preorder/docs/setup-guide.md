# Panduan Setup: Next.js + Supabase Auth + Cloudflare Workers

Panduan setup teknis untuk proyek Pre-order Ailene Coffee (lihat [PRD.md](../PRD.md), bagian 9 "Stack teknis").

> **Dicek pada 19 Desember 2026.** Versi dan API di bawah diambil dari dokumentasi resmi dan registry npm pada tanggal itu. Sebelum mulai, cek ulang tautan sumber di tiap bagian karena Next.js dan Supabase sering berubah.

## Ringkasan versi

| Paket | Versi terbaru (npm, 19 Des 2026) | Catatan |
|---|---|---|
| `next` | 16.5.3 | Next.js 16.5 rilis 2 Des 2026. Ada security release 15 Des 2026, jadi pakai patch terbaru. |
| `@supabase/ssr` | 0.12.7 | Pengganti `@supabase/auth-helpers-nextjs`. |
| `@supabase/supabase-js` | 2.120.1 | |
| `@opennextjs/cloudflare` | 1.21.2 | Peer dependency: `next >=16.5.2` (atau `>=15.5.31 <16`). |
| `wrangler` | 4.176.0 | Peer dependency OpenNext: `^4.160.1`. |

Hal penting yang berubah dibanding tutorial lama:

1. **`middleware.ts` sekarang bernama `proxy.ts`** sejak Next.js 16, dan fungsinya `export function proxy`. Defaultnya berjalan di runtime Node.js.
2. **Supabase memakai publishable key** (`sb_publishable_...`) sebagai pengganti `anon` key. Nama env var-nya `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`. Key lama (`anon`, `service_role`) dijadwalkan deprecated awal 2027.
3. **Cek login di server memakai `supabase.auth.getClaims()`**, bukan `getSession()`.
4. **Deploy ke Cloudflare Workers memakai `@opennextjs/cloudflare`**, bukan `@cloudflare/next-on-pages`. Edge runtime tidak didukung, jadi jangan tulis `export const runtime = "edge"`.
5. **`proxy.ts` di OpenNext Cloudflare masih eksperimental** (didukung sejak 1.20.3). Lihat [Catatan risiko](#catatan-risiko).

Sumber:
- [Next.js Blog](https://nextjs.org/blog)
- [Next.js 16.5](https://nextjs.org/blog/next-16-5)
- [Supabase: API keys](https://supabase.com/docs/guides/api/api-keys)
- [OpenNext Cloudflare: overview](https://opennext.js.org/cloudflare)

---

## 1. Prasyarat

- Node.js **20.9** atau lebih baru.
- TypeScript **5.1** atau lebih baru (otomatis lewat `create-next-app`).
- Akun Supabase dan satu project.
- Akun Cloudflare.
- Disarankan Linux, macOS, atau WSL. OpenNext tidak menjamin dukungan penuh di Windows native.

Sumber: [Next.js: Installation, System requirements](https://nextjs.org/docs/app/getting-started/installation#system-requirements), [OpenNext Cloudflare](https://opennext.js.org/cloudflare)

## 2. Membuat project Next.js

Cara tercepat untuk project baru yang langsung siap Cloudflare:

```bash
npm create cloudflare@latest -- ailene-coffee --framework=next --platform=workers
```

Atau buat dengan `create-next-app`, lalu tambahkan OpenNext di langkah 7:

```bash
npx create-next-app@latest ailene-coffee --yes
cd ailene-coffee
npm run dev
```

`--yes` memakai default: TypeScript, Tailwind CSS, ESLint, App Router, Turbopack, alias import `@/*`, dan file `AGENTS.md`.

Catatan:
- Turbopack adalah bundler default. Next.js 17 (awal 2027) akan menghapus dukungan webpack.
- Sejak Next.js 16, `next build` tidak lagi menjalankan linter. Jalankan `npm run lint` sendiri.
- Untuk upgrade: `npx next upgrade`.

Sumber: [Next.js: Installation](https://nextjs.org/docs/app/getting-started/installation), [OpenNext Cloudflare: Get started](https://opennext.js.org/cloudflare/get-started), [Deprecating webpack support](https://nextjs.org/blog/deprecating-webpack-support-as-nextjs-moves-to-turbopack)

## 3. Menyiapkan project Supabase

1. Buat project di [Supabase Dashboard](https://supabase.com/dashboard). Pilih region terdekat (misalnya Singapore) karena pengguna di Indonesia.
2. Ambil kredensial dari dialog **Connect** atau **Settings > API Keys**:
   - **Project URL**
   - **Publishable key** (`sb_publishable_...`): aman dipakai di browser. Request berjalan sebagai role `anon`, atau `authenticated` jika user login. Akses dibatasi oleh Row Level Security (RLS).
   - **Secret key** (`sb_secret_...`): hanya untuk server. Melewati RLS. Jangan pernah dipakai di kode browser atau di-commit. Untuk MVP ini kemungkinan tidak dibutuhkan.
3. Buat akun login Rina di **Authentication > Users** (Add user, isi email dan kata sandi).
4. Karena PRD hanya butuh satu akun (Rina), matikan pendaftaran publik di pengaturan Auth supaya orang lain tidak bisa membuat akun lewat API. *(Lokasi persis toggle ini tidak tercantum di halaman yang dicek; cari opsi "Allow new users to sign up" di pengaturan Authentication.)*
5. Konfirmasi email: project hosted mewajibkan verifikasi email secara default. Untuk user yang dibuat dari dashboard, pastikan user sudah berstatus terkonfirmasi.

Sumber: [Supabase: API keys](https://supabase.com/docs/guides/api/api-keys), [Supabase: Password-based Auth](https://supabase.com/docs/guides/auth/passwords)

## 4. Install paket Supabase dan env var

```bash
npm install @supabase/supabase-js @supabase/ssr
```

`.env.local` (jangan di-commit):

```bash
NEXT_PUBLIC_SUPABASE_URL=https://<project-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY=sb_publishable_...
```

Sumber: [Supabase: Setting up Server-Side Auth for Next.js](https://supabase.com/docs/guides/auth/server-side/nextjs)

## 5. Membuat Supabase client

Dokumentasi Supabase memakai folder `lib/supabase/`.

### `lib/supabase/client.ts` (Client Components)

```ts
import { createBrowserClient } from '@supabase/ssr'

export function createClient() {
  return createBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!
  )
}
```

Client ini juga yang dipakai untuk Supabase Realtime di halaman daftar pesanan (kebutuhan R-5).

### `lib/supabase/server.ts` (Server Components, Server Actions, Route Handlers)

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
        setAll(cookiesToSet, _headers) {
          try {
            cookiesToSet.forEach(({ name, value, options }) =>
              cookieStore.set(name, value, options)
            )
          } catch {
            // Dipanggil dari Server Component. Aman diabaikan karena
            // proxy yang me-refresh session.
          }
        },
      },
    }
  )
}
```

Aturan dari dokumentasi Supabase:
- Buat client server **baru per request**. Jangan simpan di variabel global.
- Pakai hanya `getAll` dan `setAll` untuk cookie.

Sumber: [Supabase: Server-Side Auth for Next.js](https://supabase.com/docs/guides/auth/server-side/nextjs)

## 6. Proxy untuk refresh session

### `proxy.ts` (di root project, sejajar dengan folder `app`)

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

Jika `proxy.ts` diletakkan di tempat yang salah, Next.js diam-diam mengabaikannya.

### `lib/supabase/proxy.ts`

Contoh resmi Supabase me-redirect **semua** halaman ke `/login` jika belum login. Untuk Ailene Coffee itu salah: halaman pemesanan pelanggan harus publik (P-1). Versi di bawah sudah disesuaikan sehingga hanya halaman admin yang diproteksi. Contoh ini memakai `/pesanan` untuk daftar pesanan Rina. Ganti jika nama rutenya berbeda.

```ts
import { createServerClient } from '@supabase/ssr'
import { NextResponse, type NextRequest } from 'next/server'

// Disesuaikan untuk Ailene Coffee: hanya rute ini yang butuh login.
const PROTECTED_PREFIXES = ['/pesanan']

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
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
          supabaseResponse = NextResponse.next({ request })
          cookiesToSet.forEach(({ name, value, options }) =>
            supabaseResponse.cookies.set(name, value, options)
          )
          // Header Cache-Control/Expires/Pragma supaya CDN tidak meng-cache
          // response yang membawa Set-Cookie.
          Object.entries(headers).forEach(([key, value]) =>
            supabaseResponse.headers.set(key, value)
          )
        },
      },
    }
  )

  // JANGAN menaruh kode apa pun di antara createServerClient dan getClaims().
  const { data } = await supabase.auth.getClaims()
  const user = data?.claims

  const isProtected = PROTECTED_PREFIXES.some((p) =>
    request.nextUrl.pathname.startsWith(p)
  )

  if (!user && isProtected) {
    const url = request.nextUrl.clone()
    url.pathname = '/login'
    return NextResponse.redirect(url)
  }

  // Kembalikan supabaseResponse apa adanya. Jika membuat response baru,
  // salin dulu cookie dan header cache-nya.
  return supabaseResponse
}
```

Peringatan dari dokumentasi Supabase:
- Kode di antara `createServerClient` dan `getClaims()` bisa membuat user ter-logout secara acak.
- Menghapus `getClaims()` dari proxy juga bisa membuat user ter-logout secara acak.
- Jangan percaya `getSession()` di kode server karena cookie session bisa dipalsukan.
- Response cache yang berisi `Set-Cookie` bisa membuat satu user login sebagai user lain. Karena itu header dari `setAll` wajib diterapkan.

Kapan memakai yang mana:

| Method | Pakai untuk |
|---|---|
| `getClaims()` | Memverifikasi identitas dan memproteksi halaman/data. Memvalidasi signature token dan me-refresh session bila hampir kedaluwarsa. |
| `getUser()` | Butuh data user terbaru dari server Auth (ada network call). |
| `getSession()` | Hanya jika butuh token mentah. Jangan untuk otorisasi. |

Sumber: [Supabase: Server-Side Auth for Next.js](https://supabase.com/docs/guides/auth/server-side/nextjs), [Next.js: proxy.js](https://nextjs.org/docs/app/api-reference/file-conventions/proxy)

## 7. Login dan proteksi halaman Rina

### Proxy bukan satu-satunya pengaman

Dokumentasi Next.js menegaskan: Server Function (Server Action) bukan rute terpisah, dan perubahan `matcher` bisa diam-diam menghilangkan perlindungan proxy. **Selalu cek autentikasi di dalam tiap Server Action dan halaman yang sensitif**, bukan hanya di proxy. Untuk proyek ini artinya:

- Halaman `/pesanan` memanggil `getClaims()` sendiri dan redirect jika tidak ada user.
- Server Action ubah status pesanan (R-4) memanggil `getClaims()` sebelum update.
- RLS di database tetap menjadi pertahanan terakhir (lihat langkah 8).

### Contoh Server Action login

```ts
// app/login/actions.ts
'use server'

import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export async function login(formData: FormData) {
  const supabase = await createClient()
  const { error } = await supabase.auth.signInWithPassword({
    email: String(formData.get('email')),
    password: String(formData.get('password')),
  })
  if (error) return { error: 'Email atau kata sandi salah.' }
  redirect('/pesanan')
}

export async function logout() {
  const supabase = await createClient()
  await supabase.auth.signOut()
  redirect('/login')
}
```

### Contoh proteksi di halaman

```tsx
// app/pesanan/page.tsx
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'

export default async function PesananPage() {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) redirect('/login')

  // ... ambil pesanan hari ini (WIB)
}
```

Catatan: halaman password Supabase hanya memberi contoh `signInWithPassword`. Kode `logout` dan proteksi halaman di atas disusun dari pola Server-Side Auth guide, bukan disalin dari satu halaman.

Sumber: [Supabase: Password-based Auth](https://supabase.com/docs/guides/auth/passwords), [Next.js: proxy.js, Execution order](https://nextjs.org/docs/app/api-reference/file-conventions/proxy#execution-order), [Next.js: Data Security](https://nextjs.org/docs/app/guides/data-security)

## 8. Row Level Security (kebutuhan non-fungsional PRD)

Karena publishable key ada di browser, semua aturan akses harus ditegakkan oleh RLS. Arah kebijakan sesuai PRD bagian 8:

| Tabel | `anon` (pelanggan) | `authenticated` (Rina) |
|---|---|---|
| `menu_items` | SELECT item yang tersedia | SELECT |
| `orders` | Tidak boleh SELECT langsung. Insert sebaiknya lewat fungsi Postgres (RPC) yang sekaligus mengecek kuota 5 pesanan per slot secara atomik. | SELECT, UPDATE status |
| `order_items` | Sama seperti `orders` (lewat RPC) | SELECT |

Konfirmasi pesanan (P-8) perlu mengembalikan data pesanan ke pelanggan tanpa membuka SELECT ke `anon`, jadi kembalikan datanya dari RPC yang sama.

Catatan: desain policy dan RPC di atas adalah usulan berdasarkan PRD, belum diverifikasi terhadap halaman dokumentasi RLS Supabase.

## 9. Deploy ke Cloudflare Workers (OpenNext)

Lewati langkah ini jika project dibuat dengan `npm create cloudflare@latest` di langkah 2. Alternatifnya, `npx @opennextjs/cloudflare migrate` mengotomatiskan langkah-langkah berikut.

### 9.1 Install

```bash
npm install @opennextjs/cloudflare@latest
npm install --save-dev wrangler@latest
```

### 9.2 `wrangler.jsonc`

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

- `nodejs_compat` wajib, dan `compatibility_date` minimal `2024-09-23`.
- `services[].service` harus sama dengan `name`.
- Contoh di dokumentasi memakai tanggal `2024-12-30`. Untuk project baru, wajar memakai tanggal yang lebih baru.

### 9.3 `open-next.config.ts`

Konfigurasi minimal (tanpa cache R2). Aplikasi ini hampir seluruhnya dinamis (slot, pesanan hari ini), jadi cache R2 belum diperlukan untuk MVP.

```ts
import { defineCloudflareConfig } from '@opennextjs/cloudflare'

export default defineCloudflareConfig({})
```

Jika nanti butuh ISR/cache, tambahkan R2 incremental cache sesuai dokumentasi.

### 9.4 `next.config.ts`

```ts
import type { NextConfig } from 'next'

const nextConfig: NextConfig = {}

export default nextConfig

import { initOpenNextCloudflareForDev } from '@opennextjs/cloudflare'
initOpenNextCloudflareForDev()
```

### 9.5 Script `package.json`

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

`build` harus tetap `next build` karena dipanggil oleh `opennextjs-cloudflare build`.

### 9.6 File lain

- `.dev.vars`: `NEXTJS_ENV=development`
- `public/_headers`:
  ```
  /_next/static/*
    Cache-Control: public,max-age=31536000,immutable
  ```
- Tambahkan `.open-next` ke `.gitignore`. Pastikan `.env*` dan `.dev.vars` juga tidak di-commit.

### 9.7 Environment variable di Cloudflare

- **Lokal:** taruh variabel di file `.env` Next.js (`.env.local`), bukan di `wrangler.jsonc` atau `.dev.vars`.
- **`NEXT_PUBLIC_*` di-inline saat build.** Jika build berjalan di Workers Builds (CI Cloudflare), isi `NEXT_PUBLIC_SUPABASE_URL` dan `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` di **Build variables and secrets**.
- **Runtime:** set variabel di dashboard Cloudflare, lalu deploy dengan `opennextjs-cloudflare deploy -- --keep-vars` supaya variabel dari dashboard tidak terhapus.

### 9.8 Uji dan deploy

```bash
npm run preview   # uji di runtime Workers secara lokal
npm run deploy
```

Sumber: [OpenNext Cloudflare: Get started](https://opennext.js.org/cloudflare/get-started), [OpenNext Cloudflare: Environment variables](https://opennext.js.org/cloudflare/howtos/env-vars), [OpenNext Cloudflare: overview](https://opennext.js.org/cloudflare)

## Catatan risiko

1. **`proxy.ts` di Cloudflare masih eksperimental.** OpenNext menyebut dukungan Node Middleware (`proxy.ts`) eksperimental sejak 1.20.3. Supabase SSR bergantung pada proxy untuk me-refresh session. Mitigasi:
   - Selalu uji alur login dan refresh session dengan `npm run preview`, bukan hanya `next dev`.
   - Cek auth di halaman dan Server Action (langkah 7), jangan bergantung pada proxy saja.
   - Jika ada masalah, alternatifnya tetap di Next.js 15.5.x terbaru dengan `middleware.ts`. Konsekuensinya: Next.js 15 sudah lewat tanggal EOL (21 Okt 2026), jadi ini hanya opsi sementara.
2. **Zona waktu.** Workers berjalan di UTC (PRD bagian 8). Semua perhitungan "hari ini" dan slot harus eksplisit memakai `Asia/Jakarta`, baik di kode maupun di query Postgres.
3. **Ukuran Worker.** Batasnya 64 MiB (uncompressed). Bundle besar memperlambat startup Worker.
4. **Security release Next.js rutin bulanan.** Rilis keamanan terakhir 15 Des 2026. Rencanakan update berkala (`npx next upgrade`).

## Daftar sumber

| Topik | Tautan |
|---|---|
| Next.js blog (rilis dan security) | https://nextjs.org/blog |
| Next.js 16.5 | https://nextjs.org/blog/next-16-5 |
| Next.js deprecating webpack | https://nextjs.org/blog/deprecating-webpack-support-as-nextjs-moves-to-turbopack |
| Next.js installation | https://nextjs.org/docs/app/getting-started/installation |
| Next.js `proxy.js` | https://nextjs.org/docs/app/api-reference/file-conventions/proxy |
| Next.js data security | https://nextjs.org/docs/app/guides/data-security |
| Supabase Server-Side Auth (Next.js) | https://supabase.com/docs/guides/auth/server-side/nextjs |
| Supabase API keys | https://supabase.com/docs/guides/api/api-keys |
| Supabase password auth | https://supabase.com/docs/guides/auth/passwords |
| OpenNext Cloudflare overview | https://opennext.js.org/cloudflare |
| OpenNext Cloudflare get started | https://opennext.js.org/cloudflare/get-started |
| OpenNext Cloudflare env vars | https://opennext.js.org/cloudflare/howtos/env-vars |
| Versi paket | `npm view <paket> version` (dicek 19 Des 2026) |
