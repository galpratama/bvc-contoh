import { createClient } from '@/lib/supabase/server'
import { ambilMenuTersedia } from '@/lib/menu'
import { ambilSlotTerisi, preorderTutup, statusSlotHariIni } from '@/lib/slot'
import { PilihMenu } from './pilih-menu'

export default async function Home() {
  const supabase = await createClient()
  const [{ menu, error }, slotDb] = await Promise.all([ambilMenuTersedia(supabase), ambilSlotTerisi(supabase)])
  if (menu === null) console.error('Gagal memuat menu:', error)
  if (slotDb.data === null) console.error('Gagal memuat slot:', slotDb.error)

  // Status dihitung per request (halaman dinamis), dengan jam WIB server.
  // Kalau jumlah pesanan gagal dimuat, slot = null: jangan anggap slot kosong.
  const slots = slotDb.data ? statusSlotHariIni(slotDb.data.terisi, slotDb.data.kuota) : null
  const tutup = slots !== null && preorderTutup(slots)

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Ailene Coffee</h1>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Pesan sekarang, ambil pagi ini tanpa antre. Bayar di kasir saat ambil.
        </p>
      </header>

      {tutup ? (
        <p
          role="status"
          data-tutup
          className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
        >
          Pre-order hari ini sudah tutup. Silakan pesan lagi besok.
        </p>
      ) : slots === null ? (
        <p role="alert" className="text-sm text-red-700 dark:text-red-400">
          Jam ambil belum bisa dimuat. Coba muat ulang halaman.
        </p>
      ) : null}

      <section aria-labelledby="judul-menu" className="flex flex-1 flex-col gap-3">
        <h2 id="judul-menu" className="text-lg font-semibold">
          Menu
        </h2>

        {menu === null ? (
          <p role="alert" className="text-sm text-red-700 dark:text-red-400">
            Menu belum bisa dimuat. Coba muat ulang halaman.
          </p>
        ) : menu.length === 0 ? (
          <p className="text-sm text-zinc-600 dark:text-zinc-400">Menu belum tersedia.</p>
        ) : (
          <PilihMenu menu={menu} slots={slots} />
        )}
      </section>
    </main>
  )
}
