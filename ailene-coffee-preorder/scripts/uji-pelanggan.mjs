// Uji item 12: Server Action cekDataPelanggan dipanggil langsung lewat HTTP,
// melewati form dan validasi klien, terhadap server yang sedang jalan
// (npm run dev atau npm run preview). Tidak butuh browser.
//   BASE_URL=http://localhost:3000 node scripts/uji-pelanggan.mjs
//
// Form data pelanggan tidak ada di HTML SSR (muncul setelah langkah slot),
// jadi ID action diambil dari server-reference-manifest.json hasil build
// (.next/server) atau dev (.next/dev/server). Body dikodekan dengan
// encodeReply React, persis seperti yang dikirim browser.
// Kalau container DB lokal tersedia, dicek juga tidak ada baris orders baru.

import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'

const require = createRequire(import.meta.url)
const { encodeReply } = require('next/dist/compiled/react-server-dom-webpack/client.node')

const base = process.env.BASE_URL ?? 'http://localhost:3000'
const NORMAL = '6281234567890'
const PESAN_WA = 'Nomor WhatsApp harus nomor Indonesia yang diawali 08, 628, atau +628, misalnya 081234567890.'

let gagal = 0
function cek(kondisi, pesan, detail) {
  console.log(`${kondisi ? 'LOLOS' : 'GAGAL'}  ${pesan}`)
  if (!kondisi) {
    gagal++
    if (detail !== undefined) console.log('       ', JSON.stringify(detail))
  }
}

function idKandidat() {
  if (process.env.ACTION_ID) return [process.env.ACTION_ID]
  const ids = []
  for (const f of ['.next/server/server-reference-manifest.json', '.next/dev/server/server-reference-manifest.json']) {
    if (!existsSync(f)) continue
    for (const [id, v] of Object.entries(JSON.parse(readFileSync(f, 'utf8')).node ?? {})) {
      if (v.filename === 'app/actions.ts' && v.exportedName === 'cekDataPelanggan') ids.push(id)
    }
  }
  return ids
}

async function panggil(id, args) {
  const body = await encodeReply(args)
  const res = await fetch(`${base}/`, {
    method: 'POST',
    headers: { 'Next-Action': id, Accept: 'text/x-component' },
    body,
  })
  const teks = await res.text()
  // Nilai kembalian ada di baris "1:{...}" stream RSC.
  const baris = teks.split('\n').filter((b) => b.startsWith('1:{'))
  return { status: res.status, hasil: baris.length ? JSON.parse(baris.at(-1).slice(2)) : null, teks }
}

function form(nama, whatsapp) {
  const fd = new FormData()
  if (nama !== undefined) fd.set('nama', nama)
  if (whatsapp !== undefined) fd.set('whatsapp', whatsapp)
  return fd
}

function jumlahOrders() {
  try {
    return Number(execFileSync('docker', ['exec', 'supabase_db_ailene-coffee-preorder', 'psql', '-U', 'postgres', '-tAc',
      'select count(*) from public.orders'], { encoding: 'utf8' }).trim())
  } catch {
    return null
  }
}

// Cari ID yang dikenali server ini (dev dan build punya ID berbeda).
let ID = null
for (const id of idKandidat()) {
  const r = await panggil(id, [undefined, form('Budi', '081234567890')])
  if (r.status === 200 && r.hasil) {
    ID = id
    break
  }
}
if (!ID) {
  console.error('ID action cekDataPelanggan tidak ditemukan atau tidak dikenali server. Jalankan build/dev dulu, atau isi ACTION_ID.')
  process.exit(1)
}
console.log(`Server ${base}, action ${ID.slice(0, 10)}…`)

const ordersAwal = jumlahOrders()

// 1. Tiga format nomor diterima dan dinormalisasi sama.
const hasilValid = []
for (const wa of ['081234567890', '6281234567890', '+6281234567890']) {
  const { status, hasil } = await panggil(ID, [undefined, form('  Budi   Santoso ', wa)])
  hasilValid.push(hasil?.data?.nomorWhatsapp)
  cek(status === 200 && hasil?.ok === true && hasil.data.nomorWhatsapp === NORMAL && hasil.data.nama === 'Budi Santoso',
    `${wa} diterima -> ${NORMAL}, nama dirapikan`, hasil)
}
cek(new Set(hasilValid).size === 1, 'ketiga format menghasilkan nomor yang sama', hasilValid)

{
  const { hasil } = await panggil(ID, [undefined, form('Ayu', '0812-3456-7890')])
  cek(hasil?.ok === true && hasil.data.nomorWhatsapp === NORMAL, '0812-3456-7890 diterima -> 628...', hasil)
}

// 2. Nomor tidak valid dan field kosong ditolak dengan pesan Bahasa Indonesia.
for (const wa of ['0712345678', '12345', '08123456789012', '+6271234567890']) {
  const { hasil } = await panggil(ID, [undefined, form('Budi', wa)])
  cek(hasil?.ok === false && hasil.errors.whatsapp === PESAN_WA && !hasil.errors.nama,
    `${wa} ditolak: "${hasil?.errors?.whatsapp}"`, hasil)
}
{
  const { hasil } = await panggil(ID, [undefined, form('', '')])
  cek(hasil?.ok === false && hasil.errors.nama === 'Nama wajib diisi.' && hasil.errors.whatsapp === 'Nomor WhatsApp wajib diisi.',
    'nama dan nomor kosong ditolak', hasil)
}
{
  const { hasil } = await panggil(ID, [undefined, form('   ', '081234567890')])
  cek(hasil?.ok === false && hasil.errors.nama === 'Nama wajib diisi.', 'nama berisi spasi saja ditolak', hasil)
}
{
  const { hasil } = await panggil(ID, [undefined, form(undefined, undefined)])
  cek(hasil?.ok === false && hasil.errors.nama && hasil.errors.whatsapp, 'field tidak dikirim sama sekali ditolak', hasil)
}
{
  const { hasil } = await panggil(ID, [undefined, form('a'.repeat(101), '081234567890')])
  cek(hasil?.ok === false && hasil.errors.nama === 'Nama maksimal 100 karakter.', 'nama 101 karakter ditolak', hasil)
}
{
  const fd = new FormData()
  fd.set('nama', new Blob(['Budi']), 'nama.txt')
  fd.set('whatsapp', new Blob(['081234567890']), 'wa.txt')
  const { hasil } = await panggil(ID, [undefined, fd])
  cek(hasil?.ok === false && hasil.errors.nama && hasil.errors.whatsapp, 'field berupa file ditolak', hasil)
}
{
  // Argumen bukan FormData (objek JSON) tidak lolos dan tidak membuat error 500.
  const { status, hasil } = await panggil(ID, [undefined, { nama: 'Budi', whatsapp: '081234567890' }])
  cek(status === 200 && hasil?.ok === false, 'argumen objek JSON (bukan FormData) ditolak tanpa error 500', { status, hasil })
}

// 3. Action ini tidak menyimpan apa pun.
const ordersAkhir = jumlahOrders()
if (ordersAwal === null) console.log('LEWAT  cek tabel orders (container DB tidak bisa diakses)')
else cek(ordersAkhir === ordersAwal, `tidak ada baris orders baru (${ordersAwal} -> ${ordersAkhir})`)

console.log(gagal ? `\n${gagal} cek gagal.` : '\nSemua cek lolos.')
process.exit(gagal ? 1 : 0)
