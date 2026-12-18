# Spec mini: LatihIn

## Masalah
Fresh graduate sering gugup di interview kerja pertama karena belum pernah latihan menjawab pertanyaan sungguhan.

## Pengguna
Sinta, fresh graduate yang mau latihan interview untuk posisi Frontend Developer junior. Akun QA: `sinta@latihin.test`.

## Alur inti
1. Sinta login, lalu memilih posisi.
2. AI menanyakan 5 pertanyaan, satu per satu.
3. Sinta menjawab tiap pertanyaan.
4. AI memberi feedback per jawaban, lalu ringkasan di akhir sesi.

## Aturan bisnis
- Gratis 5 sesi per hari.
- Mau lebih? Beli paket "20 sesi" lewat Mayar (sandbox selama latihan).

## Batas biaya
- Kuota gratis: 5 sesi per user per hari, dicatat di tabel `pemakaian` (satu baris per sesi) dan dicek di server.
- Panjang jawaban maksimal: 1.500 karakter per pertanyaan.
- Model AI: [ISI dari Peta Jalur], model ringan cukup untuk tanya jawab interview.
- Batas belanja bulanan di Console: [ISI angka kecil], diisi sebelum app dibuka untuk orang lain.

## Aturan wajib
- Key AI dan key Mayar hanya di variabel server, tanpa awalan `NEXT_PUBLIC_`.
- RLS aktif di semua tabel sejak migration pertama.
- Paket hanya aktif setelah server mengecek status transaksi ke API Mayar.

## Tidak termasuk (untuk saat ini)
- Rekaman suara atau video jawaban.
- Riwayat dibagikan ke orang lain.
- Langganan bulanan.
