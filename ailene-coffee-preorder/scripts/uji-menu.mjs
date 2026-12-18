// Uji item 9 (daftar menu) lewat HTTP, terhadap server yang sedang jalan
// (npm run dev atau npm run preview). Tidak butuh browser.
//   BASE_URL=http://localhost:3000 [ADMIN_EMAIL=... ADMIN_PASSWORD=...] \
//     node --env-file=.env.local scripts/uji-menu.mjs
//
// Mengubah menu_items sementara lewat psql (docker exec ke container Supabase
// lokal), lalu mengembalikannya di blok finally. Jangan jalankan ke database cloud.
// ADMIN_EMAIL/ADMIN_PASSWORD opsional: kalau diisi, dicek juga bahwa Rina yang
// sedang login tidak melihat menu yang tidak tersedia di `/`.

import { execFileSync } from 'node:child_process'
import { createClient } from '@supabase/supabase-js'

const base = process.env.BASE_URL ?? 'http://localhost:3000'
const url = process.env.NEXT_PUBLIC_SUPABASE_URL
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY
const container = process.env.DB_CONTAINER ?? 'supabase_db_ailene-coffee-preorder'
const email = process.env.ADMIN_EMAIL
const password = process.env.ADMIN_PASSWORD

let gagal = 0
function cek(lolos, pesan, detail) {
  console.log(`${lolos ? 'ok    ' : 'GAGAL '} ${pesan}${detail ? `  (${detail})` : ''}`)
  if (!lolos) gagal++
}

function sql(q) {
  return execFileSync('docker', ['exec', '-i', container, 'psql', '-U', 'postgres', '-qtAX', '-v', 'ON_ERROR_STOP=1', '-c', q], {
    encoding: 'utf8',
  }).trim()
}

const rupiah = (n) => `Rp${String(n).replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`
const entitas = (s) => s.replace(/&quot;/g, '"').replace(/&#x27;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&')

// Baris menu di HTML: <li data-menu-id="..."><span>nama</span><span>harga</span></li>
function menuDiHtml(html) {
  return [...html.matchAll(/<li[^>]*data-menu-id="(\d+)"[^>]*>([\s\S]*?)<\/li>/g)].map((m) => {
    const span = [...m[2].matchAll(/<span[^>]*>([\s\S]*?)<\/span>/g)].map((s) => entitas(s[1].replace(/<!-- -->/g, '')))
    return { id: Number(m[1]), nama: span[0], harga: span[1] }
  })
}

async function halaman(cookie = '') {
  const res = await fetch(base + '/', { redirect: 'manual', headers: { cookie } })
  return { res, html: await res.text() }
}

const anon = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } })
async function menuDb() {
  const { data, error } = await anon.from('menu_items').select('id, nama, harga').order('urutan_tampil').order('id')
  if (error) throw error
  return data
}

// Cookie sesi Rina lewat form login (Server Action tanpa JS), seperti uji-login.mjs.
async function cookieAdmin() {
  const awal = await fetch(base + '/login')
  const html = await awal.text()
  const form = [...html.matchAll(/<form[^>]*>([\s\S]*?)<\/form>/g)].find((m) => m[0].includes('name="email"'))
  const fd = new FormData()
  for (const m of form[1].matchAll(/<input type="hidden" name="([^"]+)"(?: value="([^"]*)")?\/?>/g)) {
    fd.append(entitas(m[1]), entitas(m[2] ?? ''))
  }
  fd.append('email', email)
  fd.append('password', password)
  const res = await fetch(base + '/login', { method: 'POST', body: fd, redirect: 'manual' })
  return res.headers.getSetCookie().map((c) => c.split(';')[0]).filter((c) => !c.endsWith('=')).join('; ')
}

const awal = sql(`select json_agg(json_build_object('id', id, 'tersedia', tersedia, 'urutan_tampil', urutan_tampil, 'nama', nama) order by id) from public.menu_items`)
const NAMA_PANJANG = 'Es Kopi Susu Gula Aren Ekstra Shot Dengan Oat Milk & Krim Keju Asin Spesial'

try {
  // --- Semua menu tersedia, urut, harga Rp --------------------------------------
  {
    const db = await menuDb()
    const { res, html } = await halaman()
    const tampil = menuDiHtml(html)
    cek(res.status === 200, '/ bisa dibuka tanpa login', `HTTP ${res.status}`)
    cek(db.length > 0 && tampil.length === db.length, 'jumlah menu di halaman = menu tersedia di database', `${tampil.length} vs ${db.length}`)
    cek(JSON.stringify(tampil.map((m) => m.id)) === JSON.stringify(db.map((m) => m.id)),
      'urutan sesuai urutan_tampil', tampil.map((m) => m.nama).join(', '))
    cek(tampil.every((m, i) => m.nama === db[i]?.nama && m.harga === rupiah(db[i].harga)),
      'nama dan harga cocok, format Rp25.000', tampil.map((m) => m.harga).join(' '))
    const kopiSusu = tampil.find((m) => m.nama === 'Kopi Susu')
    cek(kopiSusu?.harga === 'Rp25.000', 'Kopi Susu tertulis Rp25.000', kopiSusu?.harga)
    cek(!/Rp[\s ]/.test(html), 'tidak ada "Rp " dengan spasi di HTML')
    cek(/<meta name="viewport" content="width=device-width, initial-scale=1"/.test(html), 'meta viewport mobile ada')
  }

  // --- Item tidak tersedia disembunyikan -----------------------------------------
  const target = sql(`select id from public.menu_items where tersedia order by urutan_tampil limit 1 offset 1`)
  sql(`update public.menu_items set tersedia = false where id = ${Number(target)}`)
  {
    const { html } = await halaman()
    const tampil = menuDiHtml(html)
    cek(tampil.length > 0 && !tampil.some((m) => m.id === Number(target)), `menu id ${target} (tersedia = false) tidak tampil`)
    const db = sql(`select count(*) from public.menu_items where tersedia`)
    cek(tampil.length === Number(db), 'menu lain tetap tampil', `${tampil.length} tampil, ${db} tersedia`)
  }
  if (email && password) {
    const cookie = await cookieAdmin()
    cek(cookie.includes('-auth-token'), 'login admin untuk uji / sebagai Rina')
    const { res, html } = await halaman(cookie)
    const tampil = menuDiHtml(html)
    cek(res.status === 200 && tampil.length > 0 && !tampil.some((m) => m.id === Number(target)),
      'Rina login: menu tidak tersedia tetap tidak tampil di /', `${tampil.length} tampil`)
  } else {
    console.log('lewati  uji sebagai Rina (ADMIN_EMAIL/ADMIN_PASSWORD tidak diisi)')
  }

  // --- Perubahan urutan ikut tampil ----------------------------------------------
  const terakhir = sql(`select id from public.menu_items where tersedia order by urutan_tampil desc, id desc limit 1`)
  sql(`update public.menu_items set urutan_tampil = -1 where id = ${Number(terakhir)}`)
  {
    const tampil = menuDiHtml((await halaman()).html)
    cek(tampil[0]?.id === Number(terakhir), 'urutan_tampil diubah: menu pindah ke paling atas', tampil[0]?.nama)
  }

  // --- Nama panjang (cek 375px tanpa browser: tetap utuh, harga tidak terpotong) ---
  sql(`update public.menu_items set nama = '${NAMA_PANJANG.replace(/'/g, "''")}' where id = ${Number(terakhir)}`)
  {
    const { html } = await halaman()
    const item = menuDiHtml(html).find((m) => m.id === Number(terakhir))
    cek(item?.nama === NAMA_PANJANG, 'nama menu panjang dan karakter & tampil utuh (ter-escape)')
    const li = /<li[^>]*data-menu-id[^>]*>[\s\S]*?<\/li>/.exec(html)?.[0] ?? ''
    cek(/class="[^"]*min-w-0[^"]*break-words/.test(li) && /class="[^"]*shrink-0[^"]*whitespace-nowrap/.test(li),
      'nama dibungkus (min-w-0 break-words), harga tidak terpotong (shrink-0 nowrap)')
  }
} finally {
  const dataAwal = JSON.parse(awal)
  for (const m of dataAwal) {
    sql(`update public.menu_items set tersedia = ${m.tersedia}, urutan_tampil = ${Number(m.urutan_tampil)}, nama = '${m.nama.replace(/'/g, "''")}' where id = ${Number(m.id)}`)
  }
  const akhir = sql(`select json_agg(json_build_object('id', id, 'tersedia', tersedia, 'urutan_tampil', urutan_tampil, 'nama', nama) order by id) from public.menu_items`)
  cek(akhir === awal, 'menu_items dikembalikan ke kondisi awal')
}

console.log(gagal ? `\n${gagal} cek GAGAL` : '\nSemua cek lolos')
process.exit(gagal ? 1 : 0)
