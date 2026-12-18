import type { Metadata } from 'next'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { ambilPesananHariIni } from '@/lib/pesanan-admin'
import { formatTanggal, tanggalHariIniWIB } from '@/lib/waktu'
import { logout } from './actions'
import { DaftarPesanan } from './daftar-pesanan'
import { PembaruanOtomatis } from './pembaruan-otomatis'

export const metadata: Metadata = {
  title: 'Pesanan — Ailene Coffee',
  robots: { index: false },
}

function TombolKeluar() {
  return (
    <form action={logout}>
      <button
        type="submit"
        className="rounded-lg border border-zinc-300 px-3 py-2 text-sm font-medium dark:border-zinc-700"
      >
        Keluar
      </button>
    </form>
  )
}

export default async function AdminPage() {
  const supabase = await createClient()
  // Lapisan kedua setelah proxy: halaman tetap terlindungi walaupun proxy mati.
  const { data } = await supabase.auth.getClaims()
  if (!data?.claims) redirect('/login')

  const email = typeof data.claims.email === 'string' ? data.claims.email : ''
  const { data: admin } = await supabase.rpc('is_admin')

  if (admin !== true) {
    return (
      <main className="mx-auto flex w-full max-w-sm flex-1 flex-col justify-center gap-4 px-4 py-12">
        <p role="alert">Akun ini tidak punya akses ke halaman pesanan.</p>
        <TombolKeluar />
      </main>
    )
  }

  // Tanggal hari ini dalam WIB, bukan zona waktu server (Workers = UTC).
  const tanggal = tanggalHariIniWIB()
  const hasil = await ambilPesananHariIni(supabase, tanggal)
  if (hasil.error) console.error('Gagal memuat pesanan hari ini:', hasil.error)

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col gap-6 px-4 py-6">
      <header className="flex items-center justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-xl font-semibold tracking-tight">Pesanan hari ini</h1>
          <p data-tanggal className="text-sm text-zinc-600 dark:text-zinc-400">{formatTanggal(tanggal)}</p>
          <PembaruanOtomatis tanggal={tanggal} />
          <p className="truncate text-sm text-zinc-600 dark:text-zinc-400">{email}</p>
        </div>
        <TombolKeluar />
      </header>
      <DaftarPesanan pesanan={hasil.pesanan} />
    </main>
  )
}
