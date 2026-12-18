'use client'

import { useActionState } from 'react'
import type { StatusPesanan } from '@/lib/pesanan-admin'
import { LABEL_TOMBOL } from '@/lib/status-pesanan'
import { ubahStatus } from './actions'

// Satu ketukan = satu langkah status (PRD R-4, test-list item 18).
// Form biasa: tetap jalan sebelum JS ter-hydrate (progressive enhancement).
// Tombol nonaktif selama menyimpan supaya ketukan ganda tidak terkirim dua
// kali; kalau tetap terkirim (mis. dari dua perangkat), server memfilter
// `status = dari` dan trigger database menolak lompatan.

const WARNA_TOMBOL: Record<'baru' | 'disiapkan', string> = {
  baru: 'bg-sky-600 text-white hover:bg-sky-700 dark:bg-sky-500 dark:text-zinc-950 dark:hover:bg-sky-400',
  disiapkan: 'bg-zinc-900 text-white hover:bg-zinc-700 dark:bg-zinc-100 dark:text-zinc-900 dark:hover:bg-zinc-300',
}

export function TombolStatus({ id, status }: { id: string; status: StatusPesanan }) {
  const [state, formAction, pending] = useActionState(ubahStatus, undefined)
  const gagal = state && !state.ok ? state.pesan : null

  if (status === 'selesai') {
    return gagal ? <PesanGagal pesan={gagal} /> : null
  }

  return (
    <form action={formAction} data-form-status className="flex flex-col gap-2">
      <input type="hidden" name="id" value={id} />
      <input type="hidden" name="dari" value={status} />
      <button
        type="submit"
        disabled={pending}
        data-tombol-status={status}
        className={`min-h-12 w-full rounded-lg px-4 py-3 text-base font-semibold transition-colors disabled:opacity-60 ${WARNA_TOMBOL[status]}`}
      >
        {pending ? 'Menyimpan…' : LABEL_TOMBOL[status]}
      </button>
      {gagal && <PesanGagal pesan={gagal} />}
    </form>
  )
}

function PesanGagal({ pesan }: { pesan: string }) {
  return (
    <p
      role="alert"
      data-status-error
      className="rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700 dark:bg-red-950 dark:text-red-300"
    >
      {pesan}
    </p>
  )
}
