# Rencana: Tombol "Pesan via WhatsApp" di tiap menu

## Context
SPEC.md meminta pelanggan bisa pesan menu Ailene Coffee dari HP lewat WhatsApp. Fitur 1 (daftar menu dengan nama, deskripsi, harga) **sudah ada** di `index.html` (6 kartu `li.menu-item` di section `#menu`). Jadi yang dikerjakan sekarang adalah **fitur 2: tombol pesan di tiap menu**, dan pesan WhatsApp dari tiap tombol **wajib menyertakan nama menu yang dipilih** (permintaan user). Contoh isi pesan: `Halo Ailene Coffee, saya mau pesan Kopi Susu Senja.`

Kriteria selesai: tiap menu punya tombol sendiri, klik membuka WhatsApp ke 6281200000000, tinggi tombol minimal 44px, dan tampilan menu lama tidak berubah selain ada tombol baru.

## File yang diubah
- `index.html` saja

## Yang dipakai ulang (sudah ada di index.html)
- Kelas `.btn` + `.btn-wa` (`index.html:144-160`): pill hijau dengan `min-height: 48px`, jadi syarat 44px sudah terpenuhi
- Ikon SVG WhatsApp yang sama dengan tombol hero dan CTA
- Pola link yang sudah dipakai: `https://wa.me/6281200000000?text=...` dengan `target="_blank" rel="noopener"`. Untuk tombol menu, bagian `text` diganti jadi pesan berisi nama menu, di-URL-encode (spasi `%20`, koma `%2C`), misal:
  `https://wa.me/6281200000000?text=Halo%20Ailene%20Coffee%2C%20saya%20mau%20pesan%20Kopi%20Susu%20Senja.`

## Urutan langkah
1. **Tambah CSS kecil** di blok `/* ---------- Menu ---------- */`: kelas baru (misal `.menu-order`) dengan `margin-top: auto` dan `padding-top: 16px`, supaya tombol selalu menempel di bawah kartu dan sejajar walau panjang deskripsi beda. Tombol di dalamnya dibuat lebar penuh kartu biar gampang disentuh di HP. Aturan CSS yang sudah ada tidak disentuh.
2. **Tambah tombol di kartu pertama** (Kopi Susu Senja): `<div class="menu-order"><a class="btn btn-wa" ...>` setelah `<p>` deskripsi. `href` berisi pesan dengan nama "Kopi Susu Senja", dan `aria-label="Pesan Kopi Susu Senja via WhatsApp"` supaya pembaca layar bisa membedakan 6 tombol yang teksnya sama.
3. **Cek kartu pertama di browser** (lebar HP 375px dan desktop): klik tombol, pastikan pesan di WhatsApp terbaca "Halo Ailene Coffee, saya mau pesan Kopi Susu Senja." tanpa karakter aneh. Kalau ada masalah, cukup diperbaiki di satu tempat.
4. **Salin ke 5 kartu lain**, ganti nama menu di `href` dan `aria-label` (Espresso, Cappuccino, Es Kopi Gula Aren, V60 Java Preanger, Matcha Latte). Nama ditulis persis sama dengan `<h3>` kartunya.
5. **Verifikasi akhir** (lihat bawah).

Tanpa JavaScript: tiap tombol cukup link `wa.me` statis dengan nama menunya sendiri. Ini paling sederhana untuk 6 menu dan tetap jalan walau JS mati. Konsekuensinya, kalau nama menu diganti nanti, `<h3>`, `href`, dan `aria-label` harus diganti bersamaan; ditandai dengan komentar `<!-- GANTI -->` seperti pola yang sudah ada.

## Verifikasi
- Buka `index.html` di browser, DevTools mode HP (375px): 6 kartu, masing-masing ada satu tombol hijau di bawah, tombol sejajar antarkartu dalam satu baris (2 kolom di ≥600px, 3 kolom di ≥900px).
- Cek di DevTools bahwa tinggi tiap tombol ≥ 44px (seharusnya 48px).
- Klik tiap tombol: tab baru ke `wa.me/6281200000000` (di HP membuka aplikasi WhatsApp), dan kolom pesan sudah terisi dengan nama menu yang **sesuai kartu yang diklik**. Cek keenamnya, jangan hanya satu.
- Bandingkan dengan tampilan sebelumnya: judul, harga, deskripsi, warna, dan jarak kartu tetap sama; hero, jam/lokasi, CTA, dan tombol mengambang tidak berubah.
- Tab dengan keyboard: tiap tombol dapat outline fokus oranye yang sudah ada.
