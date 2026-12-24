# LatihIn

Latihan interview kerja pertama dengan AI: 5 pertanyaan, feedback per jawaban, ringkasan di akhir.
Spesifikasi di [SPEC.md](SPEC.md), rencana teknis di [PLAN.md](PLAN.md).

Stack: Next.js 16 + TypeScript + Tailwind, Supabase (`@supabase/ssr`), Claude API, Mayar API V2 (sandbox).

## Menjalankan lokal

```bash
npm install
cp .env.example .env.local   # isi nilainya, jangan di-commit
npm run dev                  # http://localhost:3000
npm test                     # Vitest (Claude & Mayar memakai tiruan, tanpa panggilan sungguhan)
npm run build
```

Migration database: jalankan `supabase/migrations/0001_init.sql`, `0002_pakai_jatah.sql`, lalu `0003_klaim_jawaban.sql`, di Supabase SQL Editor.

Tes jatah dan batas panggilan AI dengan permintaan bersamaan (memakai project Supabase latihan, user tesnya dihapus lagi):

```bash
node --env-file=.env.local scripts/tes-jatah.mjs
```

Variabel lingkungan: lihat `.env.example`. Hanya `NEXT_PUBLIC_SUPABASE_URL` dan
`NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` yang boleh berawalan `NEXT_PUBLIC_`; semua key lain
(`SUPABASE_SECRET_KEY`, `ANTHROPIC_API_KEY`, `MAYAR_API_KEY`, `MAYAR_WEBHOOK_TOKEN`) hanya di server.

## Deploy ke Cloudflare Workers (OpenNext)

Worker bernama **`latihin`**, konfigurasi di `wrangler.jsonc` dan `open-next.config.ts`.

```bash
npm run preview   # build + jalankan di runtime Workers lokal (http://localhost:8787)
npm run deploy    # build + deploy (butuh `npx wrangler login` dulu)
npx wrangler deploy --dry-run   # cek bundle & binding tanpa upload (setelah npm run build:cf)
```

Selalu pakai `npm run preview` / `npm run deploy` / `npm run build:cf`, **jangan** langsung
`npx opennextjs-cloudflare build && npx opennextjs-cloudflare deploy`. OpenNext menyalin semua isi
`.env*` (termasuk secret di `.env.local`) ke `.open-next/cloudflare/next-env.mjs` yang ikut ke kode
Worker; `build:cf` menjalankan `scripts/strip-server-env.mjs` supaya yang tersisa hanya `NEXT_PUBLIC_*`,
lalu `scripts/check-bundle-secrets.mjs .open-next`. Baris terakhirnya harus "AMAN: tidak ada secret di hasil build". Kalau ada secret, build berhenti.

### Variabel build-time (`NEXT_PUBLIC_`)

Diisi **saat build** dan di-inline ke kode browser, jadi harus tersedia di mesin/CI yang menjalankan
`npm run deploy` (lewat `.env.local`, `.env.production`, atau env CI):

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`

Mengubahnya butuh build + deploy ulang.

### Secret runtime

Dipasang sekali di Cloudflare, **tidak** ditulis di `wrangler.jsonc` maupun di-commit:

```bash
npx wrangler secret put ANTHROPIC_API_KEY
npx wrangler secret put MAYAR_API_KEY
npx wrangler secret put SUPABASE_SECRET_KEY
npx wrangler secret put MAYAR_WEBHOOK_TOKEN
```

| Secret | Dipakai oleh |
|---|---|
| `ANTHROPIC_API_KEY` | `/api/interview` (Claude) |
| `MAYAR_API_KEY` | `/api/mayar/invoice`, `/api/mayar/webhook` (key sandbox selama latihan) |
| `SUPABASE_SECRET_KEY` | semua route yang menulis DB (client admin) |
| `MAYAR_WEBHOOK_TOKEN` | `?token=` di URL webhook. Kalau tidak dipasang, webhook diterima tanpa token |

Variabel runtime yang bukan rahasia ada di `wrangler.jsonc` → `vars`:
`MAYAR_BASE_URL` (sandbox), **`ANTHROPIC_MODEL`** dan **`PAKET_HARGA`** (masih kosong, isi sebelum
deploy, kalau kosong route membalas 500 "belum dikonfigurasi").

Untuk `npm run preview` lokal, wrangler **tidak** membaca secret dari `.env.local`. Buat `.dev.vars`
(sudah di-gitignore) berisi keempat secret + `ANTHROPIC_MODEL` dan `PAKET_HARGA`, dengan format sama
seperti `.env.local`.

### Setelah deploy: ganti URL webhook Mayar

URL webhook di dashboard Mayar (Integration → Webhook, atau `POST /hl/v2/webhooks/update`)
**harus diganti** ke alamat workers.dev hasil deploy:

```
https://latihin.<subdomain-akun>.workers.dev/api/mayar/webhook?token=<MAYAR_WEBHOOK_TOKEN>
```

`<subdomain-akun>` muncul di output `npm run deploy`. Kalau nanti pakai domain sendiri, ganti lagi.

### Catatan kompatibilitas

- `cacheComponents` / `partialPrefetching` dimatikan di `next.config.ts`: dengan opsi itu halaman
  hang di runtime Workers (belum didukung OpenNext, lihat opennextjs-cloudflare#1318).
- `src/proxy.ts` (Next 16 selalu runtime Node.js) memicu peringatan OpenNext "Node.js middleware
  support is experimental". Di preview lokal berjalan normal (refresh sesi + redirect `/latihan` → `/login`).
- Tanpa R2 incremental cache dan tanpa binding Images (app tidak memakai ISR/optimasi gambar).
- Ukuran bundle (`--dry-run`): sekitar 1,6 MB gzip, di bawah batas 3 MB paket Workers gratis.

## Webhook Mayar

Route: `POST /api/mayar/webhook?token=<MAYAR_WEBHOOK_TOKEN>`
(daftarkan URL lengkap ini di dashboard Mayar → Integration → Webhook).

Alur:

1. Kalau `MAYAR_WEBHOOK_TOKEN` diisi, `?token=` wajib sama. Salah atau tidak ada → **401**.
   Kalau env kosong, webhook diterima dengan peringatan di log (token bersifat opsional).
2. Event selain `payment.received` → 200 `{"hasil":"diabaikan"}`.
3. `transactionId` dari payload dicocokkan ke `payments.mayar_transaction_id`.
   Tidak ketemu → **404** `TRANSAKSI_TIDAK_DIKENAL`. Tanpa transactionId → **400**.
4. Status **dicek ulang** ke `GET {MAYAR_BASE_URL}/invoices/{mayar_invoice_id}` dengan
   `MAYAR_API_KEY`. Invoice id diambil dari baris `payments` kita, bukan dari payload.
   Log: `status dicek ke API Mayar: <status>` (key tidak pernah dicetak).
5. `paid` dan `amount` sama dengan `payments.harga` → `payments.status = 'lunas'`.
   `unpaid` → tidak berubah. `closed` → `kedaluwarsa`. API Mayar gagal → **502** (Mayar mengirim ulang).
6. Idempoten: update hanya berlaku untuk baris `status = 'menunggu'`. Sisa paket dihitung dari
   jumlah payments lunas (`src/lib/jatah.ts`), jadi webhook dobel tidak menambah sesi dua kali.

Penulisan ke `payments` memakai `SUPABASE_SECRET_KEY` (client admin) karena webhook tidak punya sesi user.

### Asumsi bentuk payload `payment.received`

Dokumentasi Mayar ([integration/webhook](https://docs.mayar.id/integration/webhook)) hanya
menyebut nama event dan beberapa field (`data.id` "Id webhook", `data.status` boolean), tanpa contoh
payload lengkap. Karena itu payload dibaca hati-hati:

- Nama event dibaca dari `event` (atau `event.received`, sesuai penamaan di tabel dokumentasi).
  Kalau tidak ada, payload tetap diproses karena status akhirnya dicek ke API.
- transactionId dicari berurutan di **`data.transactionId`**, lalu `data.transaction_id`, lalu
  `data.id`. Semua kandidat hanya dipakai untuk mencocokkan `payments.mayar_transaction_id`
  (nilai `data.transactionId` dari respons Create Invoice); nilai yang tidak dikenal diabaikan.
- `data.status`, nominal, dan email di payload **tidak dipercaya**. Keputusan lunas hanya dari
  respons Get Invoice Detail (`data.status === "paid"`, `data.amount`).

Begitu akun sandbox ada: kirim satu pembayaran percobaan, lihat payload asli di log/Mayar dashboard,
lalu sesuaikan `kandidatTransactionId()` di `src/lib/mayar.ts` dan tes
`tests/mayar-webhook-route.test.ts` kalau nama field-nya berbeda.

### Mengirim webhook palsu ke localhost

Jalankan `npm run dev`, lalu (ganti token dengan nilai `MAYAR_WEBHOOK_TOKEN` di `.env.local`):

```bash
# transactionId karangan -> 404 TRANSAKSI_TIDAK_DIKENAL (tidak ada panggilan ke Mayar)
curl -i -X POST "http://localhost:3000/api/mayar/webhook?token=ISI_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"event":"payment.received","data":{"id":"evt-palsu","transactionId":"trx-karangan-123","status":true}}'

# token salah -> 401
curl -i -X POST "http://localhost:3000/api/mayar/webhook?token=salah" \
  -H "Content-Type: application/json" \
  -d '{"event":"payment.received","data":{"transactionId":"trx-karangan-123"}}'

# event lain -> 200 {"hasil":"diabaikan"}
curl -i -X POST "http://localhost:3000/api/mayar/webhook?token=ISI_TOKEN" \
  -H "Content-Type: application/json" \
  -d '{"event":"payment.reminder","data":{"transactionId":"trx-karangan-123"}}'
```

Untuk transactionId yang **ada** di tabel `payments` (lihat lewat Supabase Table Editor), server
akan memanggil API Mayar untuk verifikasi. Tanpa key sandbox yang valid hasilnya **502**, dan
`payments` tidak berubah. Itu memang perilaku yang benar: webhook palsu tidak bisa mengaktifkan paket.
