import Link from 'next/link'
import type { DataKonfirmasi } from '@/lib/kirim-pesanan'
import { formatJamSlot, formatTanggal } from '@/lib/waktu'
import { formatRupiah } from '@/lib/rupiah'

// Isi konfirmasi pesanan (PRD P-8, alur 6.1 langkah 6, test-list item 15):
// nomor, jam ambil, rincian item, total, dan pengingat bayar di kasir.
// Dipakai halaman /pesanan/[token] dan tampilan sementara di pilih-menu.tsx
// selama pindah ke halaman itu. Semua angka dari database, bukan keranjang.
export function KonfirmasiPesanan({ pesanan: p }: { pesanan: DataKonfirmasi }) {
  const tanggal = p.tanggalAmbil ? formatTanggal(p.tanggalAmbil) : null
  return (
    <div
      role="status"
      data-terkirim
      className="flex flex-col gap-3 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-4 text-emerald-950 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-100"
    >
      <p className="text-lg font-semibold">Pesanan terkirim</p>
      <div className="flex flex-col gap-0.5">
        <span className="text-sm">Nomor pesanan</span>
        <span data-nomor-pesanan className="text-3xl font-bold tracking-tight tabular-nums">
          {p.nomorPesanan}
        </span>
      </div>
      <p className="text-sm">
        Ambil pukul <span data-jam-terkirim className="font-semibold">{formatJamSlot(p.jamSlot)}</span> WIB
        {tanggal && (
          <>
            , <span data-tanggal-terkirim>{tanggal}</span>
          </>
        )}
        .
      </p>
      <ul data-item-terkirim className="flex flex-col gap-1 text-sm">
        {p.items.map((i) => (
          <li key={i.nama} className="flex justify-between gap-3">
            <span className="min-w-0 break-words">
              {i.jumlah}× {i.nama}
            </span>
            <span className="shrink-0 whitespace-nowrap tabular-nums">{formatRupiah(i.jumlah * i.harga)}</span>
          </li>
        ))}
      </ul>
      <p className="flex justify-between gap-3 border-t border-emerald-300 pt-2 font-semibold dark:border-emerald-800">
        <span>Total dibayar di kasir</span>
        <span data-total-terkirim className="tabular-nums">
          {formatRupiah(p.totalHarga)}
        </span>
      </p>
      <p data-pengingat-bayar className="text-sm font-medium">
        Bayar di kasir saat mengambil pesanan.
      </p>
      <p className="text-xs">Sebutkan nomor pesanan di kasir. Simpan halaman ini supaya nomornya mudah dicari.</p>
    </div>
  )
}

export function LinkPesanLagi() {
  return (
    <Link href="/" className="self-start text-sm font-medium underline underline-offset-4">
      Pesan lagi
    </Link>
  )
}
