// Uji item 11 (pilih slot ambil) lewat HTTP, terhadap server yang sedang jalan
// (npm run dev atau npm run preview). Tidak butuh browser.
//   BASE_URL=http://localhost:3000 node --env-file=.env.local scripts/uji-slot.mjs
//
// Mengisi satu slot hari ini dengan 5 pesanan lewat psql (docker exec ke
// container Supabase lokal), lalu menghapusnya di blok finally. Jangan
// jalankan ke database cloud.
//
// Yang dicek bergantung jam saat dijalankan:
// - Masih ada slot terbuka: slot yang diisi tampil "Penuh" dan nonaktif.
// - Semua slot sudah lewat (setelah 10.30 WIB): halaman menampilkan
//   "Pre-order hari ini sudah tutup" dan tidak bisa lanjut.
// Logika penuh/lewat dengan jam palsu ada di lib/slot.test.ts.

import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'

const base = process.env.BASE_URL ?? 'http://localhost:3000'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const container = process.env.DB_CONTAINER ?? 'supabase_db_ailene-coffee-preorder'
const PENANDA = 'UJI-SLOT item 11'

let gagal = 0
function cek(lolos, pesan, detail) {
  console.log(`${lolos ? 'ok    ' : 'GAGAL '} ${pesan}${detail ? `  (${detail})` : ''}`)
  if (!lolos) gagal++
}

function sql(q) {
  return execFileSync('docker', ['exec', '-i', container, 'psql', '-U', 'postgres', '-qtAX', '-v', 'ON_ERROR_STOP=1', '-c', q], {
    encoding: 'utf8',
  }).trim()
}

// Sama dengan lib/waktu.ts: WIB = UTC+7, slot <= sekarang + 15 menit sudah lewat.
const SLOT = Array.from({ length: 16 }, (_, i) => {
  const m = 7 * 60 + i * 15
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
})
const menitWib = () => {
  const d = new Date(Date.now() + 7 * 3600_000)
  return d.getUTCHours() * 60 + d.getUTCMinutes()
}
const keMenit = (j) => Number(j.slice(0, 2)) * 60 + Number(j.slice(3))

// <label data-slot="08:15" data-status="penuh">...<input ... disabled .../>...</label>
function slotDiHtml(html) {
  return [...html.matchAll(/<label[^>]*data-slot="([^"]+)"[^>]*data-status="([^"]+)"[^>]*>([\s\S]*?)<\/label>/g)].map((m) => ({
    jam: m[1],
    status: m[2],
    disabled: /<input[^>]*\sdisabled=""/.test(m[3]),
    teks: m[3].replace(/<!-- -->/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim(),
  }))
}

async function halaman() {
  const res = await fetch(base + '/', { redirect: 'manual' })
  return { res, html: await res.text() }
}

const anon = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
const hariIni = sql(`select (now() at time zone 'Asia/Jakarta')::date`)

// Slot target: slot paling akhir yang masih kosong (tidak bentrok dengan data lain).
const terisiAwal = Object.fromEntries(
  sql(`select to_char(jam_slot,'HH24:MI') || '=' || count(*) from public.orders where tanggal_ambil = '${hariIni}' group by jam_slot`)
    .split('\n').filter(Boolean).map((b) => b.split('=')).map(([j, n]) => [j, Number(n)])
)
const target = [...SLOT].reverse().find((j) => !terisiAwal[j])

try {
  cek(Boolean(target), 'ada slot kosong hari ini untuk diuji', target)

  // --- RPC sebagai anon sebelum diisi -------------------------------------------
  {
    const { data, error } = await anon.rpc('slot_terisi_hari_ini')
    cek(!error && data?.tanggal === hariIni && data?.kuota === 5, 'anon: slot_terisi_hari_ini bisa dipanggil, kuota 5, tanggal WIB', error?.message ?? JSON.stringify(data))
    cek(!(target in (data?.terisi ?? {})), `slot ${target} belum terisi`)
  }

  // --- Isi slot dengan 5 pesanan lewat SQL --------------------------------------
  sql(`insert into public.orders (nomor_pesanan, tanggal_ambil, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
       select 'U-' || n, '${hariIni}', '${target}', '${PENANDA}', '081234567890', 25000 from generate_series(1, 5) n`)
  {
    const { data, error } = await anon.rpc('slot_terisi_hari_ini')
    cek(!error && data?.terisi?.[target] === 5, `anon: slot ${target} terisi 5 setelah diisi lewat SQL`, JSON.stringify(data?.terisi))
    cek(!JSON.stringify(data).includes(PENANDA) && !JSON.stringify(data).includes('0812'), 'hasil RPC tidak memuat nama atau nomor WhatsApp')
    const { data: rows } = await anon.from('orders').select('id')
    cek(Array.isArray(rows) && rows.length === 0, 'anon tetap membaca 0 baris orders (RLS)')
  }

  // --- Halaman / ---------------------------------------------------------------
  {
    const { res, html } = await halaman()
    const slots = slotDiHtml(html)
    const sekarang = menitWib()
    const adaTerbuka = SLOT.some((j) => keMenit(j) > sekarang + 15)
    cek(res.status === 200, '/ bisa dibuka tanpa login', `HTTP ${res.status}`)

    // Langkah slot baru dirender setelah Lanjut (state client), jadi HTML SSR
    // hanya berisi langkah menu. Yang terlihat di SSR: pesan tutup / tombol.
    const lanjut = /<button[^>]*data-lanjut(?:="")?[^>]*>/.exec(html)?.[0] ?? ''
    const tambahAktif = [...html.matchAll(/<button[^>]*aria-label="Tambah [^"]*"[^>]*>/g)].filter((m) => !/\sdisabled=""/.test(m[0])).length
    if (!adaTerbuka) {
      cek(/Pre-order hari ini sudah tutup/.test(html) && /data-tutup/.test(html), 'semua slot lewat: tampil "Pre-order hari ini sudah tutup"')
      cek(/\sdisabled=""/.test(lanjut), 'semua slot lewat: tombol Lanjut nonaktif')
      cek(tambahAktif === 0, 'semua slot lewat: tombol Tambah nonaktif', `${tambahAktif} aktif`)
      cek(slots.length === 0, 'tidak ada slot yang bisa dipilih di HTML')
    } else {
      cek(!/Pre-order hari ini sudah tutup/.test(html), 'masih ada slot terbuka: tidak tampil pesan tutup')
      cek(tambahAktif > 0, 'tombol Tambah aktif')
      console.log('info   langkah slot dirender di client setelah Lanjut; label "Penuh" dicek di uji render dan lib/slot.test.ts')
    }
  }

  // --- Isi semua slot terbuka sampai penuh: tutup walaupun jam masih pagi -------
  {
    const terbuka = SLOT.filter((j) => keMenit(j) > menitWib() + 15 && j !== target)
    for (const j of terbuka) {
      const sisa = 5 - (terisiAwal[j] ?? 0)
      if (sisa > 0) sql(`insert into public.orders (nomor_pesanan, tanggal_ambil, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
        select 'U' || replace('${j}', ':', '') || '-' || n, '${hariIni}', '${j}', '${PENANDA}', '081234567890', 25000 from generate_series(1, ${sisa}) n`)
    }
    const { html } = await halaman()
    cek(/Pre-order hari ini sudah tutup/.test(html), `semua slot penuh/lewat (${terbuka.length + 1} slot diisi): tampil "Pre-order hari ini sudah tutup"`)
  }
} finally {
  sql(`delete from public.orders where nama_pelanggan = '${PENANDA}'`)
  const sisa = sql(`select count(*) from public.orders where nama_pelanggan = '${PENANDA}'`)
  cek(sisa === '0', 'pesanan uji dihapus')
}

console.log(gagal ? `\n${gagal} cek GAGAL` : '\nSemua cek lolos')
process.exit(gagal ? 1 : 0)
