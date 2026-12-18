'use client'

import { useActionState, useState, type FormEvent } from 'react'
import { cekDataPelanggan, type StatePelanggan } from './actions'
import { MAKS_NAMA, validasiPelanggan, type DataPelanggan, type ErrorPelanggan } from '@/lib/pelanggan'

const kelasInput =
  'rounded-lg border border-zinc-300 px-3 py-2.5 text-base font-normal aria-[invalid=true]:border-red-600 dark:border-zinc-700 dark:bg-zinc-900 dark:aria-[invalid=true]:border-red-500'

// Nama dan nomor WhatsApp (PRD P-6). Validasi klien dulu (tanpa round-trip,
// pesan selalu Bahasa Indonesia karena noValidate), lalu Server Action
// memvalidasi ulang dan mengembalikan nomor yang sudah dinormalisasi (628...).
export function FormPelanggan({
  awal,
  onValid,
}: {
  awal: DataPelanggan | null
  onValid: (data: DataPelanggan) => void
}) {
  const [state, formAction, pending] = useActionState<StatePelanggan, FormData>(async (prev, fd) => {
    const hasil = await cekDataPelanggan(prev, fd)
    if (hasil?.ok) onValid(hasil.data)
    return hasil
  }, undefined)
  const [errorKlien, setErrorKlien] = useState<ErrorPelanggan | null>(null)

  // Error klien menggantikan error server lama sampai submit berikutnya.
  const errors: ErrorPelanggan = errorKlien ?? (state && !state.ok ? state.errors : {})
  const nilai = state && !state.ok ? state.nilai : { nama: awal?.nama ?? '', whatsapp: awal?.nomorWhatsapp ?? '' }

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    const fd = new FormData(e.currentTarget)
    const hasil = validasiPelanggan({ nama: fd.get('nama'), whatsapp: fd.get('whatsapp') })
    if (!hasil.ok) {
      e.preventDefault()
      setErrorKlien(hasil.errors)
      const pertama = hasil.errors.nama ? 'nama' : 'whatsapp'
      e.currentTarget.querySelector<HTMLInputElement>(`[name="${pertama}"]`)?.focus()
      return
    }
    setErrorKlien(null)
  }

  return (
    <form
      action={formAction}
      onSubmit={onSubmit}
      noValidate
      data-form-pelanggan
      // key: nilai dari server dipasang ulang sebagai defaultValue.
      key={state && !state.ok ? JSON.stringify(state.nilai) : 'awal'}
      className="flex flex-col gap-4"
    >
      <h2 className="text-lg font-semibold">Data pemesan</h2>
      <label className="flex flex-col gap-1 text-sm font-medium">
        Nama
        <input
          name="nama"
          type="text"
          autoComplete="name"
          required
          maxLength={MAKS_NAMA}
          defaultValue={nilai.nama}
          aria-invalid={errors.nama ? true : undefined}
          aria-describedby={errors.nama ? 'error-nama' : undefined}
          className={kelasInput}
        />
      </label>
      {errors.nama && (
        <p id="error-nama" data-error="nama" className="-mt-2 text-sm text-red-700 dark:text-red-400">
          {errors.nama}
        </p>
      )}
      <label className="flex flex-col gap-1 text-sm font-medium">
        Nomor WhatsApp
        <input
          name="whatsapp"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          required
          placeholder="081234567890"
          defaultValue={nilai.whatsapp}
          aria-invalid={errors.whatsapp ? true : undefined}
          aria-describedby={errors.whatsapp ? 'error-whatsapp' : 'bantuan-whatsapp'}
          className={kelasInput}
        />
      </label>
      {errors.whatsapp ? (
        <p id="error-whatsapp" data-error="whatsapp" className="-mt-2 text-sm text-red-700 dark:text-red-400">
          {errors.whatsapp}
        </p>
      ) : (
        <p id="bantuan-whatsapp" className="-mt-2 text-xs text-zinc-500">
          Dipakai untuk menghubungi kamu kalau ada item yang habis.
        </p>
      )}
      <button
        type="submit"
        data-lanjut-data
        disabled={pending}
        className="h-11 rounded-lg bg-zinc-900 px-6 font-medium text-white disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
      >
        {pending ? 'Memeriksa…' : 'Lanjut'}
      </button>
    </form>
  )
}
