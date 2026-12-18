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
2. Isi `FORMSPREE_ENDPOINT`:
   - **Lokal (`npm run dev`):** di `.env.local` (tidak ikut commit).
   - **Preview Worker lokal (`npm run preview`):** tambahkan juga baris
     `FORMSPREE_ENDPOINT=...` di `.dev.vars` (tidak ikut commit).
   - **Produksi (Cloudflare):** buka **Workers & Pages > portfolio-dimas > Settings >
     Variables and Secrets > Add**, pilih tipe **Secret**, nama `FORMSPREE_ENDPOINT`,
     isi endpoint-nya, lalu **Deploy**. Bisa juga lewat terminal:
     `npx wrangler secret put FORMSPREE_ENDPOINT`. Pakai tipe Secret (bukan Text) supaya
     nilainya tidak terhapus saat `npm run deploy` berikutnya.
3. Kirim pesan uji. Pesan pertama ke form Formspree baru biasanya meminta konfirmasi
   lewat email pemilik akun; setelah dikonfirmasi, pesan berikutnya langsung diteruskan.
4. Sebelum publish, ulangi uji dari URL produksi dan pastikan pesan masuk.

## Domain sendiri

Contoh di bawah memakai `dimasarya.example`. Itu **hanya contoh** (TLD `.example` memang khusus
untuk dokumentasi dan tidak bisa dibeli); ganti dengan domain yang nanti dibeli.

### 1. Jadikan domain zone aktif di Cloudflare

1. Di dashboard Cloudflare: **Add a domain**, masukkan `dimasarya.example`, pilih plan Free.
2. Periksa record DNS yang diimpor otomatis. Hapus record `A`/`AAAA`/`CNAME` lama untuk
   `dimasarya.example` dan `www` (misalnya bawaan parkir registrar), karena record itu akan
   bentrok dengan Custom Domain di langkah 2.
3. Cloudflare memberi dua nameserver, contohnya `xxx.ns.cloudflare.com` dan `yyy.ns.cloudflare.com`.
4. Di panel registrar (tempat beli domain):
   - matikan DNSSEC dulu kalau aktif;
   - ganti nameserver bawaan dengan dua nameserver dari Cloudflare.
5. Tunggu sampai status zone di Cloudflare menjadi **Active** (biasanya beberapa menit,
   paling lama 24–48 jam). Cloudflare mengirim email saat zone aktif.

### 2. Sambungkan ke Worker

1. Buka **Workers & Pages > portfolio-dimas > Settings > Domains & Routes**.
2. **Add > Custom Domain**, isi `dimasarya.example`, simpan.
3. Ulangi untuk `www.dimasarya.example` kalau versi `www` juga ingin bisa dibuka.

Cloudflare membuat record DNS dan sertifikat HTTPS-nya otomatis; sertifikat bisa butuh
beberapa menit sampai siap. Opsional: aktifkan **SSL/TLS > Edge Certificates > Always Use HTTPS**
agar `http://` dialihkan ke `https://`.

### 3. Cek HTTPS di HP

1. Matikan Wi-Fi dan pakai data seluler (supaya tidak terpengaruh cache DNS jaringan rumah).
2. Buka `https://dimasarya.example` (dan `https://www.dimasarya.example` kalau ditambahkan).
3. Pastikan ikon gembok muncul, tidak ada peringatan sertifikat, dan halaman tampil benar.
4. Coba juga `http://dimasarya.example`; seharusnya berpindah ke `https://`.
5. Kirim pesan uji lewat form kontak dari domain ini (lihat bagian Form kontak, langkah 4).
