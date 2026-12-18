import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { keKonfirmasi, tokenValid } from '@/lib/kirim-pesanan'
import { KonfirmasiPesanan, LinkPesanLagi } from '../../konfirmasi-pesanan'

// Halaman konfirmasi (PRD P-8, alur 6.1 langkah 6, test-list item 15).
// URL memakai token acak buatan database (orders.token_lihat), bukan id atau
// nomor pesanan, jadi tidak bisa ditebak untuk membuka pesanan orang lain.
// Data dibaca lewat RPC lihat_pesanan (security definer, satu token, tanpa
// nama/WA). Anon tetap tidak bisa select orders. Halaman ini hanya membaca
// (GET), jadi reload tidak membuat pesanan baru.

export const metadata: Metadata = {
  title: 'Pesanan Ailene Coffee',
  // Token di URL jangan bocor lewat Referer atau masuk mesin pencari.
  referrer: 'no-referrer',
  robots: { index: false, follow: false },
}

export default async function HalamanPesanan({ params }: PageProps<'/pesanan/[token]'>) {
  const { token } = await params
  if (!tokenValid(token)) notFound()

  const supabase = await createClient()
  const { data, error } = await supabase.rpc('lihat_pesanan', { p_token: token.toLowerCase() })

  let isi
  if (error) {
    // Bukan 404: pesanannya mungkin ada, hanya database yang sedang gagal.
    console.error('lihat_pesanan gagal:', error)
    isi = (
      <p role="alert" data-error-konfirmasi className="text-sm text-red-700 dark:text-red-400">
        Pesanan belum bisa dimuat. Coba muat ulang halaman.
      </p>
    )
  } else {
    if (data === null) notFound()
    const pesanan = keKonfirmasi(data)
    if (pesanan === null) {
      console.error('Bentuk hasil lihat_pesanan tidak dikenali:', data)
      isi = (
        <p role="alert" data-error-konfirmasi className="text-sm text-red-700 dark:text-red-400">
          Pesanan belum bisa ditampilkan. Coba muat ulang halaman.
        </p>
      )
    } else {
      isi = <KonfirmasiPesanan pesanan={pesanan} />
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col gap-6 px-4 py-6">
      <header className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold tracking-tight">Ailene Coffee</h1>
      </header>
      {isi}
      <LinkPesanLagi />
    </main>
  )
}
