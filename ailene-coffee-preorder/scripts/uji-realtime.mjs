// Uji item 19: pesanan baru muncul otomatis (Supabase Realtime) + tidak bocor.
//   PATH=$HOME/.local/bin:$PATH BASE_URL=http://localhost:3000 \
//     node --env-file=.env.local scripts/uji-realtime.mjs
//
// Bagian 1 (Realtime, tanpa server Next): tiga subscriber WebSocket dari Node
// (anon, user non-admin, admin) berlangganan postgres_changes `*` di orders.
// Pesanan di-seed lewat psql, lalu status diubah. Admin harus menerima INSERT
// dan UPDATE; anon dan non-admin tidak boleh menerima event apa pun.
//
// Bagian 2 (HTTP, butuh npm run dev / npm run preview di BASE_URL): /admin
// memuat komponen pembaruan otomatis (data-realtime), kartu Baru bertanda
// mencolok, dan pesanan yang masuk setelah halaman dimuat ikut tampil saat
// halaman diminta ulang (yang dilakukan router.refresh di browser).
// Lewati bagian 2 dengan TANPA_HTTP=1.
//
// Butuh SUPABASE_SECRET_KEY (ada di .env.local) untuk membuat admin dan user
// non-admin sementara. Semua data uji dihapus di akhir, juga saat error/Ctrl+C.

import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'
import { createBrowserClient } from '@supabase/ssr'

const base = process.env.BASE_URL ?? 'http://localhost:3000'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const secret = process.env.SUPABASE_SECRET_KEY
const tanpaHttp = process.env.TANPA_HTTP === '1'
const CONTAINER = 'supabase_db_ailene-coffee-preorder'
const TUNGGU_MS = 5000
if (!url || !key || !secret) {
  console.error('Isi NEXT_PUBLIC_SUPABASE_URL, NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY, dan SUPABASE_SECRET_KEY (node --env-file=.env.local).')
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

const tidur = (ms) => new Promise((r) => setTimeout(r, ms))

// --- Akun sementara ----------------------------------------------------------------
const adminApi = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
const akun = []
const klien = []
async function buatUser(awalan, admin) {
  const email = `${awalan}-${Date.now()}-${randomBytes(3).toString('hex')}@example.test`
  const password = `Uji-${randomBytes(9).toString('base64url')}A1!`
  const { data, error } = await adminApi.auth.admin.createUser({ email, password, email_confirm: true })
  if (error) throw new Error(`membuat user ${awalan}: ${error.message}`)
  akun.push(data.user.id)
  if (admin) sql(`insert into public.admin_users (user_id) values ('${data.user.id}')`)
  return { email, password }
}

async function bersihkan() {
  for (const sb of klien.splice(0)) await sb.removeAllChannels().catch(() => {})
  sql(`delete from public.orders where nama_pelanggan like 'Uji Realtime%'`)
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

// --- Seed ----------------------------------------------------------------------------
const HARI_INI = `(now() at time zone 'Asia/Jakarta')::date`
const tanggal = sql(`select ${HARI_INI}`)

function slotLega(butuh) {
  const terisi = Object.fromEntries(
    sql(`select to_char(jam_slot,'HH24:MI'), count(*) from public.orders where tanggal_ambil = ${HARI_INI} group by 1`)
      .split('\n').filter(Boolean).map((l) => l.split('|')).map(([j, n]) => [j, Number(n)])
  )
  for (let m = 7 * 60; m <= 10 * 60 + 45; m += 15) {
    const j = `${String((m / 60) | 0).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`
    if (5 - (terisi[j] ?? 0) >= butuh) return j
  }
  throw new Error(`tidak ada slot dengan ruang ${butuh} pesanan`)
}

const menu = sql(`select id, harga from public.menu_items order by id limit 1`).split('|').map(Number)
function seed(nama, jam) {
  const wa = `6281${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`
  return sql(`
    with o as (
      insert into public.orders (nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga)
      values ('R-${randomBytes(3).toString('hex')}', '${jam}', '${nama}', '${wa}', ${menu[1]})
      returning id
    ), i as (
      insert into public.order_items (order_id, menu_item_id, jumlah, harga_saat_pesan)
      select o.id, ${menu[0]}, 1, ${menu[1]} from o
    )
    select id from o`).split('\n')[0]
}

// --- Subscriber ----------------------------------------------------------------------
/** Klien yang berlangganan semua event orders; event dikumpulkan di .event. */
async function subscriber(nama, kredensial) {
  const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  klien.push(sb)
  if (kredensial) {
    const { error } = await sb.auth.signInWithPassword(kredensial)
    if (error) throw new Error(`login ${nama}: ${error.message}`)
  }
  const event = []
  await new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error(`subscribe ${nama}: timeout`)), 10000)
    sb.channel(`uji-${nama}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'orders' }, (p) => event.push(p))
      .subscribe((status, err) => {
        if (status === 'SUBSCRIBED') {
          clearTimeout(t)
          resolve()
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          clearTimeout(t)
          reject(new Error(`subscribe ${nama}: ${status} ${err?.message ?? ''}`))
        }
      })
  })
  return { nama, event }
}

/** Tunggu sampai `syarat()` true atau batas waktu habis. */
async function tunggu(syarat, ms = TUNGGU_MS) {
  const akhir = Date.now() + ms
  while (Date.now() < akhir) {
    if (syarat()) return true
    await tidur(100)
  }
  return syarat()
}

const milik = (sub, id, tipe) => sub.event.filter((e) => (e.new?.id ?? e.old?.id) === id && (!tipe || e.eventType === tipe))

// --- HTTP ----------------------------------------------------------------------------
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
const hidden = (formHtml) =>
  [...formHtml.matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?\/?>/g)].map((m) => [entitas(m[1]), entitas(m[2] ?? '')])
async function login(email, password) {
  const jar = new Jar()
  const { html } = await get('/login', jar)
  const form = [...html.matchAll(/<form[^>]*>[\s\S]*?<\/form>/g)].find((m) => m[0].includes('name="email"'))
  if (!form) throw new Error('form login tidak ditemukan')
  const fd = new FormData()
  for (const [n, v] of hidden(form[0])) fd.append(n, v)
  fd.append('email', email)
  fd.append('password', password)
  const res = await fetch(base + '/login', { method: 'POST', body: fd, redirect: 'manual', headers: { cookie: jar.header() } })
  jar.simpan(res)
  if (res.status !== 303) throw new Error(`login ${email} gagal: HTTP ${res.status}`)
  jar.setCookieLogin = res.headers.getSetCookie()
  return jar
}
const kartuIds = (html) => [...html.matchAll(/<article[^>]*data-pesanan[^>]*data-id="([^"]+)"/g)].map((m) => m[1])
const kartuHtml = (html, id) =>
  [...html.matchAll(/<article[^>]*data-pesanan[^>]*>[\s\S]*?<\/article>/g)].find((x) => x[0].includes(`data-id="${id}"`))?.[0] ?? null

try {
  const slot = slotLega(3)
  const a = await buatUser('uji-realtime-admin', true)
  const u = await buatUser('uji-realtime-bukan-admin', false)

  // --- Bagian 1: Realtime ---------------------------------------------------------
  const [anon, bukanAdmin, admin] = await Promise.all([
    subscriber('anon', null),
    subscriber('bukan-admin', u),
    subscriber('admin', a),
  ])
  cek(true, 'anon, non-admin, dan admin berhasil subscribe ke orders')
  // Beri waktu Realtime mendaftarkan subscription di sisi server.
  await tidur(1000)

  const id1 = seed('Uji Realtime Satu', slot)
  const dapatInsert = await tunggu(() => milik(admin, id1, 'INSERT').length > 0)
  const ev = milik(admin, id1, 'INSERT')[0]
  cek(dapatInsert, `admin menerima INSERT pesanan baru dalam ${TUNGGU_MS / 1000} detik`)
  cek(ev?.new?.nama_pelanggan === 'Uji Realtime Satu' && ev?.new?.tanggal_ambil === tanggal && ev?.new?.status === 'baru',
    'payload INSERT admin cocok dengan database (nama, tanggal hari ini WIB, status baru)', ev?.new)

  sql(`update public.orders set status = 'disiapkan' where id = '${id1}'`)
  cek(await tunggu(() => milik(admin, id1, 'UPDATE').some((e) => e.new?.status === 'disiapkan')),
    'admin menerima UPDATE status baru -> disiapkan')

  // Filter tanggal_ambil seperti yang dipakai komponen /admin.
  {
    const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    klien.push(sb)
    await sb.auth.signInWithPassword(a)
    const ev2 = []
    await new Promise((resolve, reject) => {
      sb.channel('uji-filter')
        .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders', filter: `tanggal_ambil=eq.${tanggal}` }, (p) => ev2.push(p))
        .subscribe((s) => (s === 'SUBSCRIBED' ? resolve() : s === 'CHANNEL_ERROR' || s === 'TIMED_OUT' ? reject(new Error(s)) : null))
    })
    await tidur(1000)
    const id2 = seed('Uji Realtime Dua', slot)
    cek(await tunggu(() => ev2.some((e) => e.new?.id === id2)), 'admin dengan filter tanggal_ambil=eq.<hari ini> menerima INSERT')
  }

  // Tunggu penuh supaya event yang terlambat pun tertangkap.
  await tidur(TUNGGU_MS)
  cek(anon.event.length === 0, 'anon tidak menerima event apa pun', anon.event)
  cek(bukanAdmin.event.length === 0, 'user non-admin tidak menerima event apa pun', bukanAdmin.event)
  cek(!JSON.stringify([anon.event, bukanAdmin.event]).includes('Uji Realtime'), 'nama pelanggan tidak terkirim ke anon/non-admin')

  // --- Bagian 2: HTTP ---------------------------------------------------------------
  if (tanpaHttp) {
    console.log('(bagian HTTP dilewati: TANPA_HTTP=1)')
  } else {
    const jar = await login(a.email, a.password)
    // Klien browser (createBrowserClient) membaca sesi dari cookie untuk
    // login ke Realtime. Kalau cookie sesi HttpOnly, Realtime tersambung
    // sebagai anon dan diam-diam tidak menerima event apa pun.
    const sesi = jar.setCookieLogin.filter((c) => /^sb-[^=]*-auth-token(\.\d+)?=/.test(c) && !/max-age=0/i.test(c))
    cek(sesi.length > 0 && sesi.every((c) => !/;\s*httponly/i.test(c)),
      'cookie sesi bisa dibaca klien browser (tidak HttpOnly), jadi Realtime login sebagai admin', sesi.map((c) => c.split('=')[0]))
    // Klien seperti di browser (@supabase/ssr createBrowserClient), sesi
    // hanya dari cookie login /login, filter sama dengan komponen /admin.
    {
      const sb = createBrowserClient(url, key, {
        isSingleton: false,
        cookies: {
          getAll: () => [...jar.map].map(([name, value]) => ({ name, value: decodeURIComponent(value) })),
          setAll: () => {},
        },
      })
      klien.push(sb)
      const { data: s } = await sb.auth.getSession()
      const evB = []
      await new Promise((resolve, reject) => {
        sb.channel(`admin-orders-${tanggal}`)
          .on('postgres_changes', { event: 'INSERT', schema: 'public', table: 'orders', filter: `tanggal_ambil=eq.${tanggal}` }, (p) => evB.push(p))
          .subscribe((st) => (st === 'SUBSCRIBED' ? resolve() : st === 'CHANNEL_ERROR' || st === 'TIMED_OUT' ? reject(new Error(st)) : null))
      })
      await tidur(1000)
      const idB = seed('Uji Realtime Browser', slot)
      cek(!!s.session && (await tunggu(() => evB.some((e) => e.new?.id === idB))),
        'klien browser (createBrowserClient + cookie login) menerima INSERT sebagai admin', { sesi: !!s.session, event: evB.length })
    }
    const awal = await get('/admin', jar)
    cek(awal.res.status === 200 && /data-realtime="[^"]+"/.test(awal.html), '/admin memuat indikator pembaruan otomatis (data-realtime)')
    cek(/data-pembaruan-tanggal="(\d{4}-\d{2}-\d{2})"/.exec(awal.html)?.[1] === tanggal,
      'komponen pembaruan otomatis berlangganan tanggal hari ini (WIB)')

    const id3 = seed('Uji Realtime Tiga', slot)
    const ulang = await get('/admin', jar)
    const ids = kartuIds(ulang.html)
    const urutanDb = sql(`select id from public.orders where tanggal_ambil = ${HARI_INI} order by jam_slot, dibuat_pada, id`).split('\n')
    cek(ids.includes(id3) && !kartuIds(awal.html).includes(id3), 'pesanan yang masuk setelah /admin dimuat tampil saat dimuat ulang (router.refresh)')
    cek(JSON.stringify(ids) === JSON.stringify(urutanDb), 'pesanan baru berada di posisi yang benar (urutan = jam_slot, dibuat_pada, id)', { ids, urutanDb })

    const kBaru = kartuHtml(ulang.html, id3)
    const kSiap = kartuHtml(ulang.html, id1)
    cek(kBaru?.includes('data-status="baru"') && kBaru.includes('data-tanda-baru') && /ring-2/.test(kBaru),
      'kartu Baru punya penanda mencolok (ring-2 + titik data-tanda-baru)')
    cek(kSiap?.includes('data-status="disiapkan"') && !kSiap.includes('data-tanda-baru') && !/ring-2/.test(kSiap),
      'kartu Disiapkan tidak memakai penanda Baru')
  }
} catch (e) {
  cek(false, 'script berjalan tanpa error', e.stack ?? String(e))
} finally {
  await bersihkan()
  cek(sql(`select count(*) from public.orders where nama_pelanggan like 'Uji Realtime%'`) === '0', 'pesanan uji terhapus')
  cek(sql(`select count(*) from auth.users where email like 'uji-realtime-%@example.test'`) === '0', 'user uji terhapus')
}

console.log(gagal ? `\n${gagal} cek GAGAL` : '\nSemua cek lolos')
process.exit(gagal ? 1 : 0)
