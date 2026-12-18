// Uji item 13: Server Action kirimPesanan dipanggil langsung lewat HTTP
// (melewati UI) terhadap server yang sedang jalan (npm run dev atau
// npm run preview), lalu hasilnya dicek di database lewat psql.
//   PATH=$HOME/.local/bin:$PATH BASE_URL=http://localhost:3000 node scripts/uji-kirim.mjs
//
// Butuh container DB lokal (docker exec). Supaya bisa dijalankan kapan saja,
// jam database (public.sekarang_wib) sementara dipatok ke 06.00 WIB hari ini,
// lalu dikembalikan ke now() di akhir, juga saat error atau Ctrl+C.
// Jangan jalankan ke database yang sedang dipakai pelanggan sungguhan.
// Pesanan uji (nama "Uji Kirim ...") dihapus di akhir.

import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'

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
  sql(`delete from public.orders where nama_pelanggan like 'Uji Kirim%'`)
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

const [kopi, hargaKopi] = sql(`select id, harga from public.menu_items where nama = 'Kopi Susu'`).split('|').map(Number)
const [americano, hargaAmericano] = sql(`select id, harga from public.menu_items where nama = 'Americano'`)
  .split('|')
  .map(Number)
const TOTAL = 2 * hargaKopi + hargaAmericano

try {
  bersihkan()
  // Slot kosong hari ini (setelah 06.00 + 15 menit semuanya terbuka).
  const slot = sql(`
    select to_char(s, 'HH24:MI') from (
      select time '08:00' + n * interval '15 minutes' as s from generate_series(0, 10) n) g
    where not exists (select 1 from public.orders o
      where o.tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date and o.jam_slot = g.s)
    order by s limit 1`)
  if (!slot) throw new Error('Tidak ada slot kosong antara 08.00 dan 10.30 hari ini.')

  sql(JAM_UJI)
  jamDipalsukan = true
  console.log(`Jam database dipatok 06.00 WIB, slot uji ${slot}`)

  const kiriman = (lain = {}) => ({
    nama: '  Uji Kirim   Satu ',
    whatsapp: '0812-3456-7890',
    jamSlot: slot,
    keranjang: { [kopi]: 2, [americano]: 1 },
    kunci: randomUUID(),
    ...lain,
  })

  // 1. Kirim valid -> baris orders + order_items sesuai.
  const awal = hitungOrders()
  const k1 = kiriman({ harga: 1, total: 1 }) // field palsu diabaikan
  const r1 = await panggil(ID, [k1])
  const p1 = r1.hasil?.pesanan
  cek(r1.status === 200 && r1.hasil?.ok === true && /^A-\d{3,}$/.test(p1?.nomorPesanan ?? ''),
    `kirim valid berhasil, nomor ${p1?.nomorPesanan}`, r1.hasil ?? r1.teks.slice(0, 300))
  cek(p1?.totalHarga === TOTAL && p1?.jamSlot === slot && p1?.items?.length === 2,
    `respons: total ${TOTAL}, jam ${slot}, 2 item (harga palsu diabaikan)`, p1)
  cek(r1.hasil && !('nama_pelanggan' in (p1 ?? {})) && !('id' in (p1 ?? {})) && !r1.teks.includes(k1.kunci),
    'respons tanpa id/nama/kunci mentah dari database', p1)
  cek(hitungOrders() === awal + 1, 'tepat 1 baris orders baru')

  const baris = sql(`select status, nama_pelanggan, nomor_whatsapp, to_char(jam_slot, 'HH24:MI'), total_harga,
      tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date, kunci_kirim
    from public.orders where kunci_kirim = '${k1.kunci}'`).split('|')
  cek(baris[0] === 'baru', `status = baru (${baris[0]})`)
  cek(baris[1] === 'Uji Kirim Satu' && baris[2] === '6281234567890',
    'nama dirapikan dan WA tersimpan 628...', baris)
  cek(baris[3] === slot && Number(baris[4]) === TOTAL && baris[5] === 't', 'jam, total, dan tanggal hari ini sesuai', baris)
  const items = sql(`select oi.menu_item_id || ':' || oi.jumlah || ':' || oi.harga_saat_pesan
    from public.order_items oi join public.orders o on o.id = oi.order_id
    where o.kunci_kirim = '${k1.kunci}' order by oi.menu_item_id`).split('\n')
  const harapan = [`${kopi}:2:${hargaKopi}`, `${americano}:1:${hargaAmericano}`].sort((a, b) => parseInt(a) - parseInt(b))
  cek(JSON.stringify(items) === JSON.stringify(harapan), 'order_items: jumlah dan harga_saat_pesan dari menu_items', items)

  // 2. Retry dengan kunci yang sama -> pesanan yang sama, tanpa baris baru.
  const r1b = await panggil(ID, [k1])
  cek(r1b.hasil?.ok === true && r1b.hasil.pesanan.nomorPesanan === p1?.nomorPesanan && hitungOrders() === awal + 1,
    'kirim ulang dengan kunci sama: nomor sama, tidak ada baris baru', r1b.hasil)

  // 3. Ketukan ganda: 5 request paralel dengan kunci sama -> 1 pesanan.
  // Nomor WA lain: k1 sudah memakai nomor itu di slot yang sama (item 16).
  const k2 = kiriman({ nama: 'Uji Kirim Dobel', whatsapp: '0812-3456-0002' })
  const paralel = await Promise.all(Array.from({ length: 5 }, () => panggil(ID, [k2])))
  const nomor = new Set(paralel.map((r) => r.hasil?.pesanan?.nomorPesanan))
  cek(paralel.every((r) => r.hasil?.ok === true) && nomor.size === 1,
    `5 request paralel kunci sama: semua ok, nomor sama (${[...nomor].join(',')})`, paralel.map((r) => r.hasil))
  cek(Number(sql(`select count(*) from public.orders where kunci_kirim = '${k2.kunci}'`)) === 1 && hitungOrders() === awal + 2,
    'hanya 1 baris orders untuk kunci itu')

  // 4. Input tidak valid ditolak tanpa baris baru.
  const sebelum = hitungOrders()
  const salah = [
    ['nama kosong', [kiriman({ nama: '  ' })], (h) => h?.kode === 'data_tidak_valid' && h.errors?.nama === 'Nama wajib diisi.'],
    ['nomor 07...', [kiriman({ whatsapp: '0712345678' })], (h) => h?.kode === 'data_tidak_valid' && !!h.errors?.whatsapp],
    ['slot 11:00', [kiriman({ jamSlot: '11:00' })], (h) => h?.kode === 'data_tidak_valid'],
    ['keranjang kosong', [kiriman({ keranjang: {} })], (h) => h?.kode === 'data_tidak_valid'],
    ['jumlah 0', [kiriman({ keranjang: { [kopi]: 0 } })], (h) => h?.kode === 'data_tidak_valid'],
    ['jumlah 21', [kiriman({ keranjang: { [kopi]: 21 } })], (h) => h?.kode === 'data_tidak_valid'],
    ['kunci bukan UUID', [kiriman({ kunci: 'abc' })], (h) => h?.kode === 'data_tidak_valid'],
    ['argumen string', ['x'], (h) => h?.kode === 'data_tidak_valid'],
    ['tanpa argumen', [], (h) => h?.kode === 'data_tidak_valid'],
    ['menu tidak ada', [kiriman({ keranjang: { 999999: 1 } })], (h) => h?.kode === 'menu_tidak_valid'],
  ]
  for (const [label, args, sesuai] of salah) {
    const { status, hasil } = await panggil(ID, args)
    cek(status === 200 && hasil?.ok === false && sesuai(hasil) && typeof hasil.pesan === 'string',
      `${label} ditolak: "${hasil?.pesan}"`, hasil)
  }
  cek(hitungOrders() === sebelum, 'input tidak valid tidak menambah baris orders')

  // 5. Jam asli: slot yang sudah lewat ditolak database (slot_lewat).
  pulihkanJam()
  const menitWib = Number(sql(`select extract(hour from now() at time zone 'Asia/Jakarta') * 60
    + extract(minute from now() at time zone 'Asia/Jakarta')`))
  if (menitWib + 15 >= 7 * 60) {
    const sebelumLewat = hitungOrders()
    const { hasil } = await panggil(ID, [kiriman({ jamSlot: '07:00', nama: 'Uji Kirim Lewat' })])
    cek(hasil?.ok === false && hasil.kode === 'slot_lewat' && hasil.pesan === 'Jam ambil ini sudah lewat. Pilih jam ambil lain.',
      `jam asli: slot 07.00 ditolak slot_lewat: "${hasil?.pesan}"`, hasil)
    cek(hitungOrders() === sebelumLewat, 'slot lewat tidak menambah baris orders')
  } else {
    console.log('LEWAT  cek slot_lewat dengan jam asli (sebelum 06.45 WIB, slot 07.00 belum lewat)')
  }
} finally {
  pulihkanJam()
  bersihkan()
}

const def = sql(`select prosrc from pg_proc where proname = 'sekarang_wib'`)
cek(def.includes("now() at time zone 'Asia/Jakarta'") && !def.includes('interval'), 'sekarang_wib() kembali ke jam asli', def)
cek(Number(sql(`select count(*) from public.orders where nama_pelanggan like 'Uji Kirim%'`)) === 0, 'pesanan uji sudah dihapus')

console.log(gagal ? `\n${gagal} cek gagal.` : '\nSemua cek lolos.')
process.exit(gagal ? 1 : 0)
