# Test List: Pre-order Ailene Coffee

Disusun dari [PRD.md](PRD.md) dan [docs/setup-guide.md](docs/setup-guide.md). Setiap item kira-kira 1-2 jam kerja. Item ditandai `[x]` setelah semua langkah di "Cara cek" lolos.

## Asumsi sementara (dari pertanyaan terbuka PRD)

Nilai di bawah disimpan sebagai konstanta di satu tempat supaya mudah diganti setelah Rina memutuskan:

- Slot terakhir **10.45** (16 slot, 07.00-10.45). *(PRD 11.1)*
- Batas pesan **15 menit** sebelum jam ambil. *(PRD 11.2)*
- Kuota dihitung per **jumlah pesanan**, bukan jumlah item. *(PRD 11.7)*
- Belum ada status `Dibatalkan` dan belum ada varian menu. *(PRD 11.4, 11.8)*

---

[x] 1. Inisialisasi project dan setup

- **Cakupan:** Buat project Next.js 16.5 dengan OpenNext Cloudflare (setup-guide langkah 2 dan 9.1-9.6): `wrangler.jsonc`, `open-next.config.ts`, `next.config.ts`, script `preview`/`deploy`, `.gitignore` (`.open-next`, `.env*`, `.dev.vars`). Pasang Vitest untuk unit test.
- **Cara cek:**
  - `npm run dev` lalu buka `http://localhost:3000`: halaman awal tampil.
  - `npm run preview`: halaman yang sama tampil di runtime Workers.
  - `npm run lint` dan `npx vitest run` (satu test dummy) lolos tanpa error.
  - `git status` tidak menampilkan `.env.local` atau `.dev.vars`.

[ ] 2. Skema database

- **Cakupan:** Migration SQL untuk `menu_items`, `orders`, `order_items` sesuai PRD bagian 9. Termasuk: `status` dibatasi `baru`/`disiapkan`/`selesai` (default `baru`), `jumlah >= 1`, harga `>= 0`, `harga_saat_pesan` di `order_items`, `updated_at` otomatis lewat trigger, index `(tanggal_ambil, jam_slot)`. Nomor pesanan pendek yang mudah dibaca (misalnya urut per hari).
- **Cara cek:**
  - Migration jalan tanpa error di project Supabase (CLI `supabase db push` atau SQL Editor).
  - Di SQL Editor: insert `status = 'xyz'` ditolak; insert `jumlah = 0` ditolak.
  - Update satu baris `orders`, lalu `updated_at` berubah.

[ ] 3. Seed menu dan koneksi Supabase dari Next.js

- **Cakupan:** Seed menu awal (PRD 10: menu diisi langsung ke database). Buat `lib/supabase/client.ts` dan `server.ts` (setup-guide langkah 4-5), lalu isi env var di `.env.local`.
- **Cara cek:**
  - Halaman sementara (Server Component) menampilkan jumlah baris `menu_items` dari Supabase.
  - Hapus env var, maka halaman error dengan pesan jelas (bukan diam-diam kosong).

[ ] 4. Row Level Security

- **Cakupan:** Aktifkan RLS di ketiga tabel. `anon` hanya boleh SELECT `menu_items` yang tersedia. `authenticated` boleh SELECT semua tabel dan UPDATE `orders.status`. Tidak ada INSERT langsung ke `orders`/`order_items` untuk `anon` (lewat RPC di item 5).
- **Cara cek:** Script kecil memakai publishable key tanpa login:
  - `select` dari `menu_items` mengembalikan item tersedia saja.
  - `select` dari `orders` mengembalikan 0 baris.
  - `insert` langsung ke `orders` ditolak.
  - Login sebagai Rina dengan key yang sama, lalu `select` dari `orders` mengembalikan data.

[ ] 5. Util zona waktu, slot, Rupiah, dan nomor WhatsApp

- **Cakupan:** Fungsi murni di TypeScript: `todayWIB(now)`, `generateSlots()`, `isSlotClosed(slot, now)` (sudah lewat atau kurang dari 15 menit lagi), `formatRupiah(25000)` menjadi `Rp25.000`, `validateWhatsApp()` (awalan 08 / 628 / +628) dan normalisasi ke `628...`.
- **Cara cek:** `npx vitest run` dengan kasus jam tetap, minimal:
  - `2026-12-19T00:10:00Z` (07.10 WIB): slot 07.00 dan 07.15 tertutup, 07.30 terbuka.
  - `2026-12-18T17:30:00Z` (00.30 WIB tanggal 19): `todayWIB` = `2026-12-19`.
  - `generateSlots()` menghasilkan 16 slot, 07.00 sampai 10.45.
  - `0812...`, `62812...`, `+62812...` valid; `0712...`, `812...`, nomor terlalu pendek tidak valid.

[ ] 6. RPC buat pesanan (dasar)

- **Cakupan:** Fungsi Postgres `buat_pesanan(nama, nomor_wa, jam_slot, items[])` yang bisa dipanggil `anon` (`security definer`). Menghitung tanggal dan jam dalam `Asia/Jakarta`, menolak slot di luar jam layanan atau yang sudah tertutup, menyalin harga dari `menu_items`, menghitung total di server (bukan dari klien), menolak item yang tidak tersedia, lalu mengembalikan nomor pesanan, jam ambil, rincian item, dan total.
- **Cara cek:** Panggil lewat `supabase.rpc()` dengan publishable key:
  - Pesanan valid berhasil; baris muncul di `orders` dan `order_items` dengan harga sesuai menu.
  - Ubah harga menu setelahnya, maka `harga_saat_pesan` pesanan lama tidak berubah.
  - Slot 06.45, slot yang sudah lewat, item `tersedia = false`, dan jumlah 0 masing-masing ditolak dengan pesan error yang bisa dibedakan.

[ ] 7. Kuota 5 pesanan per slot dijamin di database

- **Cakupan:** Di dalam `buat_pesanan`, kunci per (tanggal, slot) (misalnya `pg_advisory_xact_lock`) sebelum menghitung pesanan yang ada, lalu tolak jika sudah 5. Kode error khusus `SLOT_PENUH` untuk dipakai UI (P-7).
- **Cara cek:**
  - Script menembak **10 panggilan paralel** ke slot yang sama: tepat 5 berhasil, 5 mendapat `SLOT_PENUH`.
  - `select count(*)` per slot di database = 5.
  - Ulangi 3 kali dengan slot berbeda, hasilnya selalu konsisten.

[ ] 8. RPC ketersediaan slot

- **Cakupan:** Fungsi `ketersediaan_slot()` untuk `anon` yang mengembalikan setiap slot hari ini beserta status `tersedia` / `penuh` / `lewat`, tanpa membuka data pelanggan.
- **Cara cek:**
  - Dengan 5 pesanan di slot 08.00: slot itu berstatus `penuh`.
  - Uji di jam layanan nyata, atau buat fungsi menerima parameter waktu opsional untuk pengujian: slot yang sudah lewat berstatus `lewat`.
  - Respons tidak berisi nama atau nomor WhatsApp.

[ ] 9. Proxy dan proteksi rute admin

- **Cakupan:** `proxy.ts` dan `lib/supabase/proxy.ts` sesuai setup-guide langkah 6. Hanya `/pesanan` yang wajib login; halaman pelanggan tetap publik. Halaman `/pesanan` juga memanggil `getClaims()` sendiri.
- **Cara cek:**
  - Dalam keadaan logout, buka `/pesanan` dan diarahkan ke `/login`.
  - Halaman `/` (pemesanan) terbuka tanpa login.
  - `curl -I` ke `/pesanan` tanpa cookie mengembalikan redirect, bukan isi halaman.
  - Uji yang sama lolos di `npm run preview` (proxy di OpenNext masih eksperimental).

[ ] 10. Halaman login dan logout Rina (R-1)

- **Cakupan:** Halaman `/login` (email + kata sandi, Bahasa Indonesia, mobile-first), Server Action `login` dan `logout`. Akun Rina dibuat di dashboard Supabase dan pendaftaran publik dimatikan.
- **Cara cek:**
  - Login dengan kredensial benar, lalu masuk ke `/pesanan`.
  - Kata sandi salah menampilkan "Email atau kata sandi salah." dan tetap di `/login`.
  - Logout, lalu `/pesanan` kembali redirect ke `/login`.
  - Panggil `supabase.auth.signUp()` dengan publishable key: ditolak.
  - Biarkan sesi lebih dari 1 jam (masa token), muat ulang `/pesanan`: tetap login (refresh session jalan).

[ ] 11. Halaman menu pelanggan (P-1, P-2)

- **Cakupan:** Halaman `/` menampilkan menu tersedia dengan urutan tampil, harga format Rupiah, tombol tambah/kurang jumlah (minimal 1 jika dipilih), dan total berjalan.
- **Cara cek:**
  - Buka di viewport 375px (DevTools mode HP): tidak ada scroll horizontal, tombol mudah diketuk.
  - Item dengan `tersedia = false` tidak tampil.
  - Pilih 2 item dengan jumlah berbeda: total sesuai perhitungan manual.
  - Tombol lanjut nonaktif selama belum ada item dipilih.

[ ] 12. Pemilih slot ambil (P-3, P-4, P-5)

- **Cakupan:** Komponen pemilih slot memakai data dari RPC item 8. Slot `penuh` ditampilkan dengan label "Penuh", slot `lewat` disembunyikan atau dinonaktifkan; hanya satu slot bisa dipilih.
- **Cara cek:**
  - Isi slot 08.00 dengan 5 pesanan, lalu muat ulang: 08.00 berlabel "Penuh" dan tidak bisa diketuk.
  - Slot sebelum jam sekarang + 15 menit tidak bisa dipilih.
  - Setelah 10.45 WIB, tampil pesan bahwa pre-order hari ini sudah tutup.

[ ] 13. Form data pelanggan dan ringkasan (P-6, alur 6.1 langkah 4-5)

- **Cakupan:** Input nama dan nomor WhatsApp (wajib, validasi dari item 5, `inputmode="tel"`), lalu layar ringkasan berisi item, jumlah, total, dan jam ambil sebelum tombol Kirim.
- **Cara cek:**
  - Nama kosong atau nomor `0712345` menampilkan pesan error di bawah field dan tombol Kirim tidak jalan.
  - Ringkasan menampilkan data yang sama persis dengan pilihan sebelumnya.
  - Kembali dari ringkasan ke form tidak menghapus isian.

[ ] 14. Kirim pesanan dan halaman konfirmasi (P-8)

- **Cakupan:** Server Action memanggil `buat_pesanan`, validasi ulang input di server, lalu tampilkan konfirmasi: nomor pesanan, jam ambil, rincian item, total, dan pengingat "Bayar di kasir saat mengambil".
- **Cara cek:**
  - Pesanan valid menampilkan halaman konfirmasi dan barisnya ada di database.
  - Total di konfirmasi sama dengan total di database (dihitung server).
  - Kirim data yang dimanipulasi (harga palsu lewat DevTools): total tetap dari harga menu.

[ ] 15. Slot penuh saat formulir diisi (P-7)

- **Cakupan:** Jika `buat_pesanan` mengembalikan `SLOT_PENUH`, kembali ke pemilih slot dengan pesan jelas, data slot dimuat ulang, dan item/nama/nomor tetap terisi.
- **Cara cek:**
  - Buka form di dua tab dan pilih slot yang sudah berisi 4 pesanan. Kirim tab A (berhasil), lalu tab B.
  - Tab B menampilkan pesan slot penuh, slot itu kini "Penuh", dan isian lain tidak hilang.

[ ] 16. Daftar pesanan hari ini untuk Rina (R-2, R-3, R-6)

- **Cakupan:** Halaman `/pesanan` menampilkan pesanan dengan tanggal ambil hari ini (WIB), urut jam ambil lalu waktu dibuat. Tiap kartu berisi nomor pesanan, jam ambil, nama, nomor WhatsApp sebagai link `https://wa.me/628...`, item dan jumlah, total, status.
- **Cara cek:**
  - Seed pesanan acak di 3 slot dan 1 pesanan tanggal kemarin: hanya pesanan hari ini tampil, urutannya benar.
  - Uji di jam 00.30 WIB (atau dengan waktu tiruan): tanggal "hari ini" mengikuti WIB, bukan UTC.
  - Ketuk nomor WhatsApp di HP: membuka chat ke nomor yang benar.

[ ] 17. Ubah status pesanan (R-4)

- **Cakupan:** Satu tombol per kartu untuk langkah berikutnya: `Baru` → `Disiapkan` → `Selesai`. Server Action memanggil `getClaims()` dulu, dan hanya mengizinkan transisi maju satu langkah.
- **Cara cek:**
  - Satu ketukan mengubah status dan tampilan langsung ter-update.
  - Panggil action dalam keadaan logout (misalnya dari tab lain setelah logout): ditolak.
  - Coba ubah `Selesai` ke `Baru` lewat SQL sebagai `authenticated`: ditolak (constraint atau trigger).

[ ] 18. Pesanan baru muncul tanpa muat ulang (R-5)

- **Cakupan:** Langganan Supabase Realtime pada `orders` di halaman `/pesanan` (hanya untuk user login, tetap tunduk pada RLS). Pesanan berstatus `Baru` diberi tampilan berbeda yang jelas (warna/badge).
- **Cara cek:**
  - Buka `/pesanan` di tablet, lalu buat pesanan dari HP: kartu baru muncul dalam beberapa detik tanpa refresh.
  - Pesanan `Baru` terlihat beda dari `Disiapkan`/`Selesai` sekilas pandang.
  - Matikan Wi-Fi 1 menit lalu nyalakan lagi: pesanan yang masuk selama offline tetap muncul (muat ulang data saat tersambung kembali).

[ ] 19. Anti-spam dasar

- **Cakupan:** Batasi pengiriman pesanan dari sumber yang sama dalam waktu singkat. Usulan: maksimal 2 pesanan aktif per nomor WhatsApp per hari di dalam `buat_pesanan`, ditambah batas per IP di Server Action (misalnya Cloudflare Rate Limiting binding). Angka pastinya dikonfirmasi ke Rina.
- **Cara cek:**
  - Pesanan ke-3 dengan nomor yang sama pada hari yang sama ditolak dengan pesan ramah.
  - Script mengirim 20 request cepat dari satu IP: sebagian besar ditolak setelah batas tercapai, dan slot tidak habis.

[ ] 20. Deploy ke Cloudflare Workers

- **Cakupan:** Atur env var `NEXT_PUBLIC_*` sebagai build variable dan runtime variable di Cloudflare (setup-guide 9.7), lalu `npm run deploy`.
- **Cara cek (smoke test di URL produksi):**
  - Halaman pemesanan tampil dan menu termuat.
  - Buat satu pesanan uji sampai konfirmasi.
  - Login sebagai Rina, pesanan uji tampil, ubah status sampai `Selesai`.
  - Logout, lalu `/pesanan` redirect ke `/login`.
  - Response halaman `/pesanan` yang berisi `Set-Cookie` tidak di-cache (cek header `Cache-Control` di DevTools).

[ ] 21. Uji alur lengkap di HP (kebutuhan non-fungsional)

- **Cakupan:** Uji manual di HP sungguhan untuk dua sisi, sebelum masa uji internal (PRD 12.1).
- **Cara cek:**
  - Pelanggan yang sudah tahu pesanannya menyelesaikan pemesanan dalam **kurang dari 1 menit** (ukur dengan stopwatch, 3 kali).
  - Semua teks dalam Bahasa Indonesia dan harga berformat `Rp25.000`.
  - Di akhir hari uji, query "pesanan hari ini yang belum `Selesai`" mengembalikan 0 baris setelah semua diproses (metrik "pesanan terlewat").
