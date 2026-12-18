// Daftar pesanan hari ini untuk Rina (PRD R-2, R-3, test-list item 17).
// Logika murni (validasi bentuk, urutan, pengelompokan, format) dipisah dari
// ambilPesananHariIni() supaya bisa di-unit-test tanpa Supabase.
//
// Akses data dijaga RLS (item 5): hanya admin yang membaca orders/order_items.
// Halaman /admin tetap memeriksa getClaims() + is_admin sebelum memanggil ini.

import type { SupabaseClient } from '@supabase/supabase-js'
import { normalisasiNomorWa } from './pelanggan.ts'
import { slotValid } from './waktu.ts'

export const STATUS_PESANAN = ['baru', 'disiapkan', 'selesai'] as const
export type StatusPesanan = (typeof STATUS_PESANAN)[number]

export const LABEL_STATUS: Record<StatusPesanan, string> = {
  baru: 'Baru',
  disiapkan: 'Disiapkan',
  selesai: 'Selesai',
}

export type ItemPesananAdmin = { nama: string; jumlah: number; harga: number }

export type PesananAdmin = {
  id: string
  nomorPesanan: string
  /** 'HH:MM' */
  jamSlot: string
  nama: string
  /** Tersimpan ternormalisasi '628…' (item 12). */
  nomorWa: string
  totalHarga: number
  status: StatusPesanan
  /** ISO timestamptz dari database. */
  dibuatPada: string
  items: ItemPesananAdmin[]
}

/** Kolom yang diambil. Nama menu lewat relasi order_items -> menu_items. */
export const SELECT_PESANAN_ADMIN =
  'id, nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga, status, dibuat_pada, ' +
  'order_items(id, jumlah, harga_saat_pesan, menu_items(nama))'

function objekBiasa(x: unknown): x is Record<string, unknown> {
  return typeof x === 'object' && x !== null && !Array.isArray(x)
}

function bilanganBulat(x: unknown, min: number): x is number {
  return Number.isSafeInteger(x) && (x as number) >= min
}

function statusValid(x: unknown): x is StatusPesanan {
  return typeof x === 'string' && (STATUS_PESANAN as readonly string[]).includes(x)
}

/** Satu item: { jumlah, harga_saat_pesan, menu_items: { nama } }. */
function keItem(i: unknown): ItemPesananAdmin | null {
  if (!objekBiasa(i) || !bilanganBulat(i.jumlah, 1) || !bilanganBulat(i.harga_saat_pesan, 0)) return null
  // PostgREST mengembalikan relasi many-to-one sebagai objek.
  const menu = i.menu_items
  if (!objekBiasa(menu) || typeof menu.nama !== 'string') return null
  return { nama: menu.nama, jumlah: i.jumlah, harga: i.harga_saat_pesan }
}

/** Satu baris orders hasil SELECT_PESANAN_ADMIN -> PesananAdmin, null kalau bentuknya tidak dikenali. */
export function kePesananAdmin(r: unknown): PesananAdmin | null {
  if (!objekBiasa(r)) return null
  const { id, nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga, status, dibuat_pada } = r
  if (typeof id !== 'string' || typeof nomor_pesanan !== 'string') return null
  // Postgres `time` terbaca '08:30:00'; slot memakai 'HH:MM'.
  const jamSlot = typeof jam_slot === 'string' ? jam_slot.slice(0, 5) : null
  if (!slotValid(jamSlot)) return null
  if (typeof nama_pelanggan !== 'string' || typeof nomor_whatsapp !== 'string') return null
  if (!bilanganBulat(total_harga, 0) || !statusValid(status)) return null
  if (typeof dibuat_pada !== 'string' || Number.isNaN(Date.parse(dibuat_pada))) return null
  if (!Array.isArray(r.order_items)) return null
  const items: ItemPesananAdmin[] = []
  for (const i of r.order_items) {
    const item = keItem(i)
    if (item === null) return null
    items.push(item)
  }
  return {
    id,
    nomorPesanan: nomor_pesanan,
    jamSlot,
    nama: nama_pelanggan,
    nomorWa: nomor_whatsapp,
    totalHarga: total_harga,
    status,
    dibuatPada: dibuat_pada,
    items,
  }
}

/**
 * Seluruh hasil query -> daftar terurut. Satu baris rusak membuat seluruh
 * hasil null (dianggap error), supaya tidak ada pesanan yang hilang diam-diam
 * dari daftar (PRD: 0 pesanan terlewat).
 */
export function keDaftarPesanan(rows: unknown): PesananAdmin[] | null {
  if (!Array.isArray(rows)) return null
  const hasil: PesananAdmin[] = []
  for (const r of rows) {
    const p = kePesananAdmin(r)
    if (p === null) return null
    hasil.push(p)
  }
  return urutkanPesanan(hasil)
}

/**
 * Mikrodetik sejak epoch dari timestamptz ISO. Postgres menyimpan presisi
 * mikrodetik, sedangkan Date.parse hanya milidetik; tanpa ini dua pesanan
 * dalam milidetik yang sama bisa berurutan beda dengan database.
 */
export function keMikrodetik(iso: string): number {
  const ms = Date.parse(iso)
  const pecahan = /\.(\d+)/.exec(iso)?.[1] ?? ''
  const sisa = Number((pecahan.slice(3, 6) || '0').padEnd(3, '0'))
  return ms * 1000 + sisa
}

/**
 * Urut jam ambil, lalu waktu dibuat, lalu id (PRD R-2). Database sudah
 * mengurutkan dengan aturan yang sama; ini jaring pengaman. Tidak memutasi input.
 */
export function urutkanPesanan(daftar: readonly PesananAdmin[]): PesananAdmin[] {
  return [...daftar].sort(
    (a, b) =>
      a.jamSlot.localeCompare(b.jamSlot) ||
      keMikrodetik(a.dibuatPada) - keMikrodetik(b.dibuatPada) ||
      (a.id < b.id ? -1 : a.id > b.id ? 1 : 0)
  )
}

export type KelompokSlot = { jamSlot: string; pesanan: PesananAdmin[] }

/** Kelompok per jam ambil, mempertahankan urutan input (panggil setelah urutkanPesanan). */
export function kelompokkanPerSlot(daftar: readonly PesananAdmin[]): KelompokSlot[] {
  const hasil: KelompokSlot[] = []
  for (const p of daftar) {
    const terakhir = hasil.at(-1)
    if (terakhir && terakhir.jamSlot === p.jamSlot) terakhir.pesanan.push(p)
    else hasil.push({ jamSlot: p.jamSlot, pesanan: [p] })
  }
  return hasil
}

/** Jumlah pesanan per status untuk ringkasan di atas daftar. */
export function hitungPerStatus(daftar: readonly PesananAdmin[]): Record<StatusPesanan, number> {
  const hasil: Record<StatusPesanan, number> = { baru: 0, disiapkan: 0, selesai: 0 }
  for (const p of daftar) hasil[p.status]++
  return hasil
}

/**
 * '6281234567890' -> '+62 812-3456-7890' (hanya tampilan). Format lain
 * dikembalikan apa adanya. Link chat dibuat oleh linkWa().
 */
export function formatNomorWa(nomor: string): string {
  const m = /^62(8\d{2})(\d{4})(\d{1,5})$/.exec(nomor)
  return m ? `+62 ${m[1]}-${m[2]}-${m[3]}` : nomor
}

/**
 * Link chat WhatsApp untuk Rina (PRD R-6, test-list item 20):
 * '6281234567890' -> 'https://wa.me/6281234567890'.
 *
 * DB selalu menyimpan '628…' (item 12), tapi nomor tetap dinormalisasi ulang
 * dengan aturan yang sama (normalisasiNomorWa), jadi '08…' / '+62 812-…' juga
 * menghasilkan link ke nomor yang benar. wa.me butuh kode negara tanpa '+',
 * spasi, atau strip. Nomor yang tidak valid -> null (tampil tanpa link).
 */
export function linkWa(nomor: string): string | null {
  const n = normalisasiNomorWa(nomor)
  return n === null ? null : `https://wa.me/${n}`
}

/** Pesanan dengan tanggal ambil `tanggal` ('YYYY-MM-DD', dari tanggalHariIniWIB()). */
export async function ambilPesananHariIni(
  supabase: SupabaseClient,
  tanggal: string
): Promise<{ pesanan: PesananAdmin[]; error: null } | { pesanan: null; error: string }> {
  const { data, error } = await supabase
    .from('orders')
    .select(SELECT_PESANAN_ADMIN)
    .eq('tanggal_ambil', tanggal)
    .order('jam_slot', { ascending: true })
    .order('dibuat_pada', { ascending: true })
    .order('id', { ascending: true })
    .order('id', { ascending: true, referencedTable: 'order_items' })

  if (error) return { pesanan: null, error: error.message }
  const pesanan = keDaftarPesanan(data)
  if (pesanan === null) return { pesanan: null, error: 'Bentuk hasil orders tidak dikenali.' }
  return { pesanan, error: null }
}
