# Rencana: LatihIn (MVP), revisi 2

## Context
Repo baru berisi `SPEC.md` saja. App ini untuk latihan interview: login, pilih posisi, 5 pertanyaan AI, feedback per jawaban, ringkasan di akhir. Kuota gratis 5 sesi per hari, dan bisa beli paket "20 sesi" lewat Mayar sandbox.

Batasan keras dari spec:
- Key AI/Mayar hanya di server.
- RLS aktif sejak migration pertama.
- Kuota dicek di server.
- Paket aktif hanya setelah server mengecek ke API Mayar.

Stack: Next.js (App Router) + TS + Tailwind, Supabase via `@supabase/ssr`, `@anthropic-ai/sdk` di route handler, Mayar **API V2** (V1 deprecated sejak 1 Okt 2026), Cloudflare Workers via `@opennextjs/cloudflare`.

## Prinsip keamanan
- Browser hanya bisa **membaca** data miliknya (RLS SELECT). Semua penulisan dilakukan route handler memakai client **secret key** (`SUPABASE_SECRET_KEY`), setelah `supabase.auth.getUser()` memverifikasi user.
- Tidak ada policy INSERT/UPDATE/DELETE untuk `authenticated`.
- Webhook Mayar tidak punya signature. Payload hanya dipakai untuk mencari baris `payments`. Status lunas selalu diambil ulang dari API Mayar.

## 1. Skema + RLS (`supabase/migrations/0001_init.sql`)

| Tabel | Kolom inti | RLS |
|---|---|---|
| `sessions` | `id uuid pk`, `user_id uuid → auth.users`, `posisi text`, `status text check in ('berjalan','selesai')`, `nomor_aktif int default 1`, `pertanyaan_aktif text`, `ringkasan text`, `created_at` | SELECT `user_id = auth.uid()` |
| `answers` | `id`, `session_id → sessions`, `user_id`, `nomor int check 1..5`, `pertanyaan text`, `jawaban text check (char_length(jawaban) <= 1500)`, `feedback text`, `created_at`; `unique(session_id, nomor)` | SELECT own |
| `pemakaian` | `id`, `user_id`, `session_id unique`, `jenis text check in ('gratis','paket')`, `tanggal date default (now() at time zone 'Asia/Jakarta')::date`, `created_at`; index `(user_id, jenis, tanggal)` | SELECT own |
| `payments` | `id`, `user_id`, `harga int`, `mayar_invoice_id text unique`, `mayar_transaction_id text unique`, `link text`, `status text check in ('menunggu','lunas','kedaluwarsa')`, `lunas_at`, `created_at`; index `(user_id, status)` | SELECT own |

- Setiap tabel diberi `enable row level security` di file yang sama.
- Tidak ada tabel kredit. Dua fungsi RPC: `pakai_jatah` di `0002_pakai_jatah.sql` dan `klaim_jawaban` di `0003_klaim_jawaban.sql`.
- **Sisa paket = 20 × jumlah `payments` lunas − jumlah `pemakaian` dengan `jenis='paket'`.**

## 2. Aturan kuota: `src/lib/jatah.ts`
Aturannya fungsi murni, tanpa I/O, sehingga bisa dites unit:
```ts
export const GRATIS_PER_HARI = 5;
export const SESI_PER_PAKET = 20;
export type Hitungan = { gratisHariIni: number; paymentsLunas: number; paketTerpakai: number };
export type HasilJatah =
  | { boleh: true; jenis: "gratis" | "paket"; sisaGratis: number; sisaPaket: number }
  | { boleh: false; sisaGratis: 0; sisaPaket: 0 };
export function cekJatah(h: Hitungan): HasilJatah
// Gratis dipakai dulu; paket hanya kalau gratis hari ini habis.
```
Di file yang sama ada dua pembungkus I/O, keduanya menerima client Supabase sebagai parameter supaya mudah di-mock:
- `ambilHitungan(db, userId)`: 3 query `count` (`head: true`). Pemakaian gratis dihitung berdasarkan `tanggal` hari ini dalam WIB.
- `pakaiJatah(db, userId, sessionId)` memanggil fungsi Postgres `pakai_jatah`. Fungsi itu mengunci per user (`pg_advisory_xact_lock`), mengecek jatah, lalu mencatat pemakaian dalam satu transaksi. Permintaan bersamaan jadi antre. Hanya `service_role` yang boleh memanggilnya.
- `GET /api/kuota` memakai `ambilHitungan` + `cekJatah` untuk menampilkan sisa kuota di UI.

## 3. Route `/api/interview` (POST)
Body divalidasi zod, discriminated union `aksi`.

**`{aksi:"mulai", posisi}`**
1. `getUser()`. Kalau tidak ada user, balas 401. Posisi harus ada di whitelist.
2. Buat id sesi. Kalau `pakaiJatah()` mengembalikan `KUOTA_HABIS`, balas **402** `{kode:"KUOTA_HABIS"}` dan UI mengarahkan ke `/beli`.
3. AI membuat pertanyaan 1. Insert `sessions` lalu return `{session_id, nomor:1, pertanyaan}`.
   - Kalau AI gagal, `sessions` dan `pemakaian` untuk sesi itu dihapus (kuota dikembalikan).

**`{aksi:"jawab", session_id, nomor, jawaban}`**
1. `getUser()`. Sesi harus `id + user_id + status='berjalan'`. Kalau tidak, balas 404.
2. `trim()`, lalu tolak (400) kalau kosong atau `> 1500` karakter. Check constraint DB jadi lapis kedua.
3. Panggil `klaim_jawaban`. Fungsi itu mengunci baris sesi, mengecek pemilik, dan mencocokkan `nomor` dengan `nomor_aktif`. Hanya hasil `boleh` yang lanjut ke AI. Kiriman ulang dibalas 409. Kalau AI gagal, nomor itu boleh dicoba ulang dua kali, lalu 429.
4. AI menerima konteks dari DB, bukan dari client.
   - Nomor 1–4: output `{feedback, pertanyaan_berikut}`. Update `answers.feedback` dan sesi `nomor_aktif+1`.
   - Nomor 5: output `{feedback, ringkasan}` dan sesi jadi `status='selesai'`.
5. Return `{feedback, nomor, pertanyaan?, ringkasan?, selesai}`.

`src/lib/ai.ts`:
- `client.messages.create` dengan `model: env.ANTHROPIC_MODEL`.
- Output dikunci lewat `output_config.format` (json_schema), `effort: "low"`, `max_tokens` sekitar 1500.
- System prompt statis diberi `cache_control`.
- Cek `stop_reason` sebelum parse.

Satu sesi memakai 6 panggilan AI. Batas terburuknya 16: satu pertanyaan awal, ditambah 5 nomor dengan 3 percobaan. SDK masih bisa mengulang satu kali per panggilan (`maxRetries: 1`).

## 4. `POST /api/mayar/invoice`
1. `getUser()`. Body `{nama, mobile}`, karena Mayar V2 mewajibkan `name/email/mobile`. Email diambil dari `user.email`.
2. `harga` diambil dari env `PAKET_HARGA`, bukan dari client.
3. `POST {MAYAR_BASE_URL}/invoices/create` dengan header `Authorization: Bearer MAYAR_API_KEY` dan body:
   `{name, email, mobile, description:"Paket 20 sesi LatihIn", expiredAt:+24 jam, items:[{quantity:1, rate:PAKET_HARGA, description:"Paket 20 sesi"}]}`
4. Insert `payments` dengan `status='menunggu'`, `mayar_invoice_id=data.id`, `mayar_transaction_id=data.transactionId`, dan `link=data.link`. Return `{link}`.
5. Kalau Mayar error, balas 502 dan tidak ada baris yang disimpan.

Klien Mayar ada di `src/lib/mayar.ts`: `buatInvoice()`, `ambilInvoice(id)`, dan `verifikasiPayment(db, payment)`.

## 5. `POST /api/mayar/webhook?token=…`
1. `token` harus sama dengan `MAYAR_WEBHOOK_TOKEN`. Kalau tidak, balas 401.
2. Kalau `event` bukan `payment.received`, balas 200 dan abaikan.
3. Ambil `transactionId` dari payload. Cari `payments` dengan `mayar_transaction_id = transactionId`. Kalau tidak ketemu, `console.warn` lalu balas 200.
4. Panggil `verifikasiPayment`:
   - `GET {MAYAR_BASE_URL}/invoices/{payment.mayar_invoice_id}`. Invoice id diambil dari baris DB, bukan dari payload.
   - Payment hanya jadi lunas kalau `status === "paid"`, `amount === payment.harga`, dan email cocok.
   - `update payments set status='lunas', lunas_at=now() where id=… and status='menunggu'`. Ini idempoten: webhook ganda tidak mengubah apa pun, sehingga sisa paket tetap benar.
5. Selalu balas 200 setelah diproses, dengan hasil ditulis ke `console.log` (Workers logs).

Pelengkap: `POST /api/mayar/cek` untuk tombol "Saya sudah bayar". Route ini menjalankan `verifikasiPayment` untuk payment `menunggu` milik user, sebagai cadangan kalau webhook telat.

Webhook didaftarkan di dashboard web.mayar.io → Integration → Webhook, atau lewat `POST /webhooks/update {urlHook}`.

Catatan: dokumentasi Mayar tidak menyebut nama field `transactionId` di payload webhook. Sebelum kode webhook ditulis final, nama field dikonfirmasi dari satu webhook sandbox yang di-log.

## 6. Variabel lingkungan
| Nama | Sifat | Isi |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | publik | URL project |
| `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` | publik | `sb_publishable_…` (aman karena RLS) |
| `SUPABASE_SECRET_KEY` | **secret** | `sb_secret_…`, hanya untuk client admin di server |
| `ANTHROPIC_API_KEY` | **secret** | key Claude |
| `ANTHROPIC_MODEL` | server var | lihat pertanyaan terbuka |
| `MAYAR_API_KEY` | **secret** | key sandbox (Read & Write) |
| `MAYAR_BASE_URL` | server var | `https://api.mayar.io/hl/v2` |
| `MAYAR_WEBHOOK_TOKEN` | **secret** | string acak panjang |
| `PAKET_HARGA` | server var | harga paket (IDR) |
| `APP_URL` | server var | URL publik worker |

- `src/lib/env.ts` memakai `import "server-only"` dan melempar error kalau ada variabel yang kosong.
- Lokal: `.dev.vars` dan `.env.local` (di-gitignore).
- Cloudflare: secret lewat `wrangler secret put`, var biasa di `wrangler.jsonc`.

## 7. Struktur kode
```
src/lib/supabase/{server.ts,browser.ts,admin.ts}  # admin.ts pakai SUPABASE_SECRET_KEY
src/lib/env.ts  src/lib/jatah.ts  src/lib/ai.ts  src/lib/mayar.ts
src/middleware.ts                                  # refresh sesi, proteksi /latihan, /beli
src/app/login  src/app/latihan  src/app/beli
src/app/api/{interview,kuota,mayar/invoice,mayar/cek,mayar/webhook}/route.ts
tests/jatah.test.ts                                # vitest
```

## 8. Deploy
- `@opennextjs/cloudflare`, `nodejs_compat`, tanpa `runtime = "edge"`.
- Isi batas belanja bulanan di Claude Console sebelum app dibuka untuk orang lain.

## Urutan kerja
1. Scaffold + `env.ts`.
2. Migration 0001, lalu buat akun QA `sinta@latihin.test`.
3. `jatah.ts` + tes.
4. Auth.
5. `/api/interview` + UI.
6. Mayar: invoice, webhook, cek + UI `/beli`.
7. Deploy dan daftarkan webhook.

## Verifikasi
- **Unit test `cekJatah`** (vitest), kasus yang dicakup:
  - 0/4/5 gratis tanpa paket.
  - 5 gratis + 1 lunas + 0/19/20 paket terpakai.
  - 2 lunas (sisa 40).
  - Gratis masih ada dan paket ada: harus pilih gratis.
- **RLS** dengan JWT Sinta (publishable key): insert ke keempat tabel ditolak, dan select hanya mengembalikan baris Sinta.
- **Kuota end-to-end**: sesi gratis ke-6 dibalas 402. Dengan sisa satu jatah, `scripts/tes-jatah.mjs` mengirim 10 permintaan bersamaan dan tepat satu yang lolos.
- **Jawaban**: 1.501 karakter dibalas 400, jawaban ke-6 ditolak. Alur 5 pertanyaan berjalan sampai ringkasan.
- **Mayar sandbox**:
  - Bayar, webhook masuk, payment jadi lunas, dan `/api/kuota` menampilkan sisa paket 20.
  - Webhook yang dikirim ulang tidak mengubah apa pun.
  - Webhook palsu untuk invoice yang belum dibayar tidak menandai lunas. Token salah dibalas 401.
- **Secret**: grep `NEXT_PUBLIC_` di `src` hanya menemukan URL dan publishable key. `sb_secret`, `sk-ant`, dan key Mayar tidak muncul di `.next/static`.

## Pertanyaan terbuka
1. Nilai `ANTHROPIC_MODEL`. Spec masih `[ISI dari Peta Jalur]` dan menyebut "model ringan", misalnya `claude-haiku-5-5`.
2. Nilai `PAKET_HARGA` dan batas belanja bulanan di Console.
3. Metode login: magic link atau email + password?
