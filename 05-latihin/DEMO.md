# Demo Day: LatihIn

Aturan utama: **kalau demo live gagal, langsung putar video cadangan.** Jangan debug di panggung.

---

## 0. Prasyarat (status repo per 18 Des 2026)

Belum pernah dicoba end-to-end dengan layanan sungguhan. Selesaikan semua ini sebelum latihan demo:

- [ ] `ANTHROPIC_API_KEY` asli + saldo Console terisi (sekarang masih key dummy)
- [ ] `ANTHROPIC_MODEL` dipilih (SPEC: "model ringan")
- [ ] Batas belanja bulanan di Claude Console diisi (SPEC masih `[ISI]`)
- [ ] Akun Mayar sandbox dibuat, `MAYAR_API_KEY` sandbox dan `PAKET_HARGA` diisi
- [ ] Deploy ke Workers (`npm run deploy`), secret dipasang, URL webhook Mayar diganti ke alamat workers.dev (lihat README → Deploy)
- [ ] Satu pembayaran sandbox dicoba sampai `payments.status = lunas`, dan nama field `transactionId` di payload webhook asli sudah dicocokkan (lihat README → Webhook Mayar)

Yang **belum terbukti jangan diucapkan** di panggung. Sebelum semua kotak di atas tercentang,
alur AI dan pembayaran hanya terbukti lewat tes otomatis dengan Claude/Mayar tiruan.

---

## 1. Checklist Demo Day

### Skrip 3 menit
- [ ] Skrip di bagian 2 sudah dilatih minimal 3 kali dengan stopwatch
- [ ] Bagian "satu hal yang saya pelajari" sudah diganti dengan pengalamanmu sendiri

### Video cadangan 60 detik
- [ ] Rekam layar alur inti: login → pilih posisi → Mulai latihan → jawab → feedback → ringkasan
- [ ] Simpan **di laptop** (mis. `~/Desktop/latihin-demo-60s.mp4`), bukan cuma di cloud
- [ ] Sudah dicoba diputar dengan Wi-Fi mati

### Akun demo terisi
- [ ] Akun QA `sinta@latihin.test` bisa login di URL yang dipakai demo
- [ ] Akun demo sudah punya contoh sesi dan feedback: minimal satu sesi `selesai` dengan 5 jawaban + ringkasan
  (cek di Supabase Table Editor → `sessions`, `answers`)
- [ ] Ingat: **app belum punya halaman riwayat.** Sesi lama hanya terlihat di Supabase, dan sesi
  yang sedang berjalan hilang dari layar kalau tab di-refresh. Siapkan tab yang tidak di-refresh (bagian 2)
- [ ] Kuota masih cukup di hari demo: tiap "Mulai latihan" memakai 1 dari 5 sesi gratis per hari (WIB),
  termasuk saat gladi. Kalau habis, layar menampilkan "Kuota hari ini habis"

### Pembayaran di sandbox
- [ ] Invoice sandbox Mayar sudah dibuat lewat tombol **Beli 20 sesi** (muncul saat kuota habis)
  dan halamannya terbuka di tab sendiri
- [ ] Kalimat siap: *"Ini Mayar **sandbox**, tidak ada uang asli yang berpindah."*
- [ ] Hanya bilang "paket aktif setelah bayar" kalau sudah dicoba sendiri sampai `lunas` di sandbox

### Tab cadangan (buka sebelum naik panggung)
- [ ] Tab 1: app di **jendela incognito**, belum login (untuk demo login)
- [ ] Tab 2: app di jendela biasa, sudah login, sesi disiapkan sampai **pertanyaan 5** (jangan di-refresh)
- [ ] Tab 3: halaman invoice / dashboard Mayar **sandbox**
- [ ] Tab 4: video cadangan siap diputar
- [ ] Jawaban contoh disalin di catatan, supaya tinggal tempel dan tidak perlu mengetik di panggung

### Rubrik juri: siapkan bukti
- [ ] **Alur inti jalan**: demo live (atau video), ditambah output `npm test` terakhir (sebut angka dari output itu, jangan dari ingatan)
- [ ] **Keamanan key**:
  - key Claude, Mayar, dan Supabase secret hanya di server, tanpa awalan `NEXT_PUBLIC_` (`.env.example`, `src/lib/supabase/admin.ts` memakai `server-only`)
  - di Workers dipasang sebagai secret (`wrangler secret put`)
  - `npm run build:cf` membuang secret dari bundle Worker, lalu mengeceknya. Baris terakhir harus "AMAN: tidak ada secret di hasil build"
- [ ] **RLS**:
  - `supabase/migrations/0001_init.sql`: RLS aktif di keempat tabel, user hanya punya policy SELECT untuk baris miliknya, GRANT eksplisit
  - Siapkan screenshot halaman RLS di Supabase dashboard
- [ ] **Kejelasan presentasi**: skrip ≤ 3 menit, satu pesan per bagian

### Kalau demo live gagal
| Gejala di layar | Artinya | Tindakan |
|---|---|---|
| Lama tanpa respons / error jaringan | Wi-Fi atau API lambat | Putar video |
| "Latihan sedang rehat sebentar" | Batas belanja / saldo Claude habis | Putar video |
| "Kuota hari ini habis" | Kuota gratis terpakai saat gladi | Tunjukkan sebagai fitur kuota, lalu lanjut ke pembayaran sandbox |
| Terlempar ke halaman login | Sesi login habis | Pindah ke tab incognito yang sudah login, atau putar video |

---

## 2. Skrip demo 3 menit

### 0:00–0:30 · Masalah (30 detik)
> "Banyak fresh graduate gugup di interview kerja pertama karena belum pernah latihan menjawab
> pertanyaan sungguhan. Contohnya Sinta, yang mau melamar Frontend Developer junior.
> LatihIn memberi Sinta tempat latihan: AI bertanya 5 pertanyaan satu per satu, memberi feedback
> untuk setiap jawaban, lalu ringkasan di akhir."

*(Jangan menyebut jumlah pengguna atau hasil uji coba yang belum ada.)*

### 0:30–2:15 · Demo alur inti (1 menit 45 detik)

**0:30–0:45 · Login** (Tab 1, incognito)
- Buka `/latihan`. App mengarahkan ke `/login` karena belum login.
- Login dengan email + password akun Sinta.
> "Halaman latihan hanya bisa dibuka setelah login."

**0:45–1:05 · Mulai sesi**
- Pilih posisi **Frontend Developer junior**, klik **Mulai latihan**.
> "Sebelum AI dipanggil, server mengecek kuota dulu: 5 sesi gratis per hari."
- Tunggu **Pertanyaan 1 dari 5** muncul. Kalau loading lama, isi dengan kalimat di atas.

**1:05–1:35 · Jawab dan feedback**
- Tempel jawaban contoh. Tunjuk penghitung **x / 1.500 karakter**.
> "Jawaban dibatasi 1.500 karakter, dan batas itu dicek juga di server."
- Klik **Kirim jawaban**. Feedback muncul, lalu Pertanyaan 2.

**1:35–2:00 · Ringkasan** (pindah ke Tab 2, sesi yang sudah di pertanyaan 5)
> "Supaya hemat waktu, sesi ini sudah saya jalankan sampai pertanyaan terakhir."
- Tempel jawaban ke-5, klik **Kirim jawaban**. Feedback dan **Ringkasan sesi** muncul.

**2:00–2:15 · Pembayaran sandbox** (Tab 3)
> "Kalau kuota gratis habis, muncul tombol **Beli 20 sesi**. Tombol itu membuat invoice Mayar khusus
> untuk user tersebut. Ini Mayar **sandbox**, tidak ada uang asli. Server tidak percaya begitu saja pada
> webhook: status pembayaran dicek ulang ke API Mayar sebelum sesi ditambah."

*(Kalimat terakhir hanya boleh diucapkan kalau alur sandbox sudah dicoba sampai `lunas`.
Kalau belum: "Pengecekan ulang ke API Mayar sudah diuji dengan tes otomatis.")*

### 2:15–2:45 · Keamanan (30 detik)
> "Semua key (Claude, Mayar, Supabase secret) hanya ada di server, tidak pernah dikirim ke browser.
> Di database, Row Level Security aktif di keempat tabel sejak migration pertama: user hanya bisa
> membaca datanya sendiri, dan semua penulisan lewat server."

### 2:45–3:00 · Satu hal yang saya pelajari (15 detik)
Ganti dengan pengalamanmu sendiri. Contoh yang benar-benar terjadi di repo ini:
> "Waktu menyiapkan deploy, saya menemukan bahwa build OpenNext menyalin isi `.env.local`, termasuk
> secret, ke dalam kode Worker. Pelajarannya: konfigurasi yang kelihatan benar belum tentu aman.
> Hasil build harus dicek sendiri. Sekarang ada skrip yang membuang dan mengecek secret di setiap build."

Alternatif: webhook Mayar tidak punya signature, jadi isi webhook tidak bisa dipercaya dan status
harus dicek ulang ke API.

> "Terima kasih."

---

## 3. Jawaban contoh (untuk ditempel)

1. "Saya pernah membuat website portofolio dengan React dan Tailwind. Tantangannya membuat
   tampilan responsif, jadi saya belajar memakai breakpoint dan menguji di beberapa ukuran layar."
2. "Kalau ada bug yang belum saya pahami, saya coba reproduksi dulu, baca pesan error-nya, lalu
   cari di dokumentasi sebelum bertanya ke senior, sambil membawa apa yang sudah saya coba."
3. "Saya memakai Git untuk tugas kelompok di kampus: tiap fitur di branch sendiri, lalu di-review
   teman sebelum digabung."
4. "Saya tertarik di frontend karena senang melihat langsung hasil kerja saya dipakai orang,
   dan saya ingin belajar menulis kode yang mudah dirawat tim."
5. "Dalam satu tahun pertama saya ingin bisa mengerjakan fitur kecil secara mandiri dan memahami
   cara tim melakukan code review."
