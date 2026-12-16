# Portfolio Dimas Arya

Landing page satu halaman (Next.js 16 + Tailwind CSS 4). Spesifikasi lengkap ada di `SPEC.md`.

## Jalankan lokal

```bash
npm install
cp .env.example .env.local   # isi FORMSPREE_ENDPOINT
npm run dev
```

## Mengisi konten

Semua teks ada di `src/content.ts`. Data yang belum ada ditulis sebagai placeholder `[ISI ...]`.
Placeholder tidak tampil di halaman: foto dan screenshot diganti gambar abstrak, sedangkan tombol
link dan ikon media sosial tanpa URL asli disembunyikan. Cari semuanya dengan:

```bash
grep -rn "\[ISI" src
```

## Form kontak

Form mengirim ke route `src/app/api/contact/route.ts`. Route itu memvalidasi isian
(`src/lib/contact.ts`) lalu meneruskannya ke Formspree. Tidak perlu database.

1. Buat form di [formspree.io](https://formspree.io), salin endpoint-nya (`https://formspree.io/f/xxxxxxx`).
2. Isi `FORMSPREE_ENDPOINT` di `.env.local` (lokal, tidak ikut commit) dan di
   Vercel > Settings > Environment Variables (produksi).
3. Kirim pesan uji. Pesan pertama ke form Formspree baru biasanya meminta konfirmasi
   lewat email pemilik akun; setelah dikonfirmasi, pesan berikutnya langsung diteruskan.
4. Sebelum publish, ulangi uji dari URL produksi dan pastikan pesan masuk.
