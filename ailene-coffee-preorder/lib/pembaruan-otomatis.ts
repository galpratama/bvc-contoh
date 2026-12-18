// Pembaruan otomatis daftar pesanan /admin (PRD R-5, test-list item 19).
//
// Logika murni (tanpa React/Supabase) supaya bisa diuji tanpa browser.
// Komponennya ada di app/admin/pembaruan-otomatis.tsx.
//
// Prinsip: event Realtime hanya sinyal "ada yang berubah". Daftar selalu
// dimuat ulang dari server (router.refresh -> ambilPesananHariIni), jadi
// validasi, urutan, dan pengelompokan slot tetap di satu tempat.

/** Status koneksi Realtime yang ditampilkan ke Rina. */
export type StatusKoneksi = 'menyambung' | 'tersambung' | 'terputus'

export const LABEL_KONEKSI: Record<StatusKoneksi, string> = {
  menyambung: 'Menyambung…',
  tersambung: 'Langsung',
  terputus: 'Menyambung ulang…',
}

/** Status callback channel.subscribe() -> StatusKoneksi. */
export function dariStatusChannel(status: string): StatusKoneksi {
  if (status === 'SUBSCRIBED') return 'tersambung'
  if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT' || status === 'CLOSED') return 'terputus'
  return 'menyambung'
}

/**
 * Perlu memuat ulang daftar setelah status koneksi berubah?
 * Ya setiap kali (kembali) tersambung, termasuk yang pertama: pesanan yang
 * masuk antara render server dan subscribe selesai, atau selama koneksi putus
 * (layar terkunci, sinyal hilang), tidak pernah dikirim sebagai event.
 */
export function perluRefreshSaatKoneksi(sebelum: StatusKoneksi, sesudah: StatusKoneksi): boolean {
  return sesudah === 'tersambung' && sebelum !== 'tersambung'
}

/** Interval polling cadangan (ms). Saat Realtime tersambung: null (mati). */
export const JEDA_POLLING_MS = 30_000
export function jedaPolling(k: StatusKoneksi): number | null {
  return k === 'tersambung' ? null : JEDA_POLLING_MS
}

/** Jeda debounce: beberapa event beruntun cukup satu refresh. */
export const JEDA_DEBOUNCE_MS = 300

const POLA_TANGGAL = /^\d{4}-\d{2}-\d{2}$/

/** Filter postgres_changes untuk pesanan tanggal tertentu, atau null kalau tanggal tidak valid. */
export function filterTanggal(tanggal: string): string | null {
  return POLA_TANGGAL.test(tanggal) ? `tanggal_ambil=eq.${tanggal}` : null
}

type Timer = {
  setTimeout: (fn: () => void, ms: number) => unknown
  clearTimeout: (id: unknown) => void
}

/**
 * Debounce trailing: `jalankan()` berkali-kali dalam `ms` -> `fn` sekali.
 * `segera()` menjalankan `fn` sekarang dan membatalkan yang tertunda.
 */
export function buatPenunda(fn: () => void, ms: number, timer: Timer = globalThis as unknown as Timer) {
  let id: unknown = null
  const batal = () => {
    if (id !== null) timer.clearTimeout(id)
    id = null
  }
  return {
    jalankan() {
      batal()
      id = timer.setTimeout(() => {
        id = null
        fn()
      }, ms)
    },
    segera() {
      batal()
      fn()
    },
    batal,
  }
}
