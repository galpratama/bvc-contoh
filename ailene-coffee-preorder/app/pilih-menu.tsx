'use client'

import { useCallback, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import type { MenuItem } from '@/lib/menu'
import { pilihanBerlaku, preorderTutup, tandaiDitolak, type SlotTampil } from '@/lib/slot'
import { formatJamSlot } from '@/lib/waktu'
import { PilihSlot } from './pilih-slot'
import { FormPelanggan } from './form-pelanggan'
import type { DataPelanggan } from '@/lib/pelanggan'
import { gagal, type HasilKirim } from '@/lib/kirim-pesanan'
import { kirimPesanan } from './actions'
import { formatRupiah } from '@/lib/rupiah'
import Link from 'next/link'
import { KonfirmasiPesanan } from './konfirmasi-pesanan'
import {
  MAKS_PER_ITEM,
  bisaLanjut,
  jumlahDari,
  jumlahItem,
  kurang,
  tambah,
  totalHarga,
  type Keranjang,
} from '@/lib/keranjang'

const tombolBulat =
  'flex h-11 w-11 items-center justify-center rounded-full border border-zinc-300 text-xl leading-none disabled:opacity-40 dark:border-zinc-700'

// Langkah 1: pilih item dan jumlah (PRD P-2). Langkah 2: pilih jam ambil
// (P-3, P-4, P-5). Langkah 3: nama dan WhatsApp (P-6). Langkah 4: ringkasan
// dan Kirim (6.1 langkah 5, item 13). Setelah terkirim, pindah ke halaman
// konfirmasi /pesanan/<token> (item 15) yang aman di-reload. Total hanya
// untuk tampilan: harga final dihitung ulang oleh create_order di database, dan total dari database yang
// ditampilkan setelah terkirim. Kalau Kirim ditolak karena slot keburu
// penuh/lewat (P-7, item 14), alur kembali ke langkah 2 tanpa menghapus
// keranjang, nama, dan nomor.
// slots = null berarti jumlah pesanan per slot gagal dimuat: tidak bisa lanjut.
export function PilihMenu({ menu, slots }: { menu: MenuItem[]; slots: SlotTampil[] | null }) {
  const router = useRouter()
  const [memuat, startTransition] = useTransition()
  const [keranjang, setKeranjang] = useState<Keranjang>({})
  const [langkah, setLangkah] = useState<'menu' | 'slot' | 'data' | 'ringkasan'>('menu')
  const [jamDipilih, setJamDipilih] = useState<string | null>(null)
  const [pelanggan, setPelanggan] = useState<DataPelanggan | null>(null)
  // Kunci idempotensi create_order: dibuat baru setiap masuk ringkasan, jadi
  // ketukan ganda/retry dengan isi yang sama hanya membuat 1 pesanan.
  const [kunci, setKunci] = useState<string | null>(null)
  const [hasilKirim, setHasilKirim] = useState<HasilKirim | null>(null)
  const [mengirim, startKirim] = useTransition()
  // Penjaga sinkron: state `mengirim` baru terlihat setelah render, jadi dua
  // ketukan dalam satu frame bisa sama-sama lolos tanpa ref ini.
  const sedangKirim = useRef(false)
  // Slot yang baru ditolak create_order (slot_penuh/slot_lewat, PRD P-7).
  // Ditandai nonaktif hanya selama `slots` masih data lama (`dasar`). Begitu
  // router.refresh() membawa data baru dari server, data server yang dipakai.
  const [slotDitolak, setSlotDitolak] = useState<{
    dasar: SlotTampil[] | null
    jam: string
    status: 'penuh' | 'lewat'
  } | null>(null)
  // Pesan di langkah slot setelah ditolak. Hilang saat memilih slot lain.
  const [pesanSlot, setPesanSlot] = useState<string | null>(null)
  const slotsTampil =
    slots !== null && slotDitolak !== null && slotDitolak.dasar === slots
      ? tandaiDitolak(slots, slotDitolak.jam, slotDitolak.status)
      : slots
  const total = totalHarga(keranjang, menu)
  const banyak = jumlahItem(keranjang)
  const tutup = slotsTampil === null || preorderTutup(slotsTampil)
  const siap = bisaLanjut(keranjang) && !tutup
  // Slot yang keburu penuh/lewat setelah data diperbarui otomatis batal dipilih.
  const jamSlot = slotsTampil ? pilihanBerlaku(slotsTampil, jamDipilih) : null

  function keLangkahSlot() {
    setLangkah('slot')
    // Ambil ulang jumlah pesanan dan status lewat dari server. State client
    // (keranjang, pilihan) tidak hilang (router.refresh di Next 16).
    startTransition(() => router.refresh())
  }

  const keRingkasan = useCallback(() => {
    // Kunci baru setiap masuk ringkasan: isi (data/jam/pesanan) bisa berubah.
    setKunci(crypto.randomUUID())
    setHasilKirim(null)
    setLangkah('ringkasan')
  }, [])

  const dataValid = useCallback(
    (data: DataPelanggan) => {
      setPelanggan(data)
      keRingkasan()
    },
    [keRingkasan]
  )

  // Nama dan nomor yang sudah valid tidak perlu diketik ulang setelah ganti
  // jam (termasuk setelah slot ditolak karena penuh).
  function lanjutDariSlot() {
    setPesanSlot(null)
    if (pelanggan !== null) keRingkasan()
    else setLangkah('data')
  }

  function pilihSlot(jam: string) {
    setJamDipilih(jam)
    setPesanSlot(null)
  }

  // PRD P-7: slot keburu penuh/lewat saat form diisi. Kembali ke langkah slot
  // dengan pesan jelas, slot itu nonaktif, dan daftar slot diambil ulang.
  // Keranjang dan data pelanggan tidak disentuh.
  function slotDitolakServer(jam: string, kode: 'slot_penuh' | 'slot_lewat') {
    const status = kode === 'slot_penuh' ? 'penuh' : 'lewat'
    setSlotDitolak({ dasar: slots, jam, status })
    setJamDipilih(null)
    setHasilKirim(null)
    setPesanSlot(
      `Jam ambil ${formatJamSlot(jam)} ${status === 'penuh' ? 'baru saja penuh' : 'sudah lewat'}. Pilih jam ambil lain.`
    )
    setLangkah('slot')
    startTransition(() => router.refresh())
  }

  // Item 16: nomor ini sudah punya pesanan aktif di jam itu. Slot tidak
  // ditandai penuh (masih bisa dipakai pelanggan lain), cukup batalkan pilihan
  // dan minta jam lain. Keranjang dan data pelanggan tidak disentuh.
  function nomorSudahPesanDiSlot(jam: string) {
    setJamDipilih(null)
    setHasilKirim(null)
    setPesanSlot(`Nomor WhatsApp ini sudah punya pesanan untuk jam ambil ${formatJamSlot(jam)}. Pilih jam ambil lain.`)
    setLangkah('slot')
  }

  function kirim() {
    if (sedangKirim.current || kunci === null || pelanggan === null || jamSlot === null) return
    sedangKirim.current = true
    const input = { nama: pelanggan.nama, whatsapp: pelanggan.nomorWhatsapp, jamSlot, keranjang, kunci }
    startKirim(async () => {
      try {
        const hasil = await kirimPesanan(input)
        if (!hasil.ok && (hasil.kode === 'slot_penuh' || hasil.kode === 'slot_lewat')) {
          slotDitolakServer(input.jamSlot, hasil.kode)
        } else if (!hasil.ok && hasil.kode === 'nomor_sudah_pesan') {
          nomorSudahPesanDiSlot(input.jamSlot)
        } else {
          setHasilKirim(hasil)
          // Halaman konfirmasi (item 15): token acak dari database, bukan id.
          if (hasil.ok) router.push(`/pesanan/${hasil.pesanan.token}`)
        }
      } catch (e) {
        // Jaringan putus atau action tidak dikenali (deploy baru). Kunci tetap
        // sama, jadi kirim ulang tidak membuat pesanan ganda.
        console.error(e)
        setHasilKirim(gagal('gagal'))
      } finally {
        sedangKirim.current = false
      }
    })
  }

  const daftarItem = (
    <ul data-ringkasan className="flex flex-col gap-1 text-sm">
      {menu
        .filter((item) => jumlahDari(keranjang, item.id) > 0)
        .map((item) => (
          <li key={item.id} className="flex justify-between gap-3">
            <span className="min-w-0 break-words">
              {jumlahDari(keranjang, item.id)}× {item.nama}
            </span>
            <span className="shrink-0 whitespace-nowrap tabular-nums">
              {formatRupiah(jumlahDari(keranjang, item.id) * item.harga)}
            </span>
          </li>
        ))}
    </ul>
  )
  const tombolTeks = 'self-start text-sm font-medium underline underline-offset-4 disabled:opacity-40'

  if (hasilKirim?.ok) {
    // Tampil selama pindah ke halaman konfirmasi, atau kalau navigasi gagal.
    return (
      <>
        <KonfirmasiPesanan pesanan={hasilKirim.pesanan} />
        <Link
          href={`/pesanan/${hasilKirim.pesanan.token}`}
          data-link-konfirmasi
          className="self-start text-sm font-medium underline underline-offset-4"
        >
          Buka halaman konfirmasi
        </Link>
      </>
    )
  }

  // Slot yang keburu penuh/lewat (jamSlot null) mengembalikan ke langkah slot.
  if ((langkah === 'data' || langkah === 'ringkasan') && slotsTampil !== null && jamSlot !== null) {
    const ringkasanAtas = (
      <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 px-4 py-3 dark:border-zinc-800">
        {daftarItem}
        <div className="flex justify-between gap-3 border-t border-zinc-200 pt-2 text-sm font-semibold dark:border-zinc-800">
          <span data-jam-terpilih>Ambil pukul {formatJamSlot(jamSlot)}</span>
          <span data-total className="tabular-nums">
            {formatRupiah(total)}
          </span>
        </div>
        <button type="button" onClick={() => setLangkah('slot')} disabled={mengirim} className={tombolTeks}>
          Ubah jam ambil
        </button>
      </div>
    )

    if (langkah === 'data' || pelanggan === null) {
      return (
        <>
          {ringkasanAtas}
          <FormPelanggan awal={pelanggan} onValid={dataValid} />
        </>
      )
    }

    return (
      <>
        {ringkasanAtas}
        <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 px-4 py-3 text-sm dark:border-zinc-800">
          <dl data-pelanggan className="flex flex-col gap-1">
            <div className="flex justify-between gap-3">
              <dt className="text-zinc-600 dark:text-zinc-400">Nama</dt>
              <dd data-nama className="min-w-0 break-words text-right font-medium">
                {pelanggan.nama}
              </dd>
            </div>
            <div className="flex justify-between gap-3">
              <dt className="text-zinc-600 dark:text-zinc-400">WhatsApp</dt>
              <dd data-whatsapp className="font-medium tabular-nums">
                +{pelanggan.nomorWhatsapp}
              </dd>
            </div>
          </dl>
          <button type="button" onClick={() => setLangkah('data')} disabled={mengirim} className={tombolTeks}>
            Ubah data
          </button>
        </div>
        <div className="sticky bottom-0 -mx-4 mt-auto border-t border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
          {hasilKirim && !hasilKirim.ok && (
            <p role="alert" data-error-kirim={hasilKirim.kode} className="mb-2 text-sm text-red-700 dark:text-red-400">
              {hasilKirim.pesan}
            </p>
          )}
          <button
            type="button"
            data-kirim
            onClick={kirim}
            disabled={mengirim}
            aria-busy={mengirim}
            className="h-11 w-full rounded-lg bg-zinc-900 px-6 font-medium text-white disabled:cursor-not-allowed disabled:opacity-60 dark:bg-zinc-100 dark:text-zinc-900"
          >
            {mengirim ? 'Mengirim…' : 'Kirim pesanan'}
          </button>
        </div>
      </>
    )
  }

  if (langkah !== 'menu' && slotsTampil !== null) {
    return (
      <>
        <div className="flex flex-col gap-2 rounded-xl border border-zinc-200 px-4 py-3 dark:border-zinc-800">
          {daftarItem}
          <button type="button" onClick={() => setLangkah('menu')} className={tombolTeks}>
            Ubah pesanan
          </button>
        </div>

        {pesanSlot && (
          <p
            role="alert"
            data-error-slot
            className="rounded-lg border border-amber-300 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-900 dark:border-amber-700 dark:bg-amber-950 dark:text-amber-200"
          >
            {pesanSlot}
          </p>
        )}
        {preorderTutup(slotsTampil) ? (
          <p role="status" className="text-sm font-medium">
            Pre-order hari ini sudah tutup.
          </p>
        ) : (
          <PilihSlot slots={slotsTampil} terpilih={jamSlot} onPilih={pilihSlot} />
        )}
        {memuat && (
          <p aria-live="polite" className="text-xs text-zinc-500">
            Memperbarui jam ambil…
          </p>
        )}

        <div className="sticky bottom-0 -mx-4 mt-auto border-t border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
          <div className="flex items-center justify-between gap-3">
            <div className="flex min-w-0 flex-col">
              <span data-jam-terpilih className="text-sm text-zinc-600 dark:text-zinc-400">
                {jamSlot ? `Ambil pukul ${formatJamSlot(jamSlot)}` : 'Pilih jam ambil'}
              </span>
              <span data-total className="whitespace-nowrap text-lg font-semibold tabular-nums">
                {formatRupiah(total)}
              </span>
            </div>
            <button
              type="button"
              data-lanjut-slot
              onClick={lanjutDariSlot}
              disabled={jamSlot === null}
              className="h-11 shrink-0 rounded-lg bg-zinc-900 px-6 font-medium text-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900"
            >
              Lanjut
            </button>
          </div>
        </div>
      </>
    )
  }

  return (
    <>
      <ul className="divide-y divide-zinc-200 rounded-xl border border-zinc-200 dark:divide-zinc-800 dark:border-zinc-800">
        {menu.map((item) => {
          const jumlah = jumlahDari(keranjang, item.id)
          return (
            <li
              key={item.id}
              data-menu-id={item.id}
              data-jumlah={jumlah}
              className="flex items-center justify-between gap-3 px-4 py-3"
            >
              <div className="flex min-w-0 flex-col">
                <span className="min-w-0 break-words font-medium">{item.nama}</span>
                <span className="shrink-0 whitespace-nowrap tabular-nums text-zinc-700 dark:text-zinc-300">
                  {formatRupiah(item.harga)}
                </span>
              </div>

              {jumlah === 0 ? (
                <button
                  type="button"
                  onClick={() => setKeranjang((k) => tambah(k, item.id))}
                  disabled={tutup}
                  aria-label={`Tambah ${item.nama}`}
                  className="h-11 shrink-0 rounded-full border border-zinc-300 px-4 text-sm font-medium disabled:cursor-not-allowed disabled:opacity-40 dark:border-zinc-700"
                >
                  Tambah
                </button>
              ) : (
                <div className="flex shrink-0 items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setKeranjang((k) => kurang(k, item.id))}
                    aria-label={jumlah === 1 ? `Hapus ${item.nama}` : `Kurangi ${item.nama}`}
                    className={tombolBulat}
                  >
                    −
                  </button>
                  <output aria-live="polite" aria-label={`Jumlah ${item.nama}`} className="w-6 text-center tabular-nums">
                    {jumlah}
                  </output>
                  <button
                    type="button"
                    onClick={() => setKeranjang((k) => tambah(k, item.id))}
                    disabled={jumlah >= MAKS_PER_ITEM}
                    aria-label={`Tambah ${item.nama}`}
                    className={tombolBulat}
                  >
                    +
                  </button>
                </div>
              )}
            </li>
          )
        })}
      </ul>

      <div className="sticky bottom-0 -mx-4 mt-auto border-t border-zinc-200 bg-white/95 px-4 py-3 backdrop-blur dark:border-zinc-800 dark:bg-zinc-950/95">
        <div className="flex items-center justify-between gap-3">
          <div className="flex min-w-0 flex-col">
            <span className="text-sm text-zinc-600 dark:text-zinc-400">
              {slotsTampil === null
                ? 'Jam ambil belum bisa dimuat'
                : tutup
                  ? 'Pre-order hari ini sudah tutup'
                  : banyak === 0
                    ? 'Belum ada item'
                    : `${banyak} item`}
            </span>
            <span data-total className="whitespace-nowrap text-lg font-semibold tabular-nums">
              {formatRupiah(total)}
            </span>
          </div>
          <button
            type="button"
            data-lanjut
            onClick={keLangkahSlot}
            disabled={!siap}
            className="h-11 shrink-0 rounded-lg bg-zinc-900 px-6 font-medium text-white disabled:cursor-not-allowed disabled:opacity-40 dark:bg-zinc-100 dark:text-zinc-900"
          >
            Lanjut
          </button>
        </div>
      </div>
    </>
  )
}
