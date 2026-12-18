'use client'

import type { SlotTampil } from '@/lib/slot'
import { formatJamSlot } from '@/lib/waktu'

const KETERANGAN: Record<SlotTampil['status'], (s: SlotTampil) => string> = {
  tersedia: (s) => `Sisa ${s.sisa}`,
  penuh: () => 'Penuh',
  lewat: () => 'Sudah lewat',
}

// Pilih tepat satu jam ambil (PRD P-3). Radio native menjamin hanya satu
// pilihan. Slot penuh (P-4) atau sudah lewat (P-5) nonaktif dan berlabel.
export function PilihSlot({
  slots,
  terpilih,
  onPilih,
}: {
  slots: readonly SlotTampil[]
  terpilih: string | null
  onPilih: (jam: string) => void
}) {
  return (
    <fieldset className="flex flex-col gap-3">
      <legend className="mb-3 text-lg font-semibold">Jam ambil hari ini</legend>
      <div className="grid grid-cols-4 gap-2">
        {slots.map((s) => {
          const bisa = s.status === 'tersedia'
          const dipilih = bisa && terpilih === s.jam
          return (
            <label
              key={s.jam}
              data-slot={s.jam}
              data-status={s.status}
              className={[
                'flex min-h-14 flex-col items-center justify-center rounded-lg border px-1 py-2 text-center',
                bisa ? 'cursor-pointer' : 'cursor-not-allowed opacity-50',
                dipilih
                  ? 'border-zinc-900 bg-zinc-900 text-white dark:border-zinc-100 dark:bg-zinc-100 dark:text-zinc-900'
                  : 'border-zinc-300 dark:border-zinc-700',
                'has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2',
              ].join(' ')}
            >
              <input
                type="radio"
                name="jam_slot"
                value={s.jam}
                checked={dipilih}
                disabled={!bisa}
                onChange={() => onPilih(s.jam)}
                className="sr-only"
              />
              <span className="font-medium tabular-nums">{formatJamSlot(s.jam)}</span>
              <span className={`text-xs ${s.status === 'penuh' ? 'font-semibold' : ''}`}>{KETERANGAN[s.status](s)}</span>
            </label>
          )
        })}
      </div>
    </fieldset>
  )
}
