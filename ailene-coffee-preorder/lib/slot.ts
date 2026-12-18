// Status slot ambil hari ini untuk pelanggan (PRD P-3, P-4, P-5).
// Menggabungkan slotHariIni() (jam, sudah lewat) dengan jumlah pesanan per
// slot dari RPC slot_terisi_hari_ini. Murni kecuali ambilSlotTerisi(),
// supaya bisa di-unit-test dengan jam palsu.
//
// Tampilan ini hanya panduan. Kuota tetap dijaga create_order di database
// (item 4), dan slot lewat ditolak create_order lewat sekarang_wib() (item 13).

import type { SupabaseClient } from '@supabase/supabase-js'
import { slotHariIni } from './waktu.ts'

export type StatusSlot = 'tersedia' | 'penuh' | 'lewat'
export type SlotTampil = { jam: string; status: StatusSlot; sisa: number }
export type SlotTerisi = { tanggal: string; kuota: number; terisi: Record<string, number> }

/**
 * Status tiap slot hari ini. Prioritas: lewat > penuh > tersedia, jadi slot
 * yang sudah lewat tetap berlabel "Sudah lewat" walaupun penuh.
 */
export function statusSlotHariIni(
  terisi: Readonly<Record<string, number>>,
  kuota: number,
  now: Date = new Date()
): SlotTampil[] {
  return slotHariIni(now).map(({ jam, lewat }) => {
    const sisa = Math.max(0, kuota - (terisi[jam] ?? 0))
    const status: StatusSlot = lewat ? 'lewat' : sisa === 0 ? 'penuh' : 'tersedia'
    return { jam, status, sisa }
  })
}

/** True kalau tidak ada satu pun slot yang bisa dipilih: pre-order hari ini tutup. */
export function preorderTutup(slots: readonly SlotTampil[]): boolean {
  return !slots.some((s) => s.status === 'tersedia')
}

/**
 * Pilihan yang masih berlaku. Dipakai setelah data slot diperbarui: kalau
 * slot terpilih jadi penuh atau lewat, pilihan dibuang (null).
 */
export function pilihanBerlaku(slots: readonly SlotTampil[], terpilih: string | null): string | null {
  if (terpilih === null) return null
  return slots.some((s) => s.jam === terpilih && s.status === 'tersedia') ? terpilih : null
}

function bentukValid(x: unknown): x is SlotTerisi {
  if (typeof x !== 'object' || x === null) return false
  const o = x as Record<string, unknown>
  if (typeof o.tanggal !== 'string' || !Number.isInteger(o.kuota) || (o.kuota as number) < 1) return false
  if (typeof o.terisi !== 'object' || o.terisi === null || Array.isArray(o.terisi)) return false
  return Object.values(o.terisi).every((n) => Number.isInteger(n) && (n as number) >= 0)
}

/** Jumlah pesanan per slot hari ini (WIB, dihitung di database). */
export async function ambilSlotTerisi(
  supabase: SupabaseClient
): Promise<{ data: SlotTerisi; error: null } | { data: null; error: string }> {
  const { data, error } = await supabase.rpc('slot_terisi_hari_ini')
  if (error) return { data: null, error: error.message }
  if (!bentukValid(data)) return { data: null, error: 'Bentuk hasil slot_terisi_hari_ini tidak dikenali.' }
  return { data, error: null }
}

/**
 * Tandai slot yang baru saja ditolak create_order (slot_penuh/slot_lewat,
 * PRD P-7) supaya langsung nonaktif sebelum data baru dari server tiba.
 * Hanya slot `tersedia` yang diubah: slot yang sudah lewat tetap "Sudah lewat"
 * (prioritas sama dengan statusSlotHariIni). Tidak memutasi input.
 */
export function tandaiDitolak(
  slots: readonly SlotTampil[],
  jam: string,
  status: Exclude<StatusSlot, 'tersedia'>
): SlotTampil[] {
  return slots.map((s) => (s.jam === jam && s.status === 'tersedia' ? { jam: s.jam, status, sisa: 0 } : s))
}
