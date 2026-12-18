'use server'

import { refresh } from 'next/cache'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import {
  PESAN_STATUS,
  dariFormDataStatus,
  ubahStatusPesanan,
  type HasilUbahStatus,
} from '@/lib/status-pesanan'

export async function logout() {
  const supabase = await createClient()
  // scope 'local': hanya sesi di perangkat ini yang keluar, supaya logout dari
  // HP tidak ikut mengeluarkan tablet di kasir.
  await supabase.auth.signOut({ scope: 'local' })
  redirect('/login')
}

export type StateStatus = HasilUbahStatus | undefined

// Ubah status satu langkah (PRD R-4, test-list item 18). Server Action adalah
// endpoint publik: argumen dari klien tidak dipercaya. Klien hanya mengirim
// id + status yang ia lihat; status tujuan dihitung di server. Transisi juga
// dijaga trigger di database, dan RLS membatasi update hanya untuk admin.
export async function ubahStatus(_prev: StateStatus, formData: FormData): Promise<StateStatus> {
  const supabase = await createClient()
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) redirect('/login')

  const permintaan = dariFormDataStatus(formData)
  if (!permintaan) return { ok: false, id: null, pesan: PESAN_STATUS.tidakValid }

  const { hasil, errorLog } = await ubahStatusPesanan(supabase, permintaan)
  if (errorLog) console.error('Gagal mengubah status pesanan:', permintaan, errorLog)

  // Berhasil, atau status ternyata sudah berubah di perangkat lain: render
  // ulang /admin supaya kartu menampilkan status yang ada di database.
  if (hasil.ok || hasil.pesan === PESAN_STATUS.sudahBerubah) refresh()
  return hasil
}
