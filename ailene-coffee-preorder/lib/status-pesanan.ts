// Ubah status pesanan (PRD R-4, test-list item 18).
//
// Aturan transisi (baru -> disiapkan -> selesai, satu langkah) dijaga di tiga
// tempat:
//   1. Database: trigger orders_cek_transisi_status (migration
//      20261219110000) menolak lompatan/mundur dari jalur mana pun.
//   2. Server: klien hanya mengirim id + status yang ia lihat (`dari`).
//      Status tujuan dihitung di sini, dan update difilter `status = dari`,
//      jadi ketukan ganda atau form basi tidak melompat dua langkah.
//   3. UI: tombol hanya menawarkan langkah berikutnya.
// RLS (item 5) menentukan siapa yang boleh update: hanya admin.

import type { SupabaseClient } from '@supabase/supabase-js'
import { STATUS_PESANAN, type StatusPesanan } from './pesanan-admin.ts'

const BERIKUTNYA: Record<StatusPesanan, StatusPesanan | null> = {
  baru: 'disiapkan',
  disiapkan: 'selesai',
  selesai: null,
}

/** Langkah berikutnya, atau null kalau sudah Selesai. */
export function statusBerikutnya(s: StatusPesanan): StatusPesanan | null {
  return BERIKUTNYA[s]
}

/** Label tombol per status saat ini (hanya status yang masih bisa maju). */
export const LABEL_TOMBOL: Record<'baru' | 'disiapkan', string> = {
  baru: 'Tandai Disiapkan',
  disiapkan: 'Tandai Selesai',
}

export const PESAN_STATUS = {
  tidakValid: 'Permintaan tidak valid. Muat ulang halaman.',
  sudahBerubah: 'Status pesanan ini sudah berubah sebelumnya. Kartu menampilkan status terbaru.',
  gagal: 'Gagal menyimpan status. Coba lagi.',
} as const

export type PermintaanStatus = { id: string; dari: StatusPesanan; ke: StatusPesanan }

const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

/**
 * Validasi isian form `id` + `dari`. Status tujuan tidak pernah diambil dari
 * klien. Mengembalikan null kalau bentuknya tidak sah.
 */
export function dariFormDataStatus(formData: unknown): PermintaanStatus | null {
  if (!(formData instanceof FormData)) return null
  const id = formData.get('id')
  const dari = formData.get('dari')
  if (typeof id !== 'string' || !POLA_UUID.test(id)) return null
  if (typeof dari !== 'string' || !(STATUS_PESANAN as readonly string[]).includes(dari)) return null
  const ke = statusBerikutnya(dari as StatusPesanan)
  if (ke === null) return null
  return { id: id.toLowerCase(), dari: dari as StatusPesanan, ke }
}

export type HasilUbahStatus =
  | { ok: true; id: string; status: StatusPesanan }
  | { ok: false; id: string | null; pesan: string }

type ErrorDb = { code?: string; message?: string } | null

/**
 * Hasil update PostgREST -> HasilUbahStatus.
 * - Tepat satu baris kembali dengan status tujuan: berhasil.
 * - 0 baris: status sudah berubah (tab/perangkat lain, ketukan ganda), atau
 *   pemanggil bukan admin sehingga RLS menyaring baris.
 * - P0001 transisi_status_tidak_valid: ditolak trigger; untuk pengguna sama
 *   artinya dengan "sudah berubah".
 */
export function tafsirHasilUpdate(
  p: PermintaanStatus,
  data: unknown,
  error: ErrorDb
): HasilUbahStatus {
  if (error) {
    if (error.code === 'P0001' && error.message === 'transisi_status_tidak_valid') {
      return { ok: false, id: p.id, pesan: PESAN_STATUS.sudahBerubah }
    }
    return { ok: false, id: p.id, pesan: PESAN_STATUS.gagal }
  }
  if (!Array.isArray(data) || data.length === 0) {
    return { ok: false, id: p.id, pesan: PESAN_STATUS.sudahBerubah }
  }
  const baris = data[0] as { status?: unknown }
  if (data.length !== 1 || baris?.status !== p.ke) {
    return { ok: false, id: p.id, pesan: PESAN_STATUS.gagal }
  }
  return { ok: true, id: p.id, status: p.ke }
}

/** Update satu langkah. Pemanggil wajib sudah memastikan ada sesi login. */
export async function ubahStatusPesanan(
  supabase: SupabaseClient,
  p: PermintaanStatus
): Promise<{ hasil: HasilUbahStatus; errorLog: string | null }> {
  const { data, error } = await supabase
    .from('orders')
    .update({ status: p.ke })
    .eq('id', p.id)
    .eq('status', p.dari)
    .select('id, status')
  const hasil = tafsirHasilUpdate(p, data, error)
  const errorLog = error ? `${error.code ?? '?'} ${error.message}` : null
  return { hasil, errorLog }
}
