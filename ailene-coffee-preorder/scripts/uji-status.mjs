// Uji item 18: ubah status pesanan (Baru -> Disiapkan -> Selesai) lewat HTTP,
// terhadap server yang sedang jalan (npm run dev atau npm run preview),
// dicocokkan dengan database lewat psql.
//   PATH=$HOME/.local/bin:$PATH BASE_URL=http://localhost:3000 \
//     node --env-file=.env.local scripts/uji-status.mjs
//
// Tanpa browser: form status dikirim seperti form tanpa JavaScript (hidden
// input $ACTION_* dari HTML /admin). Butuh SUPABASE_SECRET_KEY (ada di
// .env.local) untuk membuat admin dan user non-admin sementara. Pesanan uji
// (nama "Uji Status …") di-seed lewat psql. Semua dihapus di akhir, juga saat
// error atau Ctrl+C.

import { execFileSync } from 'node:child_process'
import { randomBytes } from 'node:crypto'
import { createClient } from '@supabase/supabase-js'

const base = process.env.BASE_URL ?? 'http://localhost:3000'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const secret = process.env.SUPABASE_SECRET_KEY
const CONTAINER = 'supabase_db_ailene-coffee-preorder'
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

// --- Cookie jar dan form (sama dengan uji-daftar-pesanan.mjs) -----------------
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

/** Hidden input sebuah form -> [[nama, nilai], …] (termasuk $ACTION_*). */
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
  return jar
}

const lokasi = (res) => (res.headers.get('location') ? new URL(res.headers.get('location'), base).pathname : '')
const teks = (html) =>
  entitas(html.replace(/<!--[\s\S]*?-->/g, '').replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim()

/** Kartu <article data-pesanan data-id=id> di HTML, atau null. */
function kartu(html, id) {
  const m = [...html.matchAll(/<article[^>]*data-pesanan[^>]*>[\s\S]*?<\/article>/g)].find((x) => x[0].includes(`data-id="${id}"`))
  if (!m) return null
  const form = /<form[^>]*data-form-status[^>]*>[\s\S]*?<\/form>/.exec(m[0])?.[0] ?? null
  return {
    status: /data-status="([^"]+)"/.exec(m[0])?.[1],
    html: m[0],
    teks: teks(m[0]),
    form: form ? hidden(form) : null,
    tombol: form ? teks(/<button[\s\S]*?<\/button>/.exec(form)?.[0] ?? '') : null,
  }
}

/** Kirim form status (hasil kartu().form) dengan field yang boleh ditimpa. */
async function kirimStatus(form, jar, timpa = {}) {
  const fd = new FormData()
  for (const [n, v] of form) fd.append(n, n in timpa ? timpa[n] : v)
  const res = await fetch(base + '/admin', { method: 'POST', body: fd, redirect: 'manual', headers: { cookie: jar?.header() ?? '' } })
  jar?.simpan(res)
  return { res, html: await res.text() }
}

const PESAN_BERUBAH = 'Status pesanan ini sudah berubah sebelumnya.'
const PESAN_TIDAK_VALID = 'Permintaan tidak valid.'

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

async function bersihkan() {
  sql(`delete from public.orders where nama_pelanggan like 'Uji Status%'`)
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
function seed(nama, jam, status = 'baru') {
  const wa = `6281${String(Math.floor(Math.random() * 1e9)).padStart(9, '0')}`
  return sql(`
    with o as (
      insert into public.orders (nomor_pesanan, jam_slot, nama_pelanggan, nomor_whatsapp, total_harga, status, diperbarui_pada)
      values ('S-${randomBytes(3).toString('hex')}', '${jam}', '${nama}', '${wa}', ${menu[1]}, '${status}', now() - interval '1 hour')
      returning id
    ), i as (
      insert into public.order_items (order_id, menu_item_id, jumlah, harga_saat_pesan)
      select o.id, ${menu[0]}, 1, ${menu[1]} from o
    )
    select id from o`).split('\n')[0]
}

/** [status, diperbarui_pada (mikrodetik epoch)] dari database. */
function dbStatus(id) {
  const [s, t] = sql(`select status, (extract(epoch from diperbarui_pada) * 1e6)::bigint from public.orders where id = '${id}'`).split('|')
  return { status: s, diperbarui: BigInt(t) }
}

try {
  const slot = slotLega(4)
  const idA = seed('Uji Status A', slot) // alur utama lewat tombol
  const idB = seed('Uji Status B', slot) // REST langsung, lompat/mundur
  const idC = seed('Uji Status C', slot) // ketukan ganda paralel
  const idD = seed('Uji Status D', slot) // tanpa login / non-admin
  console.log(`seed: 4 pesanan di slot ${slot}`)

  const a = await buatUser('uji-status-admin', true)
  const jar = await login(a.email, a.password)

  // --- Ketukan 1: Baru -> Disiapkan -------------------------------------------------
  const awal = await get('/admin', jar)
  const kA0 = kartu(awal.html, idA)
  cek(kA0?.status === 'baru' && kA0.tombol === 'Tandai Disiapkan' && kA0.form?.some(([n, v]) => n === 'dari' && v === 'baru'),
    'kartu Baru punya satu tombol "Tandai Disiapkan"', kA0 && { status: kA0.status, tombol: kA0.tombol })
  cek(kA0?.form?.some(([n]) => n.startsWith('$ACTION')), 'form status memuat hidden $ACTION_* (jalan tanpa JS)')
  const formLamaA = kA0.form
  const sebelum1 = dbStatus(idA)

  const t1 = await kirimStatus(formLamaA, jar)
  const sesudah1 = dbStatus(idA)
  cek(t1.res.status < 500 && sesudah1.status === 'disiapkan', 'ketukan 1: tersimpan di database sebagai disiapkan',
    { http: t1.res.status, db: sesudah1.status })
  cek(sesudah1.diperbarui > sebelum1.diperbarui, 'ketukan 1: diperbarui_pada ikut berubah')
  const h1 = await get('/admin', jar)
  const kA1 = kartu(h1.html, idA)
  cek(kA1?.status === 'disiapkan' && kA1.teks.includes('Disiapkan') && kA1.tombol === 'Tandai Selesai',
    'setelah ketukan 1: kartu Disiapkan dengan tombol "Tandai Selesai"', kA1 && { status: kA1.status, tombol: kA1.tombol })

  // --- Ketukan 2: Disiapkan -> Selesai ----------------------------------------------
  const t2 = await kirimStatus(kA1.form, jar)
  const sesudah2 = dbStatus(idA)
  cek(t2.res.status < 500 && sesudah2.status === 'selesai', 'ketukan 2: tersimpan di database sebagai selesai',
    { http: t2.res.status, db: sesudah2.status })
  cek(sesudah2.diperbarui > sesudah1.diperbarui, 'ketukan 2: diperbarui_pada ikut berubah')
  const kA2 = kartu((await get('/admin', jar)).html, idA)
  cek(kA2?.status === 'selesai' && kA2.form === null && !kA2.html.includes('<button'),
    'setelah ketukan 2: kartu Selesai tanpa tombol')

  // --- Form basi dan form diubah ------------------------------------------------------
  const basi = await kirimStatus(formLamaA, jar)
  cek(dbStatus(idA).status === 'selesai' && teks(basi.html).includes(PESAN_BERUBAH),
    'form lama (dari = baru) dikirim ulang: ditolak dengan pesan "sudah berubah", DB tetap selesai',
    { http: basi.res.status, db: dbStatus(idA).status })

  const formB = kartu(h1.html, idB).form
  for (const [ket, timpa] of [
    ['dari = selesai', { dari: 'selesai' }],
    ['dari = dibatalkan', { dari: 'dibatalkan' }],
    ['id bukan uuid', { id: "x' or 1=1 --" }],
  ]) {
    const r = await kirimStatus(formB, jar, timpa)
    cek(dbStatus(idB).status === 'baru' && teks(r.html).includes(PESAN_TIDAK_VALID),
      `form diubah (${ket}): ditolak, DB tidak berubah`, { http: r.res.status, db: dbStatus(idB).status })
  }
  // Field `ke`/`status` palsu diabaikan: tujuan dihitung server dari `dari`.
  {
    const fd = [...formB, ['ke', 'selesai'], ['status', 'selesai']]
    await kirimStatus(fd, jar)
    cek(dbStatus(idB).status === 'disiapkan', 'field tujuan palsu (ke/status = selesai) diabaikan: hanya maju satu langkah',
      dbStatus(idB).status)
  }
  // dari = disiapkan dikirim untuk pesanan yang sudah selesai (idA): 0 baris.
  {
    const r = await kirimStatus(formLamaA, jar, { dari: 'disiapkan' })
    cek(dbStatus(idA).status === 'selesai' && teks(r.html).includes(PESAN_BERUBAH),
      'dari = disiapkan untuk pesanan yang sudah selesai: ditolak, DB tetap selesai')
  }

  // --- Ketukan ganda paralel --------------------------------------------------------
  {
    const formC = kartu(h1.html, idC).form
    const hasil = await Promise.all([kirimStatus(formC, jar), kirimStatus(formC, jar), kirimStatus(formC, jar)])
    const berubah = hasil.filter((r) => teks(r.html).includes(PESAN_BERUBAH)).length
    cek(dbStatus(idC).status === 'disiapkan' && berubah === 2,
      '3 ketukan paralel dari form Baru: tepat satu langkah (disiapkan), 2 lainnya "sudah berubah"',
      { db: dbStatus(idC).status, berubah, http: hasil.map((r) => r.res.status) })
  }

  // --- REST langsung dengan token admin (melewati UI dan Server Action) -------------
  {
    const sb = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    const { error: eLogin } = await sb.auth.signInWithPassword({ email: a.email, password: a.password })
    if (eLogin) throw new Error(`login REST: ${eLogin.message}`)
    const idE = seed('Uji Status E', slot)

    const lompat = await sb.from('orders').update({ status: 'selesai' }).eq('id', idE).select('status')
    cek(lompat.status === 400 && lompat.error?.code === 'P0001' && lompat.error?.message === 'transisi_status_tidak_valid' && dbStatus(idE).status === 'baru',
      'REST admin: baru -> selesai ditolak 400 P0001 transisi_status_tidak_valid', { http: lompat.status, error: lompat.error })

    const maju = await sb.from('orders').update({ status: 'disiapkan' }).eq('id', idE).select('status')
    cek(maju.status === 200 && maju.data?.[0]?.status === 'disiapkan', 'REST admin: baru -> disiapkan = 200', { http: maju.status, error: maju.error })

    const mundur = await sb.from('orders').update({ status: 'baru' }).eq('id', idE).select('status')
    cek(mundur.status === 400 && mundur.error?.code === 'P0001' && dbStatus(idE).status === 'disiapkan',
      'REST admin: disiapkan -> baru ditolak 400 P0001', { http: mundur.status, error: mundur.error })

    const dariSelesai = await sb.from('orders').update({ status: 'baru' }).eq('id', idA).select('status')
    cek(dariSelesai.status === 400 && dariSelesai.error?.code === 'P0001' && dbStatus(idA).status === 'selesai',
      'REST admin: selesai -> baru ditolak 400 P0001', { http: dariSelesai.status, error: dariSelesai.error })
    await sb.auth.signOut({ scope: 'local' })
  }

  // --- Tanpa login --------------------------------------------------------------------
  const formD = kartu(h1.html, idD).form
  {
    const sebelum = dbStatus(idD)
    const r = await kirimStatus(formD, null)
    const ke = lokasi(r.res)
    cek(dbStatus(idD).status === 'baru' && dbStatus(idD).diperbarui === sebelum.diperbarui && (ke === '/login' || r.res.status >= 400),
      'tanpa login: Server Action tidak mengubah status (diarahkan ke /login)', { http: r.res.status, ke })

    const anon = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
    const p = await anon.from('orders').update({ status: 'disiapkan' }).eq('id', idD).select('status')
    cek(p.status === 401 && p.error?.code === '42501' && dbStatus(idD).status === 'baru',
      'tanpa login: PATCH REST ditolak 401 42501', { http: p.status, error: p.error })
  }

  // --- User non-admin -----------------------------------------------------------------
  {
    const u = await buatUser('uji-status-bukan-admin', false)
    const jarU = await login(u.email, u.password)
    const { html } = await get('/admin', jarU)
    cek(!html.includes('data-form-status') && !html.includes('Uji Status'), 'non-admin: tidak ada tombol status maupun data pesanan')
    await kirimStatus(formD, jarU)
    cek(dbStatus(idD).status === 'baru', 'non-admin: form admin yang dikirim ulang tidak mengubah status (RLS)', dbStatus(idD).status)
  }
} catch (e) {
  cek(false, 'script berjalan tanpa error', e.stack ?? String(e))
} finally {
  await bersihkan()
  cek(sql(`select count(*) from public.orders where nama_pelanggan like 'Uji Status%'`) === '0', 'pesanan uji terhapus')
  cek(sql(`select count(*) from auth.users where email like 'uji-status-%@example.test'`) === '0', 'user uji terhapus')
}

console.log(gagal ? `\n${gagal} cek GAGAL` : '\nSemua cek lolos')
process.exit(gagal ? 1 : 0)
