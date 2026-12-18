import { LinkPesanLagi } from '../../konfirmasi-pesanan'

// Token salah format atau tidak ada di database (item 15). Pesannya sama
// untuk keduanya, jadi tidak membocorkan apakah sebuah token pernah ada.
export default function PesananTidakDitemukan() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Ailene Coffee</h1>
      </header>
      <div data-pesanan-tidak-ditemukan className="flex flex-col gap-1">
        <p className="text-lg font-semibold">Pesanan tidak ditemukan</p>
        <p className="text-sm text-zinc-600 dark:text-zinc-400">
          Periksa lagi tautan halaman konfirmasimu. Kalau baru saja memesan, sebutkan nama dan jam ambil di kasir.
        </p>
      </div>
      <LinkPesanLagi />
    </main>
  )
}
