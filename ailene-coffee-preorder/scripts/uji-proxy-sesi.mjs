// Uji item 7 (proxy sesi) lewat HTTP, terhadap server yang sedang jalan
// (npm run dev atau npm run preview). Kredensial dari env, tidak disimpan di repo:
//   BASE_URL=http://localhost:3000 UJI_EMAIL=... UJI_PASSWORD=... \
//     node --env-file=.env.local scripts/uji-proxy-sesi.mjs
//
// Tanpa UJI_EMAIL/UJI_PASSWORD, hanya cek tanpa login yang dijalankan.
// Proxy hanya memeriksa "sudah login", jadi user mana pun yang bisa login cukup.

import { createServerClient } from '@supabase/ssr'

const base = process.env.BASE_URL ?? 'http://localhost:3000'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const email = process.env.UJI_EMAIL
const password = process.env.UJI_PASSWORD

let gagal = 0
function cek(lolos, pesan, detail) {
  console.log(`${lolos ? 'ok    ' : 'GAGAL '} ${pesan}${detail ? `  (${detail})` : ''}`)
  if (!lolos) gagal++
}

async function buka(path, cookie) {
  const res = await fetch(base + path, {
    redirect: 'manual',
    headers: cookie ? { cookie } : {},
  })
  return { status: res.status, location: res.headers.get('location') ?? '' }
}

const keLogin = (r) => r.status === 307 && new URL(r.location, base).pathname === '/login'

// --- Tanpa login -------------------------------------------------------------
let r = await buka('/')
cek(r.status === 200, 'tanpa login: / bisa dibuka', `HTTP ${r.status}`)
for (const p of ['/admin', '/admin/pesanan', '/admin?x=1']) {
  r = await buka(p)
  cek(keLogin(r), `tanpa login: ${p} diarahkan ke /login`, `HTTP ${r.status} ${r.location}`)
}
r = await buka('/administrasi')
cek(!keLogin(r), 'tanpa login: /administrasi tidak ikut terkunci', `HTTP ${r.status}`)

const ref = new URL(url).hostname.split('.')[0]
r = await buka('/admin', `sb-${ref}-auth-token=base64-bukan-sesi-valid`)
cek(keLogin(r), 'cookie sesi palsu: /admin diarahkan ke /login', `HTTP ${r.status} ${r.location}`)

// --- Dengan login --------------------------------------------------------------
if (email && password) {
  const jar = new Map()
  const supabase = createServerClient(url, key, {
    cookies: {
      getAll: () => [...jar].map(([name, value]) => ({ name, value })),
      setAll: (list) => list.forEach(({ name, value }) => (value ? jar.set(name, value) : jar.delete(name))),
    },
  })
  const { error } = await supabase.auth.signInWithPassword({ email, password })
  cek(!error && jar.size > 0, 'login ke Supabase, cookie sesi terbentuk', error?.message ?? [...jar.keys()].join(','))
  const cookie = [...jar].map(([n, v]) => `${n}=${v}`).join('; ')
  for (const p of ['/admin', '/admin/pesanan']) {
    r = await buka(p, cookie)
    cek(!keLogin(r), `login: ${p} tidak diarahkan ke /login`, `HTTP ${r.status}`)
    if (p === '/admin') cek(r.status === 200, 'login: /admin = 200 (halaman item 8)', `HTTP ${r.status}`)
  }
  r = await buka('/', cookie)
  cek(r.status === 200, 'login: / tetap bisa dibuka', `HTTP ${r.status}`)

  // Refresh sesi: tandai access token sudah kedaluwarsa (refresh token masih
  // berlaku). Proxy harus menyegarkan sesi dan mengirim cookie baru.
  const nama = `sb-${ref}-auth-token`
  const potongan = [...jar.keys()].filter((n) => n === nama || n.startsWith(`${nama}.`))
    .sort((a, b) => Number(a.split('.').pop()) - Number(b.split('.').pop()))
  const mentah = potongan.map((n) => jar.get(n)).join('')
  const sesi = JSON.parse(Buffer.from(mentah.replace(/^base64-/, ''), 'base64url').toString())
  sesi.expires_at = Math.floor(Date.now() / 1000) - 60
  const basi = `${nama}=base64-${Buffer.from(JSON.stringify(sesi)).toString('base64url')}`
  const res = await fetch(base + '/admin', { redirect: 'manual', headers: { cookie: basi } })
  const setCookie = res.headers.getSetCookie().filter((c) => c.startsWith(nama))
  cek(res.status !== 307 && setCookie.length > 0,
    'token kedaluwarsa: proxy menyegarkan sesi dan mengirim cookie baru',
    `HTTP ${res.status}, ${setCookie.length} Set-Cookie, cache-control: ${res.headers.get('cache-control')}`)
} else {
  console.log('lewati  cek dengan login (UJI_EMAIL/UJI_PASSWORD tidak diisi)')
}

console.log(gagal ? `\n${gagal} cek GAGAL` : '\nSemua cek lolos')
process.exit(gagal ? 1 : 0)
