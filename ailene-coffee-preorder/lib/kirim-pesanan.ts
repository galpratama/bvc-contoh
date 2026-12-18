// Kirim pesanan (PRD alur 6.1 langkah 5, test-list item 13). Logika murni
// tanpa React/Supabase supaya dipakai Server Action dan bisa di-unit-test.
//
// Server Action adalah endpoint publik: semua isian divalidasi ulang di sini,
// walaupun klien sudah memvalidasi di langkah sebelumnya. Harga, kuota slot,
// slot lewat, dan idempotensi dijaga create_order di database
// (migration 20261218200000_kirim_pesanan.sql).

import { validasiPelanggan, type ErrorPelanggan } from './pelanggan.ts'
import { slotValid } from './waktu.ts'
import { MAKS_PER_ITEM } from './keranjang.ts'

/** Sama dengan batas p_items di create_order. */
export const MAKS_JENIS_ITEM = 50

export type KirimanValid = {
  nama: string
  nomorWhatsapp: string
  jamSlot: string
  items: { menu_item_id: number; jumlah: number }[]
  kunci: string
}

export type KodeGagal =
  | 'data_tidak_valid'
  | 'slot_penuh'
  | 'slot_lewat'
  | 'menu_tidak_valid'
  | 'terlalu_sering'
  | 'nomor_sudah_pesan'
  | 'gagal'

export const PESAN_KIRIM: Record<KodeGagal, string> = {
  data_tidak_valid: 'Data pesanan tidak lengkap atau tidak valid. Periksa lagi pesananmu.',
  slot_penuh: 'Jam ambil ini baru saja penuh. Pilih jam ambil lain.',
  slot_lewat: 'Jam ambil ini sudah lewat. Pilih jam ambil lain.',
  menu_tidak_valid: 'Ada menu yang sedang habis. Ubah pesanan lalu kirim lagi.',
  terlalu_sering:
    'Maaf, sudah ada beberapa pesanan dari perangkat atau jaringan ini dalam waktu singkat. Coba lagi dalam 10 menit, atau pesan langsung di kasir.',
  nomor_sudah_pesan: 'Nomor WhatsApp ini sudah punya pesanan di jam ambil yang sama. Pilih jam ambil lain.',
  gagal: 'Pesanan belum terkirim. Coba lagi sebentar lagi.',
}

/** Data halaman konfirmasi (item 15), dari create_order atau lihat_pesanan. */
export type DataKonfirmasi = {
  nomorPesanan: string
  tanggalAmbil: string | null
  jamSlot: string
  totalHarga: number
  items: { nama: string; jumlah: number; harga: number }[]
}

/** Hasil kirim: data konfirmasi + token halaman /pesanan/<token>. */
export type PesananTerkirim = DataKonfirmasi & { token: string }

export type HasilKirim =
  | { ok: true; pesanan: PesananTerkirim }
  | { ok: false; kode: KodeGagal; pesan: string; errors?: ErrorPelanggan }

const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

function objekBiasa(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

/**
 * Keranjang dari klien: objek {menu_item_id: jumlah}, sama dengan
 * lib/keranjang.ts. Jumlah 1..MAKS_PER_ITEM, id bilangan bulat positif.
 */
function validasiKeranjang(x: unknown): KirimanValid['items'] | null {
  if (!objekBiasa(x)) return null
  const entri = Object.entries(x)
  if (entri.length === 0 || entri.length > MAKS_JENIS_ITEM) return null
  const items: KirimanValid['items'] = []
  for (const [id, jumlah] of entri) {
    if (!/^[1-9][0-9]{0,14}$/.test(id)) return null
    if (typeof jumlah !== 'number' || !Number.isInteger(jumlah) || jumlah < 1 || jumlah > MAKS_PER_ITEM) return null
    items.push({ menu_item_id: Number(id), jumlah })
  }
  return items
}

export function validasiKiriman(
  input: unknown
): { ok: true; data: KirimanValid } | { ok: false; errors?: ErrorPelanggan } {
  if (!objekBiasa(input)) return { ok: false }
  const pelanggan = validasiPelanggan({ nama: input.nama, whatsapp: input.whatsapp })
  if (!pelanggan.ok) return { ok: false, errors: pelanggan.errors }
  if (!slotValid(input.jamSlot)) return { ok: false }
  const items = validasiKeranjang(input.keranjang)
  if (items === null) return { ok: false }
  if (typeof input.kunci !== 'string' || !POLA_UUID.test(input.kunci)) return { ok: false }
  return {
    ok: true,
    data: { ...pelanggan.data, jamSlot: input.jamSlot, items, kunci: input.kunci.toLowerCase() },
  }
}

/** Pesan error create_order (PostgREST `message`) -> kode untuk UI. */
export function kodeErrorRpc(message: unknown): KodeGagal {
  switch (message) {
    case 'slot_penuh':
      return 'slot_penuh'
    case 'slot_lewat':
      return 'slot_lewat'
    case 'menu_tidak_valid':
      return 'menu_tidak_valid'
    case 'terlalu_sering':
      return 'terlalu_sering'
    case 'nomor_sudah_pesan':
      return 'nomor_sudah_pesan'
    // Server Action sudah memvalidasi, jadi ini hanya muncul kalau aturan
    // klien dan database tidak sama.
    case 'item_tidak_valid':
    case 'slot_tidak_valid':
      return 'data_tidak_valid'
    default:
      return 'gagal'
  }
}

export function gagal(kode: KodeGagal, errors?: ErrorPelanggan): HasilKirim {
  return errors ? { ok: false, kode, pesan: PESAN_KIRIM[kode], errors } : { ok: false, kode, pesan: PESAN_KIRIM[kode] }
}

/** Token halaman konfirmasi: UUID (orders.token_lihat). */
export function tokenValid(x: unknown): x is string {
  return typeof x === 'string' && POLA_UUID.test(x)
}

/**
 * Hasil lihat_pesanan (atau create_order) -> data halaman konfirmasi. Hanya
 * field yang ditampilkan, bukan baris database mentah. null kalau bentuknya
 * tidak dikenali.
 */
export function keKonfirmasi(r: unknown): DataKonfirmasi | null {
  if (!objekBiasa(r)) return null
  const { nomor_pesanan, tanggal_ambil, jam_slot, total_harga, items } = r
  if (typeof nomor_pesanan !== 'string' || !slotValid(jam_slot)) return null
  if (!Number.isInteger(total_harga) || (total_harga as number) < 0 || !Array.isArray(items)) return null
  const tanggalAmbil =
    typeof tanggal_ambil === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(tanggal_ambil) ? tanggal_ambil : null
  const hasil: DataKonfirmasi['items'] = []
  for (const i of items) {
    if (!objekBiasa(i) || typeof i.nama !== 'string') return null
    if (!Number.isInteger(i.jumlah) || !Number.isInteger(i.harga_saat_pesan)) return null
    hasil.push({ nama: i.nama, jumlah: i.jumlah as number, harga: i.harga_saat_pesan as number })
  }
  return { nomorPesanan: nomor_pesanan, tanggalAmbil, jamSlot: jam_slot, totalHarga: total_harga as number, items: hasil }
}

/** Hasil create_order -> data konfirmasi + token. Token wajib UUID. */
export function keTerkirim(r: unknown): PesananTerkirim | null {
  if (!objekBiasa(r) || !tokenValid(r.token)) return null
  const data = keKonfirmasi(r)
  return data === null ? null : { ...data, token: r.token.toLowerCase() }
}

// ---------------------------------------------------------------------------
// Anti-spam (test-list item 16): sumber pengirim untuk create_order p_sumber.
// ---------------------------------------------------------------------------

/** Bucket bersama untuk request tanpa IP: tetap kena batas (fail-closed). */
export const SUMBER_TANPA_IP = 'tanpa-ip'

/**
 * IP pengirim dari header `cf-connecting-ip`. Di Cloudflare Workers header ini
 * diisi Cloudflare dan tidak bisa dipalsukan klien. `x-forwarded-for` sengaja
 * tidak dipakai karena isinya bisa dikirim klien. Nilai yang bukan bentuk IP
 * (v4/v6) atau terlalu panjang diperlakukan sebagai tanpa IP.
 */
export function sumberDariHeader(h: { get(nama: string): string | null }): string {
  const ip = h.get('cf-connecting-ip')?.trim().toLowerCase() ?? ''
  if (ip === '' || ip.length > 45 || !/^[0-9a-f.:]+$/.test(ip)) return SUMBER_TANPA_IP
  return ip
}

/** SHA-256 hex dari sumber, supaya IP mentah tidak disimpan di database. */
export async function hashSumber(sumber: string): Promise<string> {
  const data = new TextEncoder().encode('ailene-sumber:' + sumber)
  const hash = new Uint8Array(await crypto.subtle.digest('SHA-256', data))
  return Array.from(hash, (b) => b.toString(16).padStart(2, '0')).join('')
}
