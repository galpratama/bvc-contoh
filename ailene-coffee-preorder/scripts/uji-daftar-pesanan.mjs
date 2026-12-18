// Uji item 17: daftar pesanan hari ini di /admin, terhadap server yang sedang
// jalan (npm run dev atau npm run preview), dicocokkan dengan database lewat psql.
//   PATH=$HOME/.local/bin:$PATH BASE_URL=http://localhost:3000 \
//     node --env-file=.env.local scripts/uji-daftar-pesanan.mjs
//
// Butuh SUPABASE_SECRET_KEY (ada di .env.local) untuk membuat admin dan user
// non-admin sementara. Keduanya dihapus di akhir. Pesanan uji (nama
// "Uji Daftar …") di-seed langsung lewat psql untuk hari ini, kemarin, dan
// besok (WIB), lalu dihapus di akhir, juga saat error atau Ctrl+C.

import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const base = process.env.BASE_URL ?? 'http://localhost:3000'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const secret = process.env.SUPABASE_SECRET_KEY
const CONTAINER = 'supabase_db_ailene-coffee-preorder'
if (!url || !secret) {
  console.error('Isi NEXT_PUBLIC_SUPABASE_URL dan SUPABASE_SECRET_KEY (node --env-file=.env.local).')
  process.exit(1)
}

let gagal = 0
function cek(kondisi, pesan, detail) {
  console.log(`${kondisi ? 'LOLOS' : 'GAGAL'}  ${pesan}`)
  if (!kondisi) {
    gagal++
    if (detail !== undefined) console.log('       ', typeof detail === 'string' ? detail : JSON.stringify(detail))
  }
}

function sql(q) {
  return execFileSync('docker', ['exec', CONTAINER, 'psql', '-U', 'postgres', '-v', 'ON_ERROR_STOP=1', '-tAc', q], {
    encoding: 'utf8',
  }).trim()
}
function baris(q) {
  const o = sql(q)
  return o ? o.split('\n').map((l) => l.split('|')) : []
}

// --- Cookie jar dan form (sama dengan uji-login.mjs) --------------------------
class Jar {
  map = new Map()
  simpan(res) {
    for (const c of res.headers.getSetCookie()) {
      const [pasangan, ...atribut] = c.split(';')
      const i = pasangan.indexOf('=')
      const nama = pasangan.slice(0, i).trim()
      const nilai = pasangan.slice(i + 1)
      const maxAge = atribut.find((a) => /^\s*max-age=/i.test(a))
      if (!nilai || (maxAge && Number(maxAge.split('=')[1]) <= 0)) this.map.delete(nama)
      else this.map.set(nama, nilai)
    }
  }
  header() {
    return [...this.map].map(([n, v]) => `${n}=${v}`).join('; ')
  }
}

async function get(path, jar) {
  const res = await fetch(base + path, { redirect: 'manual', headers: { cookie: jar?.header() ?? '' } })
  jar?.simpan(res)
  return { res, html: await res.text() }
}

const entitas = (s) =>
  s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

async function login(email, password) {
  const jar = new Jar()
  const { html } = await get('/login', jar)
  const form = [...html.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)].find((m) => m[0].includes('name="email"'))
  if (!form) throw new Error('form login tidak ditemukan')
  const fd = new FormData()
  for (const m of form[1].matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?\/?>/g)) {
    fd.append(entitas(m[1]), entitas(m[2] ?? ''))
  }
  fd.append('email', email)
  fd.append('password', password)
  const res = await fetch(base + '/login', { method: 'POST', body: fd, redirect: 'manual', headers: { cookie: jar.header() } })
  jar.simpan(res)
  if (res.status !== 303) throw new Error(`login ${email} gagal: HTTP ${res.status}`)
  return jar
}

const lokasi = (res) => (res.headers.get('location') ? new URL(res.headers.get('location'), base).pathname : '')

// Teks yang terlihat: tag dan komentar React (<!-- -->) dibuang, entitas dibaca, spasi dirapatkan.
const teks = (html) =>
  entitas(html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()

/** Potongan HTML <article data-pesanan …>…</article> per data-id, sesuai urutan di halaman. */
function kartu(html) {
  return [...html.matchAll(/<article[^>]*data-pesanan[^>]*>[\s\S]*?<\/article>/g)].map((m) => ({
    id: /data-id="([^"]+)"/.exec(m[0])?.[1],
    status: /data-status="([^"]+)"/.exec(m[0])?.[1],
    html: m[0],
    teks: teks(m[0]),
  }))
}

const rupiah = (n) => `Rp${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
const waTampil = (n) => n.replace(/^62(8\d{2})(\d{4})(\d{1,5})$/, '+62 $1-$2-$3')
const LABEL = { baru: 'Baru', disiapkan: 'Disiapkan', selesai: 'Selesai' }

// --- Akun sementara -------------------------------------------------------------
const adminApi = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
const akun = []
async function buatUser(awalan, admin) {
  const email = `${awalan}-${Date.now()}-${randomBytes(3).toString('hex')}@example.test`
  const password = `Uji-${randomBytes(9).toString('base64url')}A1!`
  const { data, error } = await adminApi.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw new Error(`membuat user ${awalan}: ${error.message}`)
  akun.push(data.user.id)
  if (admin) sql(`insert into public.admin_users (user_id) values ('${data.user.id}')`)
  return { email, password }
}

function bersihkanPesanan() {
  sql(`delete from public.orders where nama_pelanggan like 'Uji Daftar%'`)
}
async function bersihkan() {
  bersihkanPesanan()
  for (const id of akun.splice(0)) {
    // deleteUser mengembalikan error, tidak melempar. Kalau gagal, coba
    // lewat psql supaya user uji tidak tertinggal, lalu laporkan.
    const { error } = await adminApi.auth.admin.deleteUser(id)
    if (error) {
      console.log(`       deleteUser ${id}: ${error.message}; dihapus lewat psql`)
      sql(`delete from auth.users where id = '${id}'`)
    }
  }
}
for (const sinyal of ['SIGINT', 'SIGTERM']) {
  process.on(sinyal, async () => {
    try {
      await bersihkan()
    } finally {
      process.exit(130)
    }
  })
}

// --- Seed ------------------------------------------------------------------------
const HARI_INI = `(now() at time zone 'Asia/Jakarta')::date`

/** Slot (dari daftar kandidat) yang masih punya ruang `butuh` pesanan pada tanggal itu. */
function slotLega(tanggalSql, butuh, kecuali = []) {
  const terisi = Object.fromEntries(
    baris(`select to_char(jam_slot,'HH24:MI'), count(*) from public.orders where tanggal_ambil = ${tanggalSql} group by 1`)
      .map(([j, n]) => [j, Number(n)])
  )
  const semua = []
  for (let m = 7 * 60; m <= 10 * 60 + 45; m += 15) semua.push(`${String(m / 60 | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`)
  const cocok = semua.filter((j) => !kecuali.includes(j) && 5 - (terisi[j] ?? 0) >= butuh)
  if (!cocok.length) throw new Error(`tidak ada slot dengan ruang ${butuh} pesanan`)
  return cocok[Math.floor(Math.random() * cocok.length)]
}

const menu = baris(`select id, nama, harga from public.menu_items order by id`).map(([id, nama, harga]) => ({
  id: Number(id), nama, harga: Number(harga),
}))
let nomorUrut = 0
function seed({ tanggalSql, jam, nama, wa, status = 'baru', dibuat, items }) {
  const total = items.reduce((t, [i, j]) => t + menu[i].harga * j, 0)
  const nomor = `U-${randomBytes(3).toString('hex')}${++nomorUrut}`
  const esc = (s) => s.replace(/'/g, "''")
  const id = sql(`
    with o as (
      insert into public.orders (nomor_pesanan, tanggal_ambil, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga, status, dibuat_pada)
      values ('${nomor}', ${tanggalSql}, '${jam}', '${esc(nama)}', '${wa}', ${total}, '${status}', ${dibuat})
      returning id
    ), i as (
      insert into public.order_items (order_id, menu_item_id, jumlah, harga_saat_pesan)
      select o.id, v.m, v.j, v.h from o, (values ${items.map(([i, j]) => `(${menu[i].id}, ${j}, ${menu[i].harga})`).join(', ')}) v(m, j, h)
    )
    select id from o`).split('\n')[0]
  return { id, nomor, jam, nama, wa, status, total, items: items.map(([i, j]) => ({ nama: menu[i].nama, jumlah: j, harga: menu[i].harga })) }
}

const waAcak = () => `6281${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`

try {
  // Slot bersama: dua pesanan hari ini, sengaja di-insert dengan dibuat_pada
  // terbalik (yang di-insert dulu dibuat lebih belakangan).
  const slotSama = slotLega(HARI_INI, 2)
  const slotLain1 = slotLega(HARI_INI, 1, [slotSama])
  const slotLain2 = slotLega(HARI_INI, 1, [slotSama, slotLain1])
  const kemarin = `${HARI_INI} - 1`
  const besok = `${HARI_INI} + 1`

  const hariIni = [
    seed({ tanggalSql: HARI_INI, jam: slotSama, nama: 'Uji Daftar Belakangan', wa: waAcak(), dibuat: `now() - interval '1 minute'`, items: [[0, 2], [1, 1]] }),
    seed({ tanggalSql: HARI_INI, jam: slotSama, nama: 'Uji Daftar Duluan', wa: waAcak(), status: 'disiapkan', dibuat: `now() - interval '9 minutes'`, items: [[3, 1]] }),
    seed({ tanggalSql: HARI_INI, jam: slotLain1, nama: 'Uji Daftar <b>Nama</b> & "Panjang" Sekali Untuk Cek Pembungkus Kartu Di Layar HP', wa: '628123456789', status: 'selesai', dibuat: `now() - interval '20 minutes'`, items: [[5, 3], [6, 1], [2, 1]] }),
    seed({ tanggalSql: HARI_INI, jam: slotLain2, nama: "Uji Daftar O'Brien", wa: waAcak(), dibuat: `now() - interval '3 minutes'`, items: [[4, 1]] }),
  ]
  const bukanHariIni = [
    seed({ tanggalSql: kemarin, jam: slotSama, nama: 'Uji Daftar Kemarin 1', wa: waAcak(), dibuat: `now() - interval '1 day'`, items: [[0, 1]] }),
    seed({ tanggalSql: kemarin, jam: slotLega(kemarin, 1), nama: 'Uji Daftar Kemarin 2', wa: waAcak(), status: 'selesai', dibuat: `now() - interval '1 day 2 hours'`, items: [[1, 2]] }),
    seed({ tanggalSql: besok, jam: slotLega(besok, 1), nama: 'Uji Daftar Besok', wa: waAcak(), dibuat: `now()`, items: [[2, 1]] }),
  ]
  console.log(`seed: ${hariIni.length} pesanan hari ini (slot sama ${slotSama}), ${bukanHariIni.length} kemarin/besok`)

  // --- Tanpa login / non-admin ------------------------------------------------------
  {
    const { res, html } = await get('/admin')
    cek(res.status === 307 && lokasi(res) === '/login' && !html.includes('Uji Daftar'),
      'tanpa login: /admin diarahkan ke /login tanpa data pesanan', `HTTP ${res.status} ${lokasi(res)}`)

    const u = await buatUser('uji-daftar-bukan-admin', false)
    const { html: h2 } = await get('/admin', await login(u.email, u.password))
    cek(h2.includes('Akun ini tidak punya akses') && !h2.includes('data-pesanan') && !h2.includes('Uji Daftar'),
      'user non-admin: tidak ada kartu pesanan maupun nama pelanggan')
  }

  // --- Admin -----------------------------------------------------------------------
  const a = await buatUser('uji-daftar-admin', true)
  const jar = await login(a.email, a.password)
  const { res, html } = await get('/admin', jar)
  cek(res.status === 200 && html.includes('Pesanan hari ini'), 'admin: /admin = 200', `HTTP ${res.status}`)
  cek(!/cache-control:\s*public/i.test(`cache-control: ${res.headers.get('cache-control')}`),
    'admin: respons tidak di-cache publik', res.headers.get('cache-control'))

  const tanggalTampil = teks(/<p data-tanggal[^>]*>[\s\S]*?<\/p>/.exec(html)?.[0] ?? '')
  const [th, bl, tg] = sql(`select ${HARI_INI}`).split('-').map(Number)
  const BULAN = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember']
  cek(tanggalTampil.endsWith(`${tg} ${BULAN[bl - 1]} ${th}`), 'tanggal di judul = tanggal hari ini WIB dari database', tanggalTampil)

  const k = kartu(html)
  const urutanDb = sql(`select id from public.orders where tanggal_ambil = ${HARI_INI} order by jam_slot, dibuat_pada, id`).split('\n').filter(Boolean)
  cek(JSON.stringify(k.map((x) => x.id)) === JSON.stringify(urutanDb),
    `hanya pesanan hari ini, urut jam ambil lalu waktu dibuat (${urutanDb.length} pesanan)`, { html: k.map((x) => x.id), db: urutanDb })

  for (const p of bukanHariIni) {
    cek(!html.includes(p.id) && !html.includes(p.nama), `${p.nama} (bukan hari ini) tidak tampil`)
  }

  const posisi = (id) => k.findIndex((x) => x.id === id)
  const [belakangan, duluan] = hariIni
  cek(posisi(duluan.id) >= 0 && posisi(duluan.id) < posisi(belakangan.id),
    `slot sama ${slotSama}: yang dibuat lebih dulu tampil di atas walaupun di-insert belakangan`)

  // Semua field R-3 cocok dengan database (dibaca ulang lewat psql, bukan dari seed).
  for (const p of hariIni) {
    const [nomor, jam, nama, wa, total, status, dipesan] = baris(`
      select nomor_pesanan, to_char(jam_slot,'HH24.MI'), nama_pelanggan, nomor_whatsapp, total_harga, status,
             to_char(dibuat_pada at time zone 'Asia/Jakarta','HH24.MI')
      from public.orders where id = '${p.id}'`)[0]
    const items = baris(`
      select oi.jumlah, m.nama, oi.jumlah * oi.harga_saat_pesan from public.order_items oi
      join public.menu_items m on m.id = oi.menu_item_id where oi.order_id = '${p.id}' order by oi.id`)
    const c = k.find((x) => x.id === p.id)
    if (!c) {
      cek(false, `${p.nama}: kartu tampil`)
      continue
    }
    const t = c.teks
    const harus = [
      ['nomor', nomor],
      ['jam ambil', `Ambil ${jam}`],
      ['nama', nama],
      ['WhatsApp', waTampil(wa)],
      ['total', `Total ${rupiah(Number(total))}`],
      ['label status', LABEL[status]],
      ['dipesan', `dipesan ${dipesan}`],
      ...items.map(([j, n, sub]) => [`item ${n}`, `${j}× ${n} ${rupiah(Number(sub))}`]),
    ]
    const hilang = harus.filter(([, v]) => !t.includes(v))
    cek(hilang.length === 0 && c.status === status,
      `${p.nomor} (${status}, ${items.length} item): semua field R-3 cocok dengan database`, { hilang, teks: t })
    const jumlahLi = (c.html.match(/<li[^>]*\sdata-item[=\s>]/g) ?? []).length
    cek(jumlahLi === items.length, `${p.nomor}: jumlah baris item = ${items.length}`, jumlahLi)
  }

  // Nama dengan HTML di-escape, bukan dirender sebagai tag.
  cek(html.includes('Uji Daftar &lt;b&gt;Nama&lt;/b&gt;') && !html.includes('<b>Nama</b>'), 'nama berisi tag HTML di-escape')
  // Kartu nama panjang memakai pembungkus (tidak memaksa scroll horizontal).
  const panjang = k.find((x) => x.id === hariIni[2].id)
  cek(/data-nama[^>]*class="[^"]*break-words/.test(panjang?.html ?? '') || /class="[^"]*break-words[^"]*"[^>]*data-nama/.test(panjang?.html ?? ''),
    'nama panjang memakai break-words')
  cek(/grid-cols-1[^"]*md:grid-cols-2/.test(html), 'layout: 1 kolom di HP, 2 kolom mulai lebar tablet (md)')

  // Judul slot berisi jumlah pesanan yang benar.
  const nSlotSama = Number(sql(`select count(*) from public.orders where tanggal_ambil = ${HARI_INI} and jam_slot = '${slotSama}'`))
  const sec = new RegExp(`<section[^>]*data-slot="${slotSama}"[^>]*>[\\s\\S]*?</section>`).exec(html)?.[0] ?? ''
  cek(teks(sec).startsWith(`${slotSama.replace(':', '.')} · ${nSlotSama} pesanan`), `judul slot ${slotSama} = ${nSlotSama} pesanan`, teks(sec).slice(0, 40))

  // Ringkasan per status.
  const perStatus = Object.fromEntries(baris(`select status, count(*) from public.orders where tanggal_ambil = ${HARI_INI} group by 1`))
  const ringkas = teks(/<p data-ringkasan[^>]*>[\s\S]*?<\/p>/.exec(html)?.[0] ?? '')
  const harapRingkas = `${urutanDb.length} pesanan Baru: ${perStatus.baru ?? 0} Disiapkan: ${perStatus.disiapkan ?? 0} Selesai: ${perStatus.selesai ?? 0}`
  cek(ringkas === harapRingkas, 'ringkasan jumlah per status cocok dengan database', { ringkas, harapRingkas })

  // Setelah pesanan uji dihapus: kalau hari ini kosong, tampil pesan kosong.
  bersihkanPesanan()
  const sisa = Number(sql(`select count(*) from public.orders where tanggal_ambil = ${HARI_INI}`))
  const setelah = await get('/admin', jar)
  if (sisa === 0) {
    cek(setelah.html.includes('Belum ada pesanan untuk hari ini.') && !setelah.html.includes('data-pesanan'),
      'tanpa pesanan hari ini: tampil "Belum ada pesanan untuk hari ini."')
  } else {
    console.log(`LEWAT  pesan kosong (masih ada ${sisa} pesanan lain hari ini)`)
  }
} catch (e) {
  cek(false, 'script berjalan tanpa error', e.stack ?? String(e))
} finally {
  await bersihkan()
  cek(sql(`select count(*) from public.orders where nama_pelanggan like 'Uji Daftar%'`) === '0', 'pesanan uji terhapus')
  cek(sql(`select count(*) from auth.users where email like 'uji-daftar-%@example.test'`) === '0', 'user uji terhapus')
}

console.log(gagal ? `\n${gagal} cek GAGAL` : '\nSemua cek lolos')
process.exit(gagal ? 1 : 0)
