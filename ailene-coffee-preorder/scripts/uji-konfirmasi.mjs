// Uji item 15: halaman konfirmasi /pesanan/<token> terhadap server yang
// sedang jalan (npm run dev atau npm run preview), dicocokkan dengan database
// lewat psql.
//   PATH=$HOME/.local/bin:$PATH BASE_URL=http://localhost:3000 node scripts/uji-konfirmasi.mjs
//
// Pesanan dibuat lewat Server Action kirimPesanan (encodeReply + header
// Next-Action, sama dengan uji-kirim.mjs). Jam database (public.sekarang_wib)
// sementara dipatok ke 06.00 WIB, lalu dikembalikan ke now() di akhir, juga
// saat error atau Ctrl+C. Jangan jalankan ke database yang sedang dipakai
// pelanggan sungguhan. Pesanan uji (nama "Uji Konfirmasi ...") dihapus di akhir.

import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { formatRupiah } from '../lib/rupiah.ts'

const require = createRequire(import.meta.url)
const { encodeReply } = require('next/dist/compiled/react-server-dom-webpack/client.node')

const base = process.env.BASE_URL ?? 'http://localhost:3000'
const CONTAINER = 'supabase_db_ailene-coffee-preorder'

let gagal = 0
function cek(kondisi, pesan, detail) {
  console.log(`${kondisi ? 'LOLOS' : 'GAGAL'}  ${pesan}`)
  if (!kondisi) {
    gagal++
    if (detail !== undefined) console.log('       ', JSON.stringify(detail))
  }
}

function sql(q) {
  return execFileSync('docker', ['exec', CONTAINER, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-tAc', q], {
    encoding: 'utf8',
  }).trim()
}

const JAM_ASLI = `create or replace function public.sekarang_wib() returns timestamp
  language sql stable set search_path = '' as $$ select now() at time zone 'Asia/Jakarta' $$`
const JAM_UJI = `create or replace function public.sekarang_wib() returns timestamp
  language sql stable set search_path = '' as
  $$ select date_trunc('day', now() at time zone 'Asia/Jakarta') + interval '6 hours' $$`

let jamDipalsukan = false
function pulihkanJam() {
  if (!jamDipalsukan) return
  sql(JAM_ASLI)
  jamDipalsukan = false
}
function bersihkan() {
  sql(`delete from public.orders where nama_pelanggan like 'Uji Konfirmasi%'`)
}
for (const sinyal of ['SIGINT', 'SIGTERM']) {
  process.on(sinyal, () => {
    try {
      pulihkanJam()
      bersihkan()
    } finally {
      process.exit(130)
    }
  })
}

function idKandidat() {
  if (process.env.ACTION_ID) return [process.env.ACTION_ID]
  const ids = []
  for (const f of ['.next/server/server-reference-manifest.json', '.next/dev/server/server-reference-manifest.json']) {
    if (!existsSync(f)) continue
    for (const [id, v] of Object.entries(JSON.parse(readFileSync(f, 'utf8')).node ?? {})) {
      if (v.filename === 'app/actions.ts' && v.exportedName === 'kirimPesanan') ids.push(id)
    }
  }
  return ids
}

// Alamat dari blok 198.18.0.0/15 (khusus pengujian).
const ipAcak = () => `198.18.${Math.floor(Math.random() * 256)}.${1 + Math.floor(Math.random() * 254)}`

async function panggil(id, args) {
  const body = await encodeReply(args)
  const res = await fetch(`${base}/`, {
    method: 'POST',
    // IP acak per request (item 16: batas 3 pesanan per IP per 10 menit).
    // Di dev dan preview lokal header ini diteruskan apa adanya; di Cloudflare
    // sungguhan header ini selalu diisi ulang oleh Cloudflare.
    headers: { 'Next-Action': id, Accept: 'text/x-component', 'cf-connecting-ip': ipAcak() },
    body,
  })
  const teks = await res.text()
  const baris = teks.split('\n').filter((b) => b.startsWith('1:{'))
  return { status: res.status, hasil: baris.length ? JSON.parse(baris.at(-1).slice(2)) : null, teks }
}

// GET halaman. Penanda teks React (<!-- -->) dibuang supaya "2× Kopi Susu"
// bisa dicocokkan utuh.
async function buka(path, headers = {}) {
  const res = await fetch(`${base}${path}`, { headers, redirect: 'manual' })
  const html = (await res.text()).replaceAll('<!-- -->', '')
  return { status: res.status, html, headers: res.headers }
}

const hitungOrders = () => Number(sql('select count(*) from public.orders'))

let ID = null
for (const id of idKandidat()) {
  const r = await panggil(id, [null])
  if (r.status === 200 && r.hasil) {
    ID = id
    break
  }
}
if (!ID) {
  console.error('ID action kirimPesanan tidak ditemukan atau tidak dikenali server. Jalankan build/dev dulu, atau isi ACTION_ID.')
  process.exit(1)
}
console.log(`Server ${base}, action ${ID.slice(0, 10)}…`)

const kopi = Number(sql(`select id from public.menu_items where nama = 'Kopi Susu'`))
const americano = Number(sql(`select id from public.menu_items where nama = 'Americano'`))

try {
  bersihkan()
  const slots = sql(`
    select to_char(s, 'HH24:MI') from (
      select time '08:00' + n * interval '15 minutes' as s from generate_series(0, 10) n) g
    where (select count(*) from public.orders o
      where o.tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date and o.jam_slot = g.s) < 4
    order by s limit 2`).split('\n')
  if (slots.length < 2 || !slots[1]) throw new Error('Butuh 2 slot dengan sisa kuota antara 08.00 dan 10.30 hari ini.')
  const [slotA, slotB] = slots

  sql(JAM_UJI)
  jamDipalsukan = true
  console.log(`Jam database dipatok 06.00 WIB, slot uji ${slotA} dan ${slotB}`)

  // 1. Kirim pesanan -> respons membawa token acak buatan database.
  const kA = {
    nama: 'Uji Konfirmasi Satu',
    whatsapp: '0812-3456-7890',
    jamSlot: slotA,
    keranjang: { [kopi]: 2, [americano]: 1 },
    kunci: randomUUID(),
  }
  const rA = await panggil(ID, [kA])
  const pA = rA.hasil?.pesanan
  const POLA_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/
  cek(rA.hasil?.ok === true && POLA_UUID.test(pA?.token ?? ''), `kirim berhasil, nomor ${pA?.nomorPesanan}, token uuid`, rA.hasil)
  if (!pA) throw new Error('Kirim gagal, uji tidak bisa lanjut.')
  cek(pA.token !== kA.kunci, 'token bukan kunci kirim dari klien')

  const db = sql(`select o.id, o.nomor_pesanan, to_char(o.jam_slot, 'HH24:MI'), o.total_harga, o.token_lihat
    from public.orders o where o.kunci_kirim = '${kA.kunci}'`).split('|')
  const [idA, nomorA, jamA, totalA, tokenA] = db
  cek(tokenA === pA.token, 'token di respons = orders.token_lihat', db)
  const itemsDb = sql(`select oi.jumlah || '× ' || mi.nama from public.order_items oi
    join public.menu_items mi on mi.id = oi.menu_item_id join public.orders o on o.id = oi.order_id
    where o.kunci_kirim = '${kA.kunci}' order by mi.urutan_tampil`).split('\n')

  // 2. Halaman konfirmasi menampilkan data yang cocok dengan database.
  const hal = await buka(`/pesanan/${pA.token}`)
  cek(hal.status === 200, `GET /pesanan/<token> = 200 (${hal.status})`)
  cek(new RegExp(`data-nomor-pesanan[^>]*>${nomorA}<`).test(hal.html),
    `nomor pesanan ${nomorA} tampil`)
  cek(new RegExp(`data-jam-terkirim[^>]*>${jamA.replace(':', '.')}<`).test(hal.html), `jam ambil ${jamA.replace(':', '.')} tampil`)
  cek(itemsDb.every((i) => hal.html.includes(i)), `rincian item tampil: ${itemsDb.join(', ')}`, itemsDb)
  cek(new RegExp(`data-total-terkirim[^>]*>${formatRupiah(Number(totalA)).replace('.', '\\.')}<`).test(hal.html),
    `total ${formatRupiah(Number(totalA))} tampil (dari orders.total_harga)`)
  cek(hal.html.includes('Bayar di kasir saat mengambil pesanan.'), 'pengingat bayar di kasir tampil')
  cek(!hal.html.includes('Uji Konfirmasi') && !hal.html.includes('6281234567890') && !hal.html.includes('3456-7890'),
    'nama dan nomor WhatsApp pelanggan tidak ada di halaman')
  cek(!hal.html.includes(idA) && !hal.html.includes(kA.kunci), 'id pesanan dan kunci kirim tidak ada di halaman')
  cek(/<meta name="referrer" content="no-referrer"/.test(hal.html), 'meta referrer no-referrer')
  cek(/<meta name="robots" content="noindex, nofollow"/.test(hal.html), 'meta robots noindex')
  const cc = hal.headers.get('cache-control') ?? ''
  cek(!/public|s-maxage/.test(cc), `halaman tidak di-cache publik (cache-control: ${cc})`)
  const halBesar = await buka(`/pesanan/${pA.token.toUpperCase()}`)
  cek(halBesar.status === 200 && halBesar.html.includes(nomorA), 'token huruf besar tetap membuka pesanan yang sama')

  // 3. Pesanan kedua: halaman masing-masing hanya menampilkan pesanannya.
  const kB = { ...kA, nama: 'Uji Konfirmasi Dua', jamSlot: slotB, keranjang: { [americano]: 3 }, kunci: randomUUID() }
  const pB = (await panggil(ID, [kB])).hasil?.pesanan
  cek(pB && pB.token !== pA.token && pB.nomorPesanan !== nomorA, `pesanan kedua ${pB?.nomorPesanan} dengan token berbeda`)
  const halB = await buka(`/pesanan/${pB?.token}`)
  cek(halB.status === 200 && halB.html.includes('3× Americano') && !halB.html.includes(`>${nomorA}<`),
    'halaman pesanan kedua tidak memuat nomor pesanan pertama')

  // 4. Mengganti isi URL tidak membuka pesanan lain.
  const tebakan = [
    ['UUID acak', randomUUID()],
    ['nomor pesanan', nomorA],
    ['angka 1', '1'],
    ['id pesanan (uuid)', idA],
    ['kunci kirim', kA.kunci],
    ['token diubah 1 karakter', pA.token.slice(0, -1) + (pA.token.endsWith('0') ? '1' : '0')],
    ['token + akhiran', `${pA.token}x`],
    ['path traversal', `..%2F${pA.token}`],
  ]
  for (const [label, isi] of tebakan) {
    const r = await buka(`/pesanan/${isi}`)
    cek(r.status === 404 && r.html.includes('Pesanan tidak ditemukan') && !r.html.includes(`>${nomorA}<`) && !r.html.includes('data-terkirim'),
      `${label} -> 404 tanpa data pesanan (${r.status})`)
  }

  // 5. Reload tidak membuat pesanan baru.
  const sebelum = hitungOrders()
  const nomorSebelum = sql(`select terakhir from public.nomor_pesanan_harian
    where tanggal = (now() at time zone 'Asia/Jakarta')::date`)
  for (let i = 0; i < 3; i++) await buka(`/pesanan/${pA.token}`)
  await buka(`/pesanan/${pA.token}`, { RSC: '1' }) // navigasi client / router.refresh
  cek(hitungOrders() === sebelum, 'reload 3× + muat ulang RSC: jumlah baris orders tetap')
  cek(sql(`select terakhir from public.nomor_pesanan_harian where tanggal = (now() at time zone 'Asia/Jakarta')::date`) === nomorSebelum,
    'nomor pesanan harian tidak naik')

  // 6. Kirim ulang dengan kunci sama (mis. ketukan ganda) -> token yang sama.
  const rUlang = await panggil(ID, [kA])
  cek(rUlang.hasil?.pesanan?.token === pA.token && hitungOrders() === sebelum,
    'kirim ulang dengan kunci sama: token sama, tanpa baris baru', rUlang.hasil)
} finally {
  pulihkanJam()
  bersihkan()
}

const def = sql(`select prosrc from pg_proc where proname = 'sekarang_wib'`)
cek(def.includes("now() at time zone 'Asia/Jakarta'") && !def.includes('interval'), 'sekarang_wib() kembali ke jam asli', def)
cek(Number(sql(`select count(*) from public.orders where nama_pelanggan like 'Uji Konfirmasi%'`)) === 0, 'pesanan uji sudah dihapus')

console.log(gagal ? `\n${gagal} cek gagal.` : '\nSemua cek lolos.')
process.exit(gagal ? 1 : 0)
