import {
  LABEL_STATUS,
  STATUS_PESANAN,
  formatNomorWa,
  hitungPerStatus,
  kelompokkanPerSlot,
  linkWa,
  type PesananAdmin,
  type StatusPesanan,
} from '@/lib/pesanan-admin'
import { formatJamSlot, formatJamWIB } from '@/lib/waktu'
import { formatRupiah } from '@/lib/rupiah'
import { TombolStatus } from './tombol-status'

// Daftar pesanan hari ini untuk Rina (PRD R-2, R-3, test-list item 17).
// Server Component. Tombol ubah status (item 18) ada di tombol-status.tsx
// (Client Component). Pembaruan otomatis (item 19) ada di
// pembaruan-otomatis.tsx: komponen itu memanggil router.refresh() sehingga
// daftar ini dirender ulang di server. Nomor WA bisa diketuk untuk membuka
// chat wa.me (PRD R-6, item 20): <a> biasa karena tujuannya di luar app.
//
// PRD R-5: pesanan Baru (belum disentuh) harus mencolok. Kartu Baru memakai
// bingkai + ring amber tebal, latar amber muda, dan titik berdenyut; Disiapkan
// berbingkai biru tipis, Selesai pudar.

const WARNA_STATUS: Record<StatusPesanan, string> = {
  baru: 'bg-amber-100 text-amber-900 ring-amber-300 dark:bg-amber-950 dark:text-amber-100 dark:ring-amber-800',
  disiapkan: 'bg-sky-100 text-sky-900 ring-sky-300 dark:bg-sky-950 dark:text-sky-100 dark:ring-sky-800',
  selesai: 'bg-zinc-100 text-zinc-700 ring-zinc-300 dark:bg-zinc-900 dark:text-zinc-300 dark:ring-zinc-700',
}

const BINGKAI_KARTU: Record<StatusPesanan, string> = {
  baru: 'border-2 border-amber-400 bg-amber-50 shadow-md ring-2 ring-amber-300 dark:border-amber-600 dark:bg-amber-950/40 dark:ring-amber-800',
  disiapkan: 'border-sky-300 bg-white dark:border-sky-800 dark:bg-zinc-950',
  selesai: 'border-zinc-200 bg-white opacity-75 dark:border-zinc-800 dark:bg-zinc-950',
}

// Di HP, https://wa.me/… dibuka langsung oleh aplikasi WhatsApp. Tab baru
// supaya /admin (dan langganan Realtime-nya) tetap terbuka. Area ketuk
// minimal 44px tinggi.
function NomorWa({ nomor, nama }: { nomor: string; nama: string }) {
  const href = linkWa(nomor)
  const tampil = formatNomorWa(nomor)
  if (href === null) {
    return (
      <span data-wa className="text-sm tabular-nums text-zinc-600 dark:text-zinc-400">
        {tampil}
      </span>
    )
  }
  return (
    <a
      data-wa
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      aria-label={`Chat WhatsApp ${nama} (${tampil})`}
      className="group -mx-1 inline-flex min-h-11 w-fit items-center gap-2 rounded-md px-1 text-sm tabular-nums text-green-700 focus-visible:outline-2 focus-visible:outline-green-700 dark:text-green-400"
    >
      <span className="underline decoration-green-700/40 underline-offset-4 group-hover:decoration-green-700 dark:decoration-green-400/40">
        {tampil}
      </span>
      <span className="rounded-full bg-green-600 px-2 py-0.5 text-xs font-semibold text-white">
        Chat WA
      </span>
    </a>
  )
}

function BadgeStatus({ status }: { status: StatusPesanan }) {
  return (
    <span className="flex shrink-0 items-center gap-1.5">
      {status === 'baru' && (
        <span data-tanda-baru aria-hidden="true" className="relative flex size-3">
          <span className="absolute inline-flex size-full rounded-full bg-amber-400 opacity-75 motion-safe:animate-ping" />
          <span className="relative inline-flex size-3 rounded-full bg-amber-500" />
        </span>
      )}
      <span
        data-status-label
        className={`rounded-full px-2.5 py-1 text-xs font-semibold ring-1 ring-inset ${WARNA_STATUS[status]}`}
      >
        {LABEL_STATUS[status]}
      </span>
    </span>
  )
}

function KartuPesanan({ pesanan: p }: { pesanan: PesananAdmin }) {
  const dipesan = formatJamWIB(p.dibuatPada)
  return (
    <article
      data-pesanan
      data-id={p.id}
      data-status={p.status}
      className={`flex min-w-0 flex-col gap-3 rounded-xl border px-4 py-3 ${BINGKAI_KARTU[p.status]}`}
    >
      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col">
          <span data-nomor className="text-2xl font-bold tracking-tight tabular-nums">
            {p.nomorPesanan}
          </span>
          <span className="text-sm text-zinc-600 dark:text-zinc-400">
            Ambil <span data-jam className="font-semibold text-zinc-900 dark:text-zinc-100">{formatJamSlot(p.jamSlot)}</span>
            {dipesan && <> · dipesan <span data-dipesan>{dipesan}</span></>}
          </span>
        </div>
        <BadgeStatus status={p.status} />
      </div>

      <div className="flex min-w-0 flex-col gap-0.5">
        <span data-nama className="min-w-0 break-words font-medium">
          {p.nama}
        </span>
        <NomorWa nomor={p.nomorWa} nama={p.nama} />
      </div>

      <ul data-items className="flex flex-col gap-1 text-sm">
        {p.items.map((i, n) => (
          <li key={n} data-item className="flex justify-between gap-3">
            <span className="min-w-0 break-words">
              <span className="font-semibold tabular-nums">{i.jumlah}×</span> {i.nama}
            </span>
            <span className="shrink-0 whitespace-nowrap tabular-nums text-zinc-600 dark:text-zinc-400">
              {formatRupiah(i.jumlah * i.harga)}
            </span>
          </li>
        ))}
      </ul>

      <p className="flex justify-between gap-3 border-t border-zinc-200 pt-2 font-semibold dark:border-zinc-800">
        <span>Total</span>
        <span data-total className="tabular-nums">
          {formatRupiah(p.totalHarga)}
        </span>
      </p>

      <TombolStatus id={p.id} status={p.status} />
    </article>
  )
}

export function DaftarPesanan({ pesanan }: { pesanan: PesananAdmin[] | null }) {
  if (pesanan === null) {
    return (
      <p role="alert" className="rounded-lg border border-red-300 bg-red-50 px-4 py-3 text-sm text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-100">
        Pesanan belum bisa dimuat. Coba muat ulang halaman.
      </p>
    )
  }
  if (pesanan.length === 0) {
    return (
      <p data-kosong className="text-sm text-zinc-600 dark:text-zinc-400">
        Belum ada pesanan untuk hari ini.
      </p>
    )
  }

  const perStatus = hitungPerStatus(pesanan)
  return (
    <div className="flex flex-col gap-6">
      <p data-ringkasan className="flex flex-wrap gap-x-4 gap-y-1 text-sm text-zinc-600 dark:text-zinc-400">
        <span className="font-semibold text-zinc-900 dark:text-zinc-100">{pesanan.length} pesanan</span>
        {STATUS_PESANAN.map((s) => (
          <span
            key={s}
            data-ringkasan-status={s}
            className={s === 'baru' && perStatus.baru > 0 ? 'font-semibold text-amber-700 dark:text-amber-300' : undefined}
          >
            {LABEL_STATUS[s]}: <span className="tabular-nums">{perStatus[s]}</span>
          </span>
        ))}
      </p>

      {kelompokkanPerSlot(pesanan).map((k) => (
        <section key={k.jamSlot} data-slot={k.jamSlot} aria-labelledby={`slot-${k.jamSlot}`} className="flex flex-col gap-3">
          <h2 id={`slot-${k.jamSlot}`} className="text-base font-semibold">
            {formatJamSlot(k.jamSlot)}{' '}
            <span className="text-sm font-normal text-zinc-600 dark:text-zinc-400">· {k.pesanan.length} pesanan</span>
          </h2>
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2 xl:grid-cols-3">
            {k.pesanan.map((p) => (
              <KartuPesanan key={p.id} pesanan={p} />
            ))}
          </div>
        </section>
      ))}
    </div>
  )
}
