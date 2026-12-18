// Uji item 14 (PRD P-7): slot keburu penuh saat pelanggan mengisi form.
// Server Action kirimPesanan dipanggil langsung lewat HTTP terhadap server
// yang sedang jalan (npm run dev atau npm run preview), lalu hasilnya dicek
// di database lewat psql (docker exec ke container Supabase lokal).
//   PATH=$HOME/.local/bin:$PATH BASE_URL=http://localhost:3000 node --env-file=.env.local scripts/uji-slot-penuh.mjs
//
// Supaya bisa dijalankan kapan saja, jam database (public.sekarang_wib)
// sementara dipatok ke 06.00 WIB hari ini, lalu dikembalikan ke now() di
// akhir, juga saat error atau Ctrl+C. Pesanan uji ("Uji Slot Penuh ...")
// dihapus di akhir. Jangan jalankan ke database yang dipakai pelanggan.
//
// Alur di layar (pesan, slot nonaktif, isian tetap) dicek dengan uji klik.
// Script ini mengecek bagian server: penolakan, data slot yang diambil ulang
// saat refresh, dan kirim ulang ke slot lain.

import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { randomUUID } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const require = createRequire(import.meta.url)
const { encodeReply } = require('next/dist/compiled/react-server-dom-webpack/client.node')

const base = process.env.BASE_URL ?? 'http://localhost:3000'
const CONTAINER = 'supabase_db_ailene-coffee-preorder'
const anon = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, {
  auth: { persistSession: false },
})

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
  sql(`delete from public.orders where nama_pelanggan like 'Uji Slot Penuh%'`)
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

async function terisi(jam) {
  const { data, error } = await anon.rpc('slot_terisi_hari_ini')
  if (error) throw new Error(error.message)
  return data?.terisi?.[jam] ?? 0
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

try {
  bersihkan()
  // Tiga slot kosong hari ini antara 08.00 dan 10.45.
  const [slot, slotLain, slotKetiga] = sql(`
    select to_char(s, 'HH24:MI') from (
      select time '08:00' + n * interval '15 minutes' as s from generate_series(0, 11) n) g
    where not exists (select 1 from public.orders o
      where o.tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date and o.jam_slot = g.s)
    order by s limit 3`).split('\n')
  if (!slotKetiga) throw new Error('Butuh 3 slot kosong antara 08.00 dan 10.45 hari ini.')

  sql(JAM_UJI)
  jamDipalsukan = true
  console.log(`Jam database dipatok 06.00 WIB, slot uji ${slot}, slot pengganti ${slotLain} dan ${slotKetiga}`)

  const isiLewatSql = (jam, n, dari = 1) => {
    for (let i = dari; i < dari + n; i++) {
      sql(`select public.create_order(time '${jam}', 'Uji Slot Penuh Lain ${i}', '081200000${String(i).padStart(3, '0')}',
        '[{"menu_item_id": ${kopi}, "jumlah": 1}]'::jsonb)`)
    }
  }

  // 1. Slot terisi 4: pelanggan melihat sisa 1 dan memilihnya.
  isiLewatSql(slot, 4)
  cek((await terisi(slot)) === 4, `slot ${slot} terisi 4 (masih bisa dipilih, sisa 1)`)

  // 2. Selagi form diisi, pelanggan lain mengisi slot itu sampai 5 (lewat SQL).
  isiLewatSql(slot, 1, 5)
  cek((await terisi(slot)) === 5, `slot ${slot} terisi 5 lewat SQL`)

  // 3. Kirim ke slot itu -> ditolak slot_penuh dengan pesan jelas, tanpa baris baru.
  const isian = {
    nama: 'Uji Slot Penuh Pelanggan',
    whatsapp: '0812-3456-7890',
    keranjang: { [kopi]: 2 },
  }
  const kunciDitolak = randomUUID()
  const sebelum = hitungOrders()
  const r1 = await panggil(ID, [{ ...isian, jamSlot: slot, kunci: kunciDitolak }])
  cek(r1.status === 200 && r1.hasil?.ok === false && r1.hasil.kode === 'slot_penuh',
    `Kirim ke slot penuh ditolak slot_penuh`, r1.hasil ?? r1.teks.slice(0, 300))
  cek(r1.hasil?.pesan === 'Jam ambil ini baru saja penuh. Pilih jam ambil lain.', `pesan: "${r1.hasil?.pesan}"`, r1.hasil)
  cek(hitungOrders() === sebelum && sql(`select count(*) from public.orders where kunci_kirim = '${kunciDitolak}'`) === '0',
    'tidak ada baris orders baru, kunci yang ditolak tidak tersimpan')
  cek((await terisi(slot)) === 5, `slot ${slot} tetap 5 (tidak lebih dari kuota)`)

  // 4. Data yang diambil ulang (router.refresh) memuat slot itu sebagai penuh.
  //    Halaman menghitung lewat/tidak dengan jam asli, jadi status "penuh" di
  //    payload hanya bisa dicek selama slot itu belum lewat menurut jam asli.
  const rsc = await fetch(`${base}/`, { headers: { RSC: '1' } }).then((r) => r.text())
  const pola = (status) => new RegExp(`"jam":"${slot}","status":"${status}","sisa":0`)
  if (pola('penuh').test(rsc)) {
    cek(true, `payload refresh: slot ${slot} berstatus penuh`)
  } else if (pola('lewat').test(rsc)) {
    console.log(`LEWAT  payload refresh: slot ${slot} sudah lewat menurut jam asli, status "penuh" tidak bisa dicek sekarang`)
  } else {
    cek(false, `payload refresh memuat slot ${slot} dengan sisa 0`, rsc.slice(0, 300))
  }

  // 5. Pelanggan memilih slot lain. Isian (item, nama, nomor) sama, kunci baru
  //    (UI membuat kunci baru setiap masuk ringkasan) -> berhasil.
  const kunciBaru = randomUUID()
  const r2 = await panggil(ID, [{ ...isian, jamSlot: slotLain, kunci: kunciBaru }])
  cek(r2.hasil?.ok === true && r2.hasil.pesanan.jamSlot === slotLain && r2.hasil.pesanan.items?.[0]?.jumlah === 2,
    `Kirim ulang ke slot ${slotLain} berhasil, nomor ${r2.hasil?.pesanan?.nomorPesanan}`, r2.hasil)
  const baris = sql(`select nama_pelanggan, nomor_whatsapp, to_char(jam_slot, 'HH24:MI'), status
    from public.orders where kunci_kirim = '${kunciBaru}'`).split('|')
  cek(JSON.stringify(baris) === JSON.stringify(['Uji Slot Penuh Pelanggan', '6281234567890', slotLain, 'baru']),
    'baris tersimpan dengan nama dan nomor yang sama, jam slot baru, status baru', baris)
  cek(hitungOrders() === sebelum + 1, 'tepat 1 baris orders baru')

  // 6. Kunci yang tadi ditolak tidak "terkunci": dipakai ke slot lain tetap jalan.
  const r3 = await panggil(ID, [{ ...isian, jamSlot: slotKetiga, kunci: kunciDitolak }])
  cek(r3.hasil?.ok === true && r3.hasil.pesanan.jamSlot === slotKetiga,
    `kunci yang ditolak bisa dipakai ke slot ${slotKetiga}`, r3.hasil)
} finally {
  pulihkanJam()
  bersihkan()
}

const def = sql(`select prosrc from pg_proc where proname = 'sekarang_wib'`)
cek(def.includes("now() at time zone 'Asia/Jakarta'") && !def.includes('interval'), 'sekarang_wib() kembali ke jam asli', def)
cek(Number(sql(`select count(*) from public.orders where nama_pelanggan like 'Uji Slot Penuh%'`)) === 0, 'pesanan uji sudah dihapus')

console.log(gagal ? `\n${gagal} cek gagal.` : '\nSemua cek lolos.')
process.exit(gagal ? 1 : 0)
