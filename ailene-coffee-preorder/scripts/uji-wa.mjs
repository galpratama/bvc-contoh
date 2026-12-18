// Uji item 20: nomor WhatsApp di kartu /admin adalah link wa.me ke nomor yang
// benar, untuk pesanan yang nomornya diinput sebagai 08…, 628…, dan +62 812-…
// Dijalankan terhadap server yang sedang jalan (npm run dev atau npm run preview):
//   PATH=$HOME/.local/bin:$PATH BASE_URL=http://localhost:3000 \
//     node --env-file=.env.local scripts/uji-wa.mjs
//
// Butuh SUPABASE_SECRET_KEY (ada di .env.local) untuk admin dan user non-admin
// sementara. Pesanan uji (nama "Uji WA …") di-seed lewat psql dengan nomor
// mentah, sehingga trigger normalisasi (item 12) ikut teruji. Semua dihapus di
// akhir, juga saat error atau Ctrl+C. Tidak menghubungi wa.me.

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

// --- Akun sementara (sama dengan uji-daftar-pesanan.mjs) -------------------------------------------------------------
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
  sql(`delete from public.orders where nama_pelanggan like 'Uji WA%'`)
}
async function bersihkan() {
  bersihkanPesanan()
  for (const id of akun.splice(0)) {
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
function seed({ jam, nama, waMentah }) {
  const nomor = `W-${randomBytes(3).toString('hex')}`
  const m = menu[0]
  return sql(`
    with o as (
      insert into public.orders (nomor_pesanan, tanggal_ambil, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
      values ('${nomor}', ${HARI_INI}, '${jam}', '${nama}', '${waMentah}', ${m.harga})
      returning id
    ), i as (
      insert into public.order_items (order_id, menu_item_id, jumlah, harga_saat_pesan)
      select o.id, ${m.id}, 1, ${m.harga} from o
    )
    select id from o`).split('\n')[0]
}

// Tiga nomor acak berbeda, masing-masing ditulis dalam format input berbeda.
const digit = () => String(Math.floor(Math.random() * 1e8)).padStart(8, '0')
const kasus = [
  { label: '08…', buat: (d) => `0812${d}`, harap: (d) => `62812${d}` },
  { label: '628…', buat: (d) => `62813${d}`, harap: (d) => `62813${d}` },
  { label: '+62 8xx-…', buat: (d) => `+62 857-${d.slice(0, 4)}-${d.slice(4)}`, harap: (d) => `62857${d}` },
].map((k) => {
  const d = digit()
  return { ...k, mentah: k.buat(d), harapDb: k.harap(d) }
})

const attr = (tag, nama) => new RegExp(`\\s${nama}="([^"]*)"`).exec(tag)?.[1]

try {
  const jam = slotLega(HARI_INI, kasus.length)
  for (const [n, k] of kasus.entries()) k.id = seed({ jam, nama: `Uji WA ${n + 1}`, waMentah: k.mentah })

  // Tanpa login: tidak ada daftar, apalagi link.
  const anon = await get('/admin')
  cek(anon.res.status === 307 && lokasi(anon.res) === '/login', 'tanpa login: /admin -> 307 /login', anon.res.status)
  cek(!anon.html.includes('wa.me'), 'tanpa login: tidak ada link wa.me')

  // Non-admin: tidak melihat link wa.me (RLS + cek is_admin item 5/6).
  const biasa = await buatUser('uji-wa-biasa', false)
  const jarBiasa = await login(biasa.email, biasa.password)
  const halBiasa = await get('/admin', jarBiasa)
  cek(!halBiasa.html.includes('wa.me') && !halBiasa.html.includes('data-pesanan'), 'non-admin: tidak ada kartu maupun link wa.me')

  const admin = await buatUser('uji-wa-admin', true)
  const jar = await login(admin.email, admin.password)
  const { res, html } = await get('/admin', jar)
  cek(res.status === 200, '/admin sebagai admin -> 200', res.status)
  const k = kartu(html)

  for (const c of kasus) {
    const db = sql(`select nomor_whatsapp from public.orders where id = '${c.id}'`)
    cek(db === c.harapDb, `[${c.label}] input "${c.mentah}" tersimpan ${c.harapDb}`, db)

    const kar = k.find((x) => x.id === c.id)
    cek(!!kar, `[${c.label}] kartu tampil`)
    const tag = /<a\b[^>]*\sdata-wa[^>]*>/.exec(kar?.html ?? '')?.[0] ?? ''
    cek(!!tag, `[${c.label}] nomor WA berupa <a data-wa>`, kar?.html.match(/data-wa[\s\S]{0,200}/)?.[0])
    const href = attr(tag, 'href')
    cek(href === `https://wa.me/${db}`, `[${c.label}] href = https://wa.me/${db} (nomor dari database)`, href)
    cek(/^https:\/\/wa\.me\/628\d{8,11}$/.test(href ?? ''), `[${c.label}] href hanya digit 628…, tanpa +, spasi, strip, atau query`, href)
    cek(attr(tag, 'target') === '_blank', `[${c.label}] target="_blank"`)
    const rel = attr(tag, 'rel') ?? ''
    cek(rel.includes('noopener') && rel.includes('noreferrer'), `[${c.label}] rel="noopener noreferrer"`, rel)
    cek((attr(tag, 'aria-label') ?? '').startsWith(`Chat WhatsApp Uji WA`), `[${c.label}] aria-label menyebut nama pelanggan`, attr(tag, 'aria-label'))
    cek(/min-h-11/.test(attr(tag, 'class') ?? ''), `[${c.label}] area ketuk min-h-11 (44px)`)
    const tampil = db.replace(/^62(8\d{2})(\d{4})(\d{1,5})$/, '+62 $1-$2-$3')
    cek(kar?.teks.includes(`${tampil} Chat WA`), `[${c.label}] teks link "${tampil} Chat WA"`, kar?.teks)
  }

  // Tiap link wa.me di halaman milik salah satu kartu (tidak ada link liar).
  const semua = [...html.matchAll(/href="(https:\/\/wa\.me\/[^"]*)"/g)].map((m) => m[1])
  const nKartu = k.length
  cek(semua.length === nKartu, `jumlah link wa.me (${semua.length}) = jumlah kartu (${nKartu})`)
} catch (e) {
  cek(false, 'script berjalan tanpa error', e.stack ?? String(e))
} finally {
  await bersihkan()
  cek(sql(`select count(*) from public.orders where nama_pelanggan like 'Uji WA%'`) === '0', 'pesanan uji terhapus')
  cek(sql(`select count(*) from auth.users where email like 'uji-wa-%@example.test'`) === '0', 'user uji terhapus')
}

console.log(gagal ? `\n${gagal} cek GAGAL` : '\nSemua cek lolos')
process.exit(gagal ? 1 : 0)
