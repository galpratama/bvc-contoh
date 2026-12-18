// Uji item 8 (login dan logout Rina) lewat HTTP, terhadap server yang sedang
// jalan (npm run dev atau npm run preview). Tidak butuh browser: Server Action
// dikirim seperti form tanpa JavaScript (hidden input $ACTION_* dari HTML).
//   BASE_URL=http://localhost:3000 ADMIN_EMAIL=... ADMIN_PASSWORD=... \
//     [SUPABASE_SECRET_KEY=sb_secret_...] \
//     node --env-file=.env.local scripts/uji-login.mjs
//
// SUPABASE_SECRET_KEY opsional. Kalau diisi, dibuat user non-admin sementara
// untuk mengecek pesan "tidak punya akses", lalu dihapus lagi.

import { createClient } from '@supabase/supabase-js'

const base = process.env.BASE_URL ?? 'http://localhost:3000'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const email = process.env.ADMIN_EMAIL
const password = process.env.ADMIN_PASSWORD
const secret = process.env.SUPABASE_SECRET_KEY
if (!email || !password) {
  console.error('Isi ADMIN_EMAIL dan ADMIN_PASSWORD.')
  process.exit(1)
}
const ref = new URL(url).hostname.split('.')[0]
const namaCookie = `sb-${ref}-auth-token`

let gagal = 0
function cek(lolos, pesan, detail) {
  console.log(`${lolos ? 'ok    ' : 'GAGAL '} ${pesan}${detail ? `  (${detail})` : ''}`)
  if (!lolos) gagal++
}

// --- Cookie jar sederhana ----------------------------------------------------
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
  sesi() {
    const bagian = [...this.map.keys()]
      .filter((n) => n === namaCookie || n.startsWith(`${namaCookie}.`))
      .sort((a, b) => Number(a.split('.').pop()) - Number(b.split('.').pop()))
    if (!bagian.length) return null
    const mentah = decodeURIComponent(bagian.map((n) => this.map.get(n)).join(''))
    return JSON.parse(Buffer.from(mentah.replace(/^base64-/, ''), 'base64url').toString())
  }
}

async function get(path, jar) {
  const res = await fetch(base + path, { redirect: 'manual', headers: { cookie: jar?.header() ?? '' } })
  jar?.simpan(res)
  return { res, html: await res.text() }
}

const entitas = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

// Ambil form ke-n yang memuat penanda tertentu, lalu kirim dengan field tambahan.
async function kirimForm(path, jar, penanda, isian) {
  const { html } = await get(path, jar)
  const form = [...html.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)].find((m) => m[0].includes(penanda))
  if (!form) throw new Error(`form dengan "${penanda}" tidak ditemukan di ${path}`)
  const fd = new FormData()
  for (const m of form[1].matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?\/?>/g)) {
    fd.append(entitas(m[1]), entitas(m[2] ?? ''))
  }
  for (const [k, v] of Object.entries(isian)) fd.append(k, v)
  const res = await fetch(base + path, {
    method: 'POST', body: fd, redirect: 'manual', headers: { cookie: jar.header() },
  })
  jar.simpan(res)
  return { res, html: await res.text() }
}

const lokasi = (res) => (res.headers.get('location') ? new URL(res.headers.get('location'), base).pathname : '')
const isRedirect = (res, ke) => res.status >= 300 && res.status < 400 && lokasi(res) === ke

// --- Kata sandi salah dan field kosong ---------------------------------------
{
  const jar = new Jar()
  const { res, html } = await kirimForm('/login', jar, 'name="email"', { email, password: password + 'salah' })
  cek(res.status === 200 && html.includes('Email atau kata sandi salah.'),
    'kata sandi salah: pesan error tampil dan tetap di /login', `HTTP ${res.status} ${lokasi(res)}`)
  cek(!jar.sesi(), 'kata sandi salah: tidak ada cookie sesi')
  cek(html.includes(`value="${email}"`), 'kata sandi salah: email tetap terisi')

  const kosong = await kirimForm('/login', new Jar(), 'name="email"', { email: '', password: '' })
  cek(kosong.res.status === 200 && kosong.html.includes('Email dan kata sandi wajib diisi.'),
    'field kosong (melewati validasi browser): pesan wajib diisi', `HTTP ${kosong.res.status}`)
}

// --- Login benar -------------------------------------------------------------
const jar = new Jar()
{
  const { res } = await kirimForm('/login', jar, 'name="email"', { email, password })
  cek(isRedirect(res, '/admin'), 'kredensial benar: diarahkan ke /admin', `HTTP ${res.status} ${lokasi(res)}`)
  const cookieSesi = res.headers.getSetCookie().filter((c) => c.startsWith(namaCookie))
  const maxAge = Math.min(...cookieSesi.map((c) => Number(/max-age=(\d+)/i.exec(c)?.[1] ?? 0)))
  cek(cookieSesi.length > 0 && maxAge > 86400,
    'cookie sesi persisten (bertahan setelah browser ditutup)', `${cookieSesi.length} cookie, Max-Age ${maxAge}s`)

  const admin = await get('/admin', jar)
  cek(admin.res.status === 200 && admin.html.includes('Pesanan hari ini') && admin.html.includes('Keluar'),
    'login: /admin tampil dengan tombol Keluar', `HTTP ${admin.res.status}`)
  const login = await get('/login', jar)
  cek(isRedirect(login.res, '/admin'), 'sudah login: /login diarahkan ke /admin', `HTTP ${login.res.status} ${lokasi(login.res)}`)
}

// --- Logout --------------------------------------------------------------------
{
  const refreshLama = jar.sesi()?.refresh_token
  const { res } = await kirimForm('/admin', jar, '>Keluar<', {})
  cek(isRedirect(res, '/login'), 'logout: diarahkan ke /login', `HTTP ${res.status} ${lokasi(res)}`)
  cek(!jar.sesi(), 'logout: cookie sesi dihapus')
  const admin = await get('/admin', jar)
  cek(isRedirect(admin.res, '/login'), 'setelah logout: /admin diarahkan ke /login', `HTTP ${admin.res.status} ${lokasi(admin.res)}`)

  const supabase = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
  const { error } = await supabase.auth.refreshSession({ refresh_token: refreshLama })
  cek(!!error, 'setelah logout: refresh token lama ditolak', error?.message)
}

// --- User non-admin ------------------------------------------------------------
if (secret) {
  const adminApi = createClient(url, secret, { auth: { persistSession: false, autoRefreshToken: false } })
  const e = `bukan-admin-${Date.now()}@example.test`
  const p = `Uji-${Math.random().toString(36).slice(2)}A1!`
  const { data, error } = await adminApi.auth.admin.createUser({ email: e, password: p, email_confirm: true })
  if (error) {
    cek(false, 'membuat user non-admin sementara', error.message)
  } else {
    try {
      const j = new Jar()
      const { res } = await kirimForm('/login', j, 'name="email"', { email: e, password: p })
      const admin = await get('/admin', j)
      cek(isRedirect(res, '/admin') && admin.html.includes('Akun ini tidak punya akses') && !admin.html.includes('Pesanan hari ini'),
        'user non-admin: /admin menampilkan "tidak punya akses"', `HTTP ${admin.res.status}`)
    } finally {
      await adminApi.auth.admin.deleteUser(data.user.id)
    }
  }
} else {
  console.log('lewati  cek user non-admin (SUPABASE_SECRET_KEY tidak diisi)')
}

console.log(gagal ? `\n${gagal} cek GAGAL` : '\nSemua cek lolos')
process.exit(gagal ? 1 : 0)
