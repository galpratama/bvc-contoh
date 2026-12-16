# Portfolio Dimas Arya

Landing page satu halaman (Next.js 16 + Tailwind CSS 4). Spesifikasi lengkap ada di `SPEC.md`.

## Jalankan lokal

```bash
npm install
cp .env.example .env.local   # isi RESEND_API_KEY dan CONTACT_FROM_EMAIL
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

Server Action `src/app/actions.ts` mengirim email lewat Resend (tanpa database). Sebelum publish:

1. Verifikasi domain di Resend dan pakai alamat domain itu sebagai `CONTACT_FROM_EMAIL`
   (`onboarding@resend.dev` hanya bisa mengirim ke email pemilik akun Resend).
2. Isi `RESEND_API_KEY`, `CONTACT_FROM_EMAIL`, `CONTACT_TO_EMAIL` di Vercel > Settings > Environment Variables.
3. Kirim pesan uji dari URL produksi dan pastikan email masuk.
