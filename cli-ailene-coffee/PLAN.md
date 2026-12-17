# Rencana: tombol "Pesan via WhatsApp" di tiap menu, terisi nama menu

## Context
Daftar menu (fitur 1 di SPEC.md) sudah ada di `index.html`, tetapi pelanggan belum bisa memesan langsung dari sebuah menu. Yang dikerjakan: satu tombol di tiap menu yang membuka WhatsApp kedai, dengan pesan yang sudah menyebut menu yang dipilih (fitur 2 dan 3).

Contoh pesan dari kartu Kopi Susu Senja:
> Halo Ailene Coffee, saya mau pesan: Kopi Susu Senja

## File yang diubah
Hanya `index.html`. Nama menu ditulis langsung di tautan tiap tombol, jadi tidak perlu JavaScript.

## Yang dipakai ulang
- Kelas `.btn` dan `.btn-wa` (baris 144-160): warna hijau, tinggi minimal 48px, sudah di atas syarat 44px
- Tautan dan ikon WhatsApp dari tombol hero (baris 324-327). Teks pembukanya sama, tinggal ditambah nama menu
- Kelas `.sr-only` (baris 282)

## Urutan langkah
1. **Satu menu dulu.** Tambahkan tombol di bawah deskripsi Kopi Susu Senja. Tautannya:
   `https://wa.me/6281200000000?text=Halo%20Ailene%20Coffee%2C%20saya%20mau%20pesan%3A%20Kopi%20Susu%20Senja`
   Sertakan juga nama menu dalam `.sr-only` agar pembaca layar bisa membedakan keenam tombol.
2. **Rapikan letaknya** lewat CSS khusus `.menu-item .btn`:
   - menempel di dasar kartu, supaya tombol sejajar walau panjang deskripsi berbeda
   - jarak sekitar 16px dari deskripsi
   - padding samping dan huruf sedikit lebih kecil, supaya teks tetap satu baris di kartu sempit (lebar layar sekitar 600px dan 900px)
3. **Cek menu pertama** di lebar HP, termasuk isi pesannya, sebelum disalin.
4. **Salin ke 5 menu lain**, ganti nama menu di tautan dan di teks `.sr-only`: Espresso, Cappuccino, Es Kopi Gula Aren, V60 Java Preanger, Matcha Latte. Tambahkan komentar `GANTI` yang mengingatkan bahwa nama menu di tautan harus ikut diganti bila nama menu berubah.
5. **Cek seluruh halaman** dengan daftar di bawah.

Tombol umum di hero, CTA, dan tombol mengambang tidak diubah, karena tidak terkait satu menu.

## Verifikasi
- Ada tepat 6 tombol di daftar menu, masing-masing menuju `wa.me/6281200000000`
- Nama menu di pesan tiap tombol sama persis dengan judul kartunya
- Buka `index.html` di lebar 360, 600, 900, dan 1280px: tombol sejajar, teks satu baris, tidak ada geser ke samping
- Tinggi tiap tombol minimal 44px
- Nama, deskripsi, harga, warna, dan susunan kartu tidak berubah. Kartu hanya bertambah tinggi karena tombol
- Klik tombol di HP membuka WhatsApp dengan pesan terisi. Nomor di SPEC.md masih contoh, jadi pengiriman pesan sungguhan baru bisa dites setelah nomor asli dipasang
