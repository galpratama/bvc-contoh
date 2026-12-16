# PRD: Pre-order Ailene Coffee

| | |
|---|---|
| Status | Draf 1 |
| Tanggal | 16 Desember 2026 |
| Pemilik produk | Rina (pemilik Ailene Coffee) |

## 1. Latar belakang dan masalah

Antara pukul 07.00 dan 09.00 antrean di Ailene Coffee panjang. Pelanggan yang harus segera ke kantor sering tidak jadi beli karena tidak sempat menunggu.

Sebagian pelanggan sudah mencoba memesan lewat chat WhatsApp. Pesanan ini dicatat manual dan sering terlewat karena tenggelam di antara chat lain.

## 2. Tujuan

1. Pelanggan bisa memesan sebelum datang, lalu tinggal mengambil di jam yang mereka pilih tanpa ikut antre pesan.
2. Rina punya satu daftar pesanan hari ini, urut jam ambil, sehingga tidak ada pesanan yang terlewat.
3. Beban barista tetap terkendali dengan membatasi jumlah pesanan per slot waktu.

## 3. Ukuran keberhasilan

| Metrik | Target | Cara mengukur |
|---|---|---|
| Pre-order per hari | Rata-rata 20 pesanan/hari di bulan pertama setelah rilis | Jumlah pesanan per tanggal ambil di database |
| Pesanan terlewat | 0 | Jumlah pesanan yang di akhir hari belum berstatus Selesai dan tidak dibatalkan |

Catatan: estimasi volume awal sekitar 30 pesanan per hari, jadi sistem dirancang untuk kapasitas itu dengan ruang cukup untuk tumbuh.

## 4. Pengguna

**Pelanggan tetap.** Pekerja kantor yang lewat Ailene Coffee sebelum kerja. Memesan dari HP, biasanya dalam keadaan buru-buru. Tidak mau membuat akun.

**Rina (pemilik).** Menerima dan menyiapkan pesanan bersama barista. Melihat daftar pesanan dari HP atau tablet di balik meja kasir. Satu-satunya pengguna yang login.

## 5. Ruang lingkup

### Termasuk (MVP)

- Halaman pemesanan untuk pelanggan tanpa akun.
- Pilihan slot ambil 15 menit antara 07.00 dan 11.00, maksimal 5 pesanan per slot.
- Halaman login untuk Rina.
- Daftar pesanan hari ini untuk Rina, urut jam ambil, dengan perubahan status.

### Tidak termasuk (untuk saat ini)

- Pembayaran online. Pelanggan bayar di kasir saat mengambil.
- Akun, riwayat pesanan, atau program loyalitas untuk pelanggan.
- Pengantaran.
- Pemesanan untuk hari lain selain hari ini (lihat pertanyaan terbuka).
- Notifikasi WhatsApp otomatis ke pelanggan.
- Akun untuk lebih dari satu staf.

## 6. Alur pengguna

### 6.1 Pelanggan memesan

1. Pelanggan membuka web Ailene Coffee.
2. Memilih menu dan jumlah tiap item.
3. Memilih jam ambil dari slot 15 menit (07.00, 07.15, ... sampai 11.00). Slot yang sudah berisi 5 pesanan atau jamnya sudah lewat tidak bisa dipilih.
4. Mengisi nama dan nomor WhatsApp.
5. Melihat ringkasan pesanan (item, jumlah, total harga, jam ambil) lalu menekan Kirim.
6. Melihat halaman konfirmasi berisi nomor pesanan, jam ambil, total yang dibayar di kasir, dan pengingat bahwa pembayaran dilakukan saat ambil.

### 6.2 Rina menyiapkan pesanan

1. Rina login.
2. Melihat daftar pesanan hari ini, urut jam ambil paling awal.
3. Saat mulai membuat pesanan, menandai **Disiapkan**.
4. Saat pelanggan mengambil dan membayar, menandai **Selesai**.

Status pesanan: `Baru` → `Disiapkan` → `Selesai`.

## 7. Kebutuhan fungsional

### Pelanggan

| ID | Kebutuhan |
|---|---|
| P-1 | Pelanggan bisa melihat daftar menu beserta harga, tanpa login. |
| P-2 | Pelanggan bisa memilih satu atau lebih item dan mengatur jumlah tiap item (minimal 1). |
| P-3 | Pelanggan memilih tepat satu slot ambil. Slot tersedia setiap 15 menit dari 07.00 sampai 11.00 waktu setempat (WIB). |
| P-4 | Slot yang sudah berisi 5 pesanan ditampilkan penuh dan tidak bisa dipilih. |
| P-5 | Slot yang jamnya sudah lewat tidak bisa dipilih. |
| P-6 | Nama dan nomor WhatsApp wajib diisi. Nomor divalidasi sebagai nomor Indonesia (diawali 08, 628, atau +628). |
| P-7 | Jika slot terisi penuh oleh pelanggan lain saat formulir sedang diisi, pesanan ditolak dengan pesan yang jelas dan pelanggan diminta memilih slot lain. Isian lain tidak hilang. |
| P-8 | Setelah berhasil, pelanggan melihat nomor pesanan, jam ambil, rincian item, dan total harga. |

### Rina

| ID | Kebutuhan |
|---|---|
| R-1 | Rina login dengan email dan kata sandi. Halaman daftar pesanan tidak bisa diakses tanpa login. |
| R-2 | Daftar menampilkan pesanan dengan tanggal ambil hari ini, urut jam ambil lalu waktu pesanan dibuat. |
| R-3 | Tiap pesanan menampilkan nomor pesanan, jam ambil, nama, nomor WhatsApp, item dan jumlah, total harga, dan status. |
| R-4 | Rina bisa mengubah status `Baru` → `Disiapkan` → `Selesai` dengan satu ketukan per langkah. |
| R-5 | Pesanan baru muncul di daftar tanpa Rina harus memuat ulang halaman, dan pesanan yang belum disentuh mudah dibedakan secara visual. |
| R-6 | Nomor WhatsApp bisa diketuk untuk membuka chat dengan pelanggan (misalnya jika ada item habis). |

## 8. Kebutuhan non-fungsional

- **Mobile-first.** Kedua sisi dipakai terutama dari HP. Alur pemesanan harus bisa diselesaikan dalam waktu kurang dari 1 menit oleh pelanggan yang sudah tahu mau pesan apa.
- **Batas slot dijamin di database.** Batas 5 pesanan per slot harus tetap berlaku walaupun beberapa pelanggan mengirim pesanan ke slot yang sama di saat bersamaan.
- **Zona waktu.** Semua logika tanggal dan slot memakai Asia/Jakarta (WIB). Server Cloudflare Workers berjalan di UTC, jadi konversi harus eksplisit.
- **Keamanan data.** Data pelanggan (nama, nomor WhatsApp) hanya bisa dibaca oleh Rina. Pelanggan anonim hanya boleh membuat pesanan, tidak membaca pesanan orang lain. Diterapkan lewat Row Level Security di Supabase.
- **Anti-spam dasar.** Pembatasan jumlah pengiriman pesanan dari sumber yang sama dalam waktu singkat, supaya slot tidak bisa dihabiskan oleh pesanan palsu.
- **Bahasa.** Antarmuka dalam Bahasa Indonesia. Harga dalam format Rupiah (Rp25.000).

## 9. Stack teknis

| Bagian | Pilihan |
|---|---|
| Framework web | Next.js |
| Database | Supabase (Postgres) |
| Autentikasi Rina | Supabase Auth |
| Deploy | Cloudflare Workers |

### Model data awal

- **menu_items**: id, nama, harga, tersedia (boolean), urutan tampil.
- **orders**: id, nomor pesanan, tanggal ambil, jam slot, nama pelanggan, nomor WhatsApp, total harga, status, dibuat pada, diperbarui pada.
- **order_items**: id, order_id, menu_item_id, jumlah, harga saat pesan.

Harga disalin ke `order_items` saat pesanan dibuat supaya perubahan harga menu tidak mengubah pesanan lama.

## 10. Asumsi

- Menu awal diisi langsung ke database. Belum ada halaman untuk Rina mengubah menu.
- Pesanan hanya untuk hari yang sama.
- Ailene Coffee buka setiap hari pada jam layanan pre-order. Belum ada pengaturan hari libur.
- Satu akun login untuk Rina sudah cukup. Barista melihat daftar dari perangkat yang sama.

## 11. Pertanyaan terbuka

1. **Slot terakhir.** Apakah 11.00 termasuk slot yang bisa dipilih, atau slot terakhir 10.45? (Jika 07.00 sampai 10.45: 16 slot, kapasitas 80 pesanan per hari.)
2. **Batas waktu pesan.** Berapa menit sebelum jam ambil pesanan masih boleh masuk? Usulan: minimal 15 menit sebelumnya, supaya barista sempat menyiapkan.
3. **Pesan untuk besok.** Apakah pelanggan boleh memesan malam sebelumnya untuk pagi berikutnya? Ini berguna untuk pelanggan yang berangkat sangat pagi.
4. **Pembatalan.** Bagaimana jika pelanggan tidak jadi datang, atau Rina perlu menolak pesanan (misalnya item habis)? Perlu status `Dibatalkan`?
5. **Pesanan tidak diambil.** Pesanan yang tidak diambil sudah dibuat tapi belum dibayar. Apakah perlu kebijakan, misalnya membatasi pre-order untuk nomor yang sering tidak datang?
6. **Ketersediaan menu.** Apakah Rina perlu bisa menandai item habis dari halaman pesanan selama hari berjalan?
7. **Batas jumlah per pesanan.** Apakah satu pesanan berisi 10 kopi dihitung sama dengan satu pesanan berisi 1 kopi dalam kuota 5 per slot? Jika beban barista yang dijaga, mungkin perlu batas jumlah item per slot, bukan jumlah pesanan.
8. **Pilihan varian.** Apakah menu punya varian (ukuran, gula, panas/dingin) yang perlu dipilih saat pesan?

## 12. Rencana rilis

1. **Uji internal.** Rina dan beberapa pelanggan tetap mencoba memesan selama 1 minggu, sambil tetap menerima pesanan WhatsApp.
2. **Rilis.** Tautan pemesanan dibagikan ke pelanggan tetap (status WhatsApp, kartu QR di kasir). Pesanan lewat chat WhatsApp diarahkan ke web.
3. **Evaluasi bulan pertama.** Bandingkan dengan target 20 pre-order per hari dan 0 pesanan terlewat, lalu putuskan prioritas berikutnya (misalnya pembayaran online atau notifikasi ke pelanggan).
