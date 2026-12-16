# Test List: Pre-order Ailene Coffee

Acuan: [PRD.md](PRD.md) dan [docs/setup-guide.md](docs/setup-guide.md). Setiap item kira-kira 1-2 jam kerja. Item dianggap selesai kalau semua poin **Cek** lolos.

Beberapa item bergantung pada pertanyaan terbuka di PRD bagian 11. Asumsi yang dipakai ditandai **Asumsi**, dan item itu perlu disesuaikan kalau jawabannya berbeda.

---

## Fondasi

[x] 1. Inisialisasi project dan setup
- **Cakupan:** Buat proyek Next.js 16 dengan TypeScript, Tailwind, dan App Router (setup-guide bagian 2). Instal `@supabase/supabase-js` dan `@supabase/ssr`. Buat `.env.local` dan `.env.example`. Pastikan `.env*.local`, `.dev.vars`, dan `.open-next` masuk `.gitignore`.
- **Cek:**
  - `node -v` menunjukkan versi ≥ 20.9.
  - `npm run dev` jalan dan halaman awal tampil di `http://localhost:3000`.
  - `npm run build` sukses tanpa error.
  - `git status` tidak menampilkan `.env.local`.

[ ] 2. Setup deploy Cloudflare Workers (OpenNext)
- **Cakupan:** Tambahkan `@opennextjs/cloudflare` dan `wrangler`, lalu buat `wrangler.jsonc`, `public/_headers`, `.dev.vars`, dan script `preview`/`deploy` (setup-guide bagian 7). Deploy halaman kosong lebih dulu supaya masalah deploy ketahuan sejak awal.
- **Cek:**
  - `npm run preview` menampilkan halaman yang sama dengan `npm run dev`.
  - `npm run deploy` sukses dan URL `*.workers.dev` bisa dibuka dari HP.

[ ] 3. Skema database: tabel dan data menu
- **Cakupan:** Buat migration SQL untuk `menu_items`, `orders`, dan `order_items` sesuai PRD bagian 9. Status pesanan pakai enum `baru` / `disiapkan` / `selesai`. `jumlah` minimal 1. Harga disimpan sebagai integer Rupiah. Siapkan seed menu awal.
- **Cek:**
  - Migration jalan dari database kosong tanpa error.
  - Tabel terlihat di Supabase Table Editor dan seed menu terisi.
  - Insert `order_items` dengan `jumlah = 0` ditolak.
  - Insert `orders` dengan status di luar enum ditolak.

[ ] 4. Skema database: batas 5 pesanan per slot
- **Cakupan:** Buat fungsi Postgres (RPC) `create_order` yang memeriksa kuota slot dan menyimpan `orders` beserta `order_items` dalam satu transaksi. Kuota dijaga dengan lock atau constraint supaya aman saat banyak pesanan masuk bersamaan (PRD bagian 8). Harga diambil dari `menu_items` di dalam fungsi, bukan dari input klien. Nomor pesanan dibuat di sini.
- **Cek:**
  - Pesanan ke-6 untuk slot yang sama ditolak dengan error yang bisa dikenali (misalnya kode `slot_penuh`).
  - Uji konkuren: kirim 10 pesanan paralel ke slot kosong, hasilnya tepat 5 tersimpan.
  - `total_harga` dan `harga_saat_pesan` sesuai harga di database, walaupun klien mengirim harga palsu.
  - Kalau satu `menu_item_id` tidak valid, seluruh pesanan batal dan tidak ada baris `orders` yatim.

[ ] 5. Row Level Security
- **Cakupan:** Aktifkan RLS di ketiga tabel. `anon` hanya boleh membaca `menu_items` yang tersedia dan memanggil `create_order`. Hanya Rina (`authenticated`) yang boleh membaca `orders`/`order_items` dan mengubah status.
- **Cek:**
  - Dengan publishable key tanpa login, `select` ke `orders` mengembalikan 0 baris.
  - Dengan publishable key tanpa login, `update`/`delete` ke `orders` gagal.
  - Dengan publishable key tanpa login, `create_order` berhasil.
  - Setelah login sebagai Rina, `select` ke `orders` mengembalikan data.

[ ] 6. Utilitas zona waktu dan slot
- **Cakupan:** Fungsi untuk tanggal hari ini (Asia/Jakarta), daftar slot 15 menit, dan penanda apakah slot sudah lewat. Semua perhitungan eksplisit dalam WIB, tidak bergantung zona waktu server (Cloudflare berjalan di UTC).
  - **Asumsi:** slot terakhir 10.45 (16 slot). Slot sudah lewat kalau jamnya ≤ waktu sekarang + 15 menit (PRD bagian 11 no. 1-2).
- **Cek (unit test):**
  - Daftar slot berisi 07.00 sampai 10.45, total 16.
  - Pukul 23.30 UTC dihitung sebagai tanggal berikutnya di WIB.
  - Pukul 08.05 WIB, slot 08.15 ke bawah tertutup dan 08.30 masih terbuka.
  - Test tetap lolos dengan `TZ=UTC` maupun `TZ=Asia/Jakarta`.

## Autentikasi

[ ] 7. Client Supabase dan proxy sesi
- **Cakupan:** Buat `lib/supabase/client.ts`, `lib/supabase/server.ts`, `lib/supabase/proxy.ts`, dan `proxy.ts` (setup-guide bagian 5). Halaman di `/admin` wajib login, halaman pelanggan tetap publik.
- **Cek:**
  - Membuka `/admin` tanpa login mengarah ke `/login`.
  - `/` (halaman pesan) bisa dibuka tanpa login.
  - Request ke file statis (`/_next/static/...`, gambar) tidak melewati proxy (lihat log atau network tab).

[ ] 8. Halaman login dan logout Rina
- **Cakupan:** Buat akun Rina di dashboard Supabase dan matikan pendaftaran publik. Buat halaman `/login` (email + kata sandi) dengan Server Action, tombol logout, dan pesan error dalam Bahasa Indonesia (PRD R-1).
- **Cek:**
  - Login dengan kredensial benar masuk ke `/admin`.
  - Kata sandi salah menampilkan pesan error dan tetap di `/login`.
  - Setelah logout, `/admin` kembali mengarah ke `/login`.
  - Halaman `/admin` sendiri memeriksa `getClaims()`, jadi tetap terlindungi walaupun proxy dimatikan sementara.
  - Sesi bertahan setelah browser ditutup lalu dibuka lagi.
  - Semua cek di atas juga lolos di `npm run preview` (runtime Workers).

## Fitur pelanggan: memesan

[ ] 9. Daftar menu
- **Cakupan:** Halaman `/` menampilkan menu yang `tersedia = true`, urut `urutan_tampil`, dengan harga format Rupiah, tanpa login (PRD P-1). Tampilan mobile-first.
- **Cek:**
  - Semua menu tersedia tampil sesuai urutan, harga tertulis seperti `Rp25.000`.
  - Item dengan `tersedia = false` tidak muncul.
  - Di lebar 375px tidak ada scroll horizontal.

[ ] 10. Pilih item dan jumlah
- **Cakupan:** Tombol tambah/kurang per item, jumlah minimal 1 kalau item dipilih, dan total harga berjalan (PRD P-2).
- **Cek:**
  - Memilih 2 Kopi Susu (Rp25.000) dan 1 Americano (Rp20.000) menampilkan total Rp70.000.
  - Mengurangi jumlah di bawah 1 menghapus item dari pesanan, bukan menjadi 0 atau negatif.
  - Tombol lanjut nonaktif kalau belum ada item.

[ ] 11. Pilih slot ambil
- **Cakupan:** Daftar slot hari ini dari utilitas item 6, ditambah jumlah pesanan per slot dari database. Slot penuh atau sudah lewat tampil nonaktif dengan label yang jelas. Pilihan hanya satu slot (PRD P-3, P-4, P-5).
- **Cek:**
  - Isi satu slot dengan 5 pesanan lewat SQL, lalu slot itu tampil "Penuh" dan tidak bisa dipilih.
  - Slot yang sudah lewat tampil nonaktif. Uji dengan memalsukan jam di test atau menjalankan pagi hari.
  - Memilih slot lain mengganti pilihan sebelumnya.
  - Kalau semua slot habis, tampil pesan "Pre-order hari ini sudah tutup".

[ ] 12. Form nama, WhatsApp, dan validasi
- **Cakupan:** Field nama dan nomor WhatsApp wajib diisi. Nomor divalidasi sebagai nomor Indonesia (`08`, `628`, `+628`) dan dinormalisasi ke satu format (misalnya `628...`) sebelum disimpan (PRD P-6). Validasi dijalankan di klien dan di server.
- **Cek (unit test + manual):**
  - `081234567890`, `6281234567890`, dan `+6281234567890` diterima dan dinormalisasi sama.
  - `0712345678`, `12345`, dan field kosong ditolak dengan pesan dalam Bahasa Indonesia.
  - Mengirim data tidak valid langsung ke Server Action (melewati form) juga ditolak.

[ ] 13. Ringkasan dan kirim pesanan
- **Cakupan:** Ringkasan pesanan (item, jumlah, total, jam ambil), lalu tombol Kirim yang memanggil Server Action → RPC `create_order` (PRD alur 6.1 langkah 5). Tombol dikunci saat proses supaya tidak terkirim dua kali.
- **Cek:**
  - Setelah Kirim, baris baru muncul di `orders` dan `order_items` dengan status `baru` dan data yang sesuai.
  - Mengetuk Kirim dua kali cepat hanya membuat 1 pesanan.
  - Alur dari buka halaman sampai Kirim bisa selesai dalam < 1 menit di HP (PRD bagian 8).

[ ] 14. Slot penuh saat mengisi form
- **Cakupan:** Kalau `create_order` menolak karena slot penuh, tampilkan pesan yang jelas, perbarui daftar slot, dan minta pelanggan memilih slot lain. Item, nama, dan nomor tidak hilang (PRD P-7).
- **Cek:**
  - Buka form, pilih slot yang terisi 4, lalu isi slot itu sampai 5 lewat SQL. Saat Kirim, pesan "slot penuh" tampil.
  - Setelah pesan muncul, slot tersebut nonaktif, sedangkan item, nama, dan nomor masih terisi.
  - Memilih slot lain lalu Kirim berhasil.

[ ] 15. Halaman konfirmasi
- **Cakupan:** Setelah berhasil, tampilkan nomor pesanan, jam ambil, rincian item, total, dan pengingat bayar di kasir (PRD P-8, alur 6.1 langkah 6). Halaman tidak boleh membuka data pesanan orang lain.
- **Cek:**
  - Semua info di atas tampil dan cocok dengan database.
  - Mengganti ID atau nomor di URL tidak menampilkan pesanan lain. Gunakan token acak atau tampilkan data dari respons kirim, bukan ID berurutan.
  - Reload halaman tidak membuat pesanan baru.

[ ] 16. Anti-spam dasar
- **Cakupan:** Batasi jumlah pesanan dari sumber yang sama dalam waktu singkat (PRD bagian 8). Contohnya maksimal 3 pesanan per IP per 10 menit, dan 1 pesanan aktif per nomor WhatsApp per slot. Mekanismenya dipilih saat implementasi, misalnya tabel di Postgres atau Rate Limiting binding di Cloudflare.
- **Cek:**
  - Pesanan ke-4 dari IP yang sama dalam 10 menit ditolak dengan pesan yang sopan.
  - Pesanan kedua dengan nomor WhatsApp yang sama di slot yang sama ditolak.
  - Pesanan dari IP lain tetap berhasil.

## Fitur Rina: mengelola pesanan

[ ] 17. Daftar pesanan hari ini
- **Cakupan:** Halaman `/admin` menampilkan pesanan dengan tanggal ambil hari ini (WIB). Urutannya jam ambil, lalu waktu dibuat. Tiap kartu menampilkan nomor, jam ambil, nama, WhatsApp, item dan jumlah, total, serta status (PRD R-2, R-3).
- **Cek:**
  - Seed pesanan acak untuk hari ini dan kemarin. Hanya pesanan hari ini yang tampil.
  - Dua pesanan di slot yang sama tampil urut waktu dibuat.
  - Semua field R-3 tampil dan cocok dengan database.
  - Tampilan nyaman di HP dan tablet.

[ ] 18. Ubah status pesanan
- **Cakupan:** Satu tombol per langkah: `Baru` → `Disiapkan` → `Selesai` (PRD R-4). Status tidak bisa mundur atau melompat. Aturan ini dijaga di server atau database, tidak hanya di UI.
- **Cek:**
  - Satu ketukan mengubah `Baru` menjadi `Disiapkan`, dan satu ketukan lagi menjadi `Selesai`. Hasilnya tersimpan di database.
  - Mengirim update langsung dari `Baru` ke `Selesai`, atau dari `Selesai` ke `Baru`, ditolak.
  - Tanpa login, update status ditolak (RLS dari item 5).
  - `diperbarui_pada` ikut berubah.

[ ] 19. Pesanan baru muncul otomatis
- **Cakupan:** Pakai Supabase Realtime (atau polling sebagai cadangan) supaya pesanan baru muncul tanpa reload. Pesanan berstatus `Baru` ditandai mencolok secara visual (PRD R-5).
- **Cek:**
  - Dengan `/admin` terbuka di tablet, buat pesanan dari HP. Pesanan muncul di tempat yang benar dalam beberapa detik tanpa reload.
  - Pesanan `Baru` terlihat jelas berbeda dari `Disiapkan` dan `Selesai`.
  - Setelah layar HP terkunci lalu dibuka lagi, daftar menyusul pesanan yang masuk selama terkunci.
  - Realtime tidak membocorkan data. Klien anon yang subscribe ke `orders` tidak menerima event.

[ ] 20. Link WhatsApp ke pelanggan
- **Cakupan:** Nomor WhatsApp di kartu pesanan bisa diketuk dan membuka `https://wa.me/628...` (PRD R-6).
- **Cek:**
  - Nomor yang disimpan dalam format `08...`, `628...`, atau `+628...` semuanya membuka chat ke nomor yang benar.
  - Di HP, link membuka aplikasi WhatsApp.

## Rilis

[ ] 21. Uji menyeluruh di Cloudflare
- **Cakupan:** Deploy versi lengkap lalu jalankan alur 6.1 dan 6.2 dari PRD di URL produksi memakai HP sungguhan.
- **Cek:**
  - Pelanggan memesan, pesanan muncul di tablet Rina, lalu Rina mengubahnya ke Disiapkan dan Selesai. Semua berhasil di URL produksi.
  - Slot dan tanggal benar dalam WIB. Uji pagi hari dan setelah tengah malam WIB (masih sore UTC).
  - Login Rina bertahan lebih dari 1 jam tanpa ter-logout acak (refresh sesi lewat `proxy.ts` di Workers).
  - Secret key tidak muncul di bundle klien (cari `sb_secret` di DevTools > Sources).
