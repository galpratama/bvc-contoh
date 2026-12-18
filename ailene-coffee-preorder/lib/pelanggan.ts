// Data pelanggan (PRD P-6): nama dan nomor WhatsApp wajib, nomor Indonesia
// diawali 08, 628, atau +628. Tanpa React supaya dipakai klien (validasi
// cepat) dan server (Server Action, sumber kebenaran), serta bisa di-unit-test.
// Database menormalisasi dan mengecek lagi (trigger + constraint di migration
// 20261218190000_normalisasi_nomor_whatsapp.sql).

export const MAKS_NAMA = 100
const MAKS_INPUT_WA = 30

export const PESAN = {
  namaKosong: 'Nama wajib diisi.',
  namaPanjang: `Nama maksimal ${MAKS_NAMA} karakter.`,
  namaTidakValid: 'Nama berisi karakter yang tidak valid.',
  waKosong: 'Nomor WhatsApp wajib diisi.',
  waTidakValid:
    'Nomor WhatsApp harus nomor Indonesia yang diawali 08, 628, atau +628, misalnya 081234567890.',
} as const

export type DataPelanggan = { nama: string; nomorWhatsapp: string }
export type ErrorPelanggan = { nama?: string; whatsapp?: string }
export type HasilValidasi =
  | { ok: true; data: DataPelanggan }
  | { ok: false; errors: ErrorPelanggan }

// Rentang digit sama dengan constraint DB: 08 + 8..11 digit (10-13 digit).
const POLA_WA = /^(?:\+62|62|0)(8\d{8,11})$/

// Hasil: "628..." atau null kalau bukan nomor Indonesia yang valid.
// Spasi, tanda hubung, titik, dan kurung diabaikan (0812-3456-7890).
export function normalisasiNomorWa(raw: string): string | null {
  if (raw.length > MAKS_INPUT_WA) return null
  const cocok = POLA_WA.exec(raw.replace(/[\s().-]/g, ''))
  return cocok ? `62${cocok[1]}` : null
}

function teks(v: unknown): string {
  return typeof v === 'string' ? v : ''
}

// Nilai bukan string (misalnya File dari FormData) dianggap kosong.
export function validasiPelanggan(input: { nama: unknown; whatsapp: unknown }): HasilValidasi {
  const errors: ErrorPelanggan = {}

  const nama = teks(input.nama).replace(/\s+/g, ' ').trim()
  if (nama === '') errors.nama = PESAN.namaKosong
  else if (/\p{Cc}/u.test(nama)) errors.nama = PESAN.namaTidakValid
  // Hitung code point, sama dengan char_length di Postgres.
  else if ([...nama].length > MAKS_NAMA) errors.nama = PESAN.namaPanjang

  const waMentah = teks(input.whatsapp).trim()
  const nomorWhatsapp = waMentah === '' ? null : normalisasiNomorWa(waMentah)
  if (waMentah === '') errors.whatsapp = PESAN.waKosong
  else if (nomorWhatsapp === null) errors.whatsapp = PESAN.waTidakValid

  if (errors.nama || errors.whatsapp || nomorWhatsapp === null) return { ok: false, errors }
  return { ok: true, data: { nama, nomorWhatsapp } }
}

export function dariFormData(fd: FormData): HasilValidasi {
  return validasiPelanggan({ nama: fd.get('nama'), whatsapp: fd.get('whatsapp') })
}
