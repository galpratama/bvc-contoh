'use client'

import { useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { createClient } from '@/lib/supabase/client'
import {
  JEDA_DEBOUNCE_MS,
  LABEL_KONEKSI,
  buatPenunda,
  dariStatusChannel,
  filterTanggal,
  jedaPolling,
  perluRefreshSaatKoneksi,
  type StatusKoneksi,
} from '@/lib/pembaruan-otomatis'

// Pesanan baru muncul tanpa reload (PRD R-5, test-list item 19).
//
// Berlangganan Postgres Changes (INSERT/UPDATE) di orders untuk tanggal ambil
// hari ini. Isi event tidak dipakai: setiap event hanya memicu
// router.refresh(), sehingga Server Component /admin memuat ulang daftar dari
// database (urutan, validasi, dan pengelompokan slot tetap di server).
// RLS membuat hanya admin yang menerima event (migration 20261219120000).
//
// Menyusul pesanan yang terlewat:
//   - setiap kali channel (kembali) SUBSCRIBED, termasuk yang pertama;
//   - saat tab terlihat lagi (layar HP/tablet dibuka), online lagi, atau
//     halaman dipulihkan dari bfcache;
//   - polling cadangan selama Realtime tidak tersambung.
// Setelah tengah malam WIB, refresh membawa `tanggal` baru dan effect
// berlangganan ulang dengan filter tanggal itu.

export function PembaruanOtomatis({ tanggal }: { tanggal: string }) {
  const router = useRouter()
  const [koneksi, setKoneksi] = useState<StatusKoneksi>('menyambung')

  useEffect(() => {
    const filter = filterTanggal(tanggal)
    if (!filter) return

    const supabase = createClient()
    const penunda = buatPenunda(() => router.refresh(), JEDA_DEBOUNCE_MS)
    let sekarang: StatusKoneksi = 'menyambung'
    let polling: ReturnType<typeof setInterval> | null = null

    const aturPolling = (k: StatusKoneksi) => {
      if (polling) clearInterval(polling)
      polling = null
      const jeda = jedaPolling(k)
      if (jeda !== null) polling = setInterval(() => penunda.segera(), jeda)
    }
    aturPolling(sekarang)

    const channel = supabase
      .channel(`admin-orders-${tanggal}`)
      .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders', filter }, () => penunda.jalankan())
      .on('postgres_changes', { event: 'UPDATE', schema: 'public', table: 'orders', filter }, () => penunda.jalankan())
      .subscribe((status, err) => {
        const baru = dariStatusChannel(status)
        if (baru === 'terputus') console.warn('Realtime pesanan terputus:', status, err?.message ?? '')
        if (perluRefreshSaatKoneksi(sekarang, baru)) penunda.segera()
        if (baru !== sekarang) aturPolling(baru)
        sekarang = baru
        setKoneksi(baru)
      })

    const saatTerlihat = () => {
      if (document.visibilityState === 'visible') penunda.segera()
    }
    const saatOnline = () => penunda.segera()
    const saatPageshow = (e: PageTransitionEvent) => {
      if (e.persisted) penunda.segera()
    }
    document.addEventListener('visibilitychange', saatTerlihat)
    window.addEventListener('online', saatOnline)
    window.addEventListener('pageshow', saatPageshow)

    return () => {
      document.removeEventListener('visibilitychange', saatTerlihat)
      window.removeEventListener('online', saatOnline)
      window.removeEventListener('pageshow', saatPageshow)
      if (polling) clearInterval(polling)
      penunda.batal()
      supabase.removeChannel(channel)
    }
  }, [tanggal, router])

  const tersambung = koneksi === 'tersambung'
  return (
    <span
      data-realtime={koneksi}
      data-pembaruan-tanggal={tanggal}
      role="status"
      className="inline-flex items-center gap-1.5 text-xs text-zinc-600 dark:text-zinc-400"
    >
      <span
        aria-hidden="true"
        className={`size-2 rounded-full ${tersambung ? 'bg-emerald-500' : 'bg-zinc-400 motion-safe:animate-pulse'}`}
      />
      {LABEL_KONEKSI[koneksi]}
    </span>
  )
}
