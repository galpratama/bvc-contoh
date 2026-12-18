// Uji item 16 (anti-spam dasar) lewat HTTP ke Server Action kirimPesanan,
// terhadap server yang sedang jalan (npm run dev atau npm run preview):
//   PATH=$HOME/.local/bin:$PATH BASE_URL=http://localhost:3000 node --env-file=.env.local scripts/uji-anti-spam.mjs
//
// IP dikirim lewat header cf-connecting-ip. Di dev dan preview lokal (miniflare
// hanya mengisinya kalau kosong) header ini bisa diatur klien. Di Cloudflare
// sungguhan header ini selalu diisi Cloudflare dengan IP asli.
//
// Seperti uji-kirim.mjs: jam database (public.sekarang_wib) dipatok 06.00 WIB
// lalu dipulihkan, juga saat error atau Ctrl+C. Pesanan uji ("Uji Anti Spam
// ...") dihapus di akhir. Jangan jalankan ke database produksi.

import { createRequire } from 'node:module'
import { execFileSync } from 'node:child_process'
import { existsSync, readFileSync } from 'node:fs'
import { createHash, randomUUID } from 'node:crypto'

const require = createRequire(import.meta.url)
const { encodeReply } = require('next/dist/compiled/react-server-dom-webpack/client.node')

const base = process.env.BASE_URL ?? 'http://localhost:3000'
const CONTAINER = 'supabase_db_ailene-coffee-preorder'
const SUPABASE_URL = process.env.NEXT_PUBLIC_SUPABASE_URL
const PUBLISHABLE = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY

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
  sql(`delete from public.orders where nama_pelanggan like 'Uji Anti Spam%'`)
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

// IP dari blok 198.18.0.0/15 (khusus pengujian), unik per run.
const acak = () => 1 + Math.floor(Math.random() * 254)
const blok = `198.${18 + Math.floor(Math.random() * 2)}.${acak()}`
const IP = { A: `${blok}.1`, B: `${blok}.2`, C: `${blok}.3`, P: `${blok}.4`, X: `${blok}.5` }

async function panggil(id, args, headers = {}) {
  const body = await encodeReply(args)
  const res = await fetch(`${base}/`, {
    method: 'POST',
    headers: { 'Next-Action': id, Accept: 'text/x-component', ...headers },
    body,
  })
  const teks = await res.text()
  const baris = teks.split('\n').filter((b) => b.startsWith('1:{'))
  return { status: res.status, hasil: baris.length ? JSON.parse(baris.at(-1).slice(2)) : null, teks }
}
const dariIp = (ip, kiriman, lain = {}) => panggil(ID, [kiriman], { 'cf-connecting-ip': ip, ...lain })

const hitungUji = () => Number(sql(`select count(*) from public.orders where nama_pelanggan like 'Uji Anti Spam%'`))
const hashIp = (ip) => createHash('sha256').update('ailene-sumber:' + ip).digest('hex')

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
console.log(`Server ${base}, action ${ID.slice(0, 10)}…, blok IP ${blok}.x`)

const kopi = Number(sql(`select id from public.menu_items where nama = 'Kopi Susu'`))
const PESAN_SERING =
  'Maaf, sudah ada beberapa pesanan dari perangkat atau jaringan ini dalam waktu singkat. Coba lagi dalam 10 menit, atau pesan langsung di kasir.'
const PESAN_NOMOR = 'Nomor WhatsApp ini sudah punya pesanan di jam ambil yang sama. Pilih jam ambil lain.'

let nomorUrut = 0
const kiriman = (jamSlot, lain = {}) => ({
  nama: `Uji Anti Spam ${++nomorUrut}`,
  whatsapp: `0812770${String(nomorUrut).padStart(5, '0')}`,
  jamSlot,
  keranjang: { [kopi]: 1 },
  kunci: randomUUID(),
  ...lain,
})

try {
  bersihkan()
  const slots = sql(`
    select to_char(s, 'HH24:MI') from (
      select time '08:00' + n * interval '15 minutes' as s from generate_series(0, 11) n) g
    where not exists (select 1 from public.orders o
      where o.tanggal_ambil = (now() at time zone 'Asia/Jakarta')::date and o.jam_slot = g.s)
    order by s limit 4`).split('\n')
  if (slots.length < 4 || !slots[3]) throw new Error('Butuh 4 slot kosong antara 08.00 dan 10.45 hari ini.')
  const [s1, s2, s3, s4] = slots

  sql(JAM_UJI)
  jamDipalsukan = true
  console.log(`Jam database dipatok 06.00 WIB, slot uji ${slots.join(', ')}`)

  // 1. IP A: 3 pesanan berhasil, ke-4 dalam 10 menit ditolak dengan pesan sopan.
  const kA = [kiriman(s1), kiriman(s1), kiriman(s1)]
  const rA = []
  for (const k of kA) rA.push(await dariIp(IP.A, k))
  cek(rA.every((r) => r.hasil?.ok === true), 'IP A: pesanan ke-1 sampai ke-3 berhasil', rA.map((r) => r.hasil))
  const sebelum4 = hitungUji()
  const kA4 = kiriman(s2)
  const rA4 = await dariIp(IP.A, kA4)
  cek(rA4.status === 200 && rA4.hasil?.ok === false && rA4.hasil.kode === 'terlalu_sering',
    'IP A: pesanan ke-4 dalam 10 menit ditolak terlalu_sering', rA4.hasil ?? rA4.teks.slice(0, 300))
  cek(rA4.hasil?.pesan === PESAN_SERING, `pesan sopan: "${rA4.hasil?.pesan}"`, rA4.hasil)
  cek(hitungUji() === sebelum4 && sql(`select count(*) from public.orders where kunci_kirim = '${kA4.kunci}'`) === '0',
    'pesanan ke-4 tidak menambah baris orders')

  // 2. Header x-forwarded-for palsu tidak membuka batas IP A.
  const rXff = await dariIp(IP.A, kiriman(s2), { 'x-forwarded-for': '203.0.113.99' })
  cek(rXff.hasil?.kode === 'terlalu_sering', 'IP A + x-forwarded-for palsu tetap terlalu_sering', rXff.hasil)

  // 3. Retry pesanan lama IP A (kunci sama, ketukan ulang) tetap mengembalikan pesanan itu.
  const rRetry = await dariIp(IP.A, kA[0])
  cek(rRetry.hasil?.ok === true && rRetry.hasil.pesanan.nomorPesanan === rA[0].hasil?.pesanan?.nomorPesanan,
    'IP A: retry dengan kunci lama tetap berhasil (idempoten, tidak kena batas)', rRetry.hasil)

  // 4. IP lain tetap berhasil.
  const kB = kiriman(s3)
  const rB = await dariIp(IP.B, kB)
  cek(rB.hasil?.ok === true, `IP B (IP lain) berhasil, nomor ${rB.hasil?.pesanan?.nomorPesanan}`, rB.hasil)

  // 5. Paralel: 6 request serentak dari IP P (kunci dan nomor berbeda) -> tepat 3 lolos.
  const kP = Array.from({ length: 6 }, () => kiriman(s2))
  const rP = await Promise.all(kP.map((k) => dariIp(IP.P, k)))
  const okP = rP.filter((r) => r.hasil?.ok === true).length
  const seringP = rP.filter((r) => r.hasil?.kode === 'terlalu_sering').length
  cek(okP === 3 && seringP === 3, `IP P: 6 request paralel -> ${okP} berhasil, ${seringP} terlalu_sering (harus 3 dan 3)`,
    rP.map((r) => r.hasil?.kode ?? 'ok'))
  cek(Number(sql(`select count(*) from public.orders where sumber_kirim = '${hashIp(IP.P)}'`)) === 3,
    'IP P: tepat 3 baris di database')

  // 6. Nomor WA sama di slot sama (dari IP lain) ditolak; di slot lain berhasil.
  const sebelumWa = hitungUji()
  const rC = await dariIp(IP.C, kiriman(s3, { whatsapp: kB.whatsapp }))
  cek(rC.hasil?.ok === false && rC.hasil.kode === 'nomor_sudah_pesan',
    'nomor WA sama + slot sama (IP C) ditolak nomor_sudah_pesan', rC.hasil)
  cek(rC.hasil?.pesan === PESAN_NOMOR, `pesan: "${rC.hasil?.pesan}"`, rC.hasil)
  const waFormatLain = `+62 ${kB.whatsapp.slice(1, 4)}-${kB.whatsapp.slice(4, 8)}-${kB.whatsapp.slice(8)}`
  const rC2 = await dariIp(IP.C, kiriman(s3, { whatsapp: waFormatLain }))
  cek(rC2.hasil?.kode === 'nomor_sudah_pesan', `format lain (${waFormatLain}) dianggap nomor yang sama`, rC2.hasil)
  cek(hitungUji() === sebelumWa, 'penolakan nomor tidak menambah baris orders')
  const rC3 = await dariIp(IP.C, kiriman(s4, { whatsapp: kB.whatsapp }))
  cek(rC3.hasil?.ok === true && rC3.hasil.pesanan.jamSlot === s4, `nomor sama di slot lain (${s4}) berhasil`, rC3.hasil)

  // 7. Yang disimpan hash IP, bukan IP mentah.
  const sumberA = sql(`select distinct sumber_kirim from public.orders where kunci_kirim in (${kA
    .map((k) => `'${k.kunci}'`)
    .join(',')})`)
  cek(sumberA === hashIp(IP.A), 'sumber_kirim = SHA-256 IP A (bukan IP mentah)', sumberA)
  cek(sql(`select count(*) from public.orders where sumber_kirim like '%${blok}%'`) === '0',
    'tidak ada IP mentah di kolom sumber_kirim')

  // 8. Request tanpa cf-connecting-ip tetap punya sumber (bucket tanpa-ip di
  //    dev, 127.0.0.1 dari miniflare di preview), tidak pernah null.
  const kTanpa = kiriman(s4)
  const rTanpa = await panggil(ID, [kTanpa])
  if (rTanpa.hasil?.ok === true) {
    cek(sql(`select sumber_kirim is not null from public.orders where kunci_kirim = '${kTanpa.kunci}'`) === 't',
      'request tanpa header IP tetap tercatat dengan sumber (tidak null)')
  } else {
    cek(rTanpa.hasil?.kode === 'terlalu_sering',
      'request tanpa header IP: bucket bersama sudah penuh (terlalu_sering), bukan error lain', rTanpa.hasil)
  }

  // 9. Memanggil create_order langsung lewat REST dengan publishable key ditolak.
  if (SUPABASE_URL && PUBLISHABLE) {
    const res = await fetch(`${SUPABASE_URL}/rest/v1/rpc/create_order`, {
      method: 'POST',
      headers: { apikey: PUBLISHABLE, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        p_jam_slot: s4,
        p_nama: 'Uji Anti Spam REST',
        p_nomor_whatsapp: '081277099999',
        p_items: [{ menu_item_id: kopi, jumlah: 1 }],
      }),
    })
    const j = await res.json().catch(() => null)
    cek(res.status >= 400 && j?.code === '42501', `REST create_order dengan publishable key ditolak (HTTP ${res.status} ${j?.code})`, j)
  } else {
    console.log('LEWAT  cek REST langsung (jalankan dengan --env-file=.env.local)')
  }
} finally {
  pulihkanJam()
  bersihkan()
}

const def = sql(`select prosrc from pg_proc where proname = 'sekarang_wib'`)
cek(def.includes("now() at time zone 'Asia/Jakarta'") && !def.includes('interval'), 'sekarang_wib() kembali ke jam asli', def)
cek(hitungUji() === 0, 'pesanan uji sudah dihapus')

console.log(gagal ? `\n${gagal} cek gagal.` : '\nSemua cek lolos.')
process.exit(gagal ? 1 : 0)
